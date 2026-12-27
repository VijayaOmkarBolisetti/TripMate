import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { cached, fetchJson, UpstreamError } from "@/lib/http";
import { env, type AiProviderName } from "@/lib/env";

export class AiUnavailableError extends Error {
  constructor(
    message: string,
    public readonly provider: AiProviderName,
  ) {
    super(message);
    this.name = "AiUnavailableError";
  }
}

interface GenerateArgs<T extends z.ZodType> {
  system: string;
  prompt: string;
  schema: T;
  maxTokens?: number;
}

export function activeAiProvider(): AiProviderName {
  return env.anthropicKey ? "anthropic" : env.geminiKey ? "gemini" : "rules";
}

/** Pulls the first JSON object out of a model reply (tolerates code fences and stray prose). */
function extractJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error("Model reply was not valid JSON");
  }
}

// ───────────── Gemini (free tier) ─────────────

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

/**
 * Models to try, best first: the "latest" alias, numbered flash models (newest first), then flash-lite.
 * Free-tier models are often overloaded (503) or withdrawn (404), so one fixed choice is not reliable.
 */
async function resolveGeminiModels(apiKey: string): Promise<string[]> {
  if (env.geminiModel) return [env.geminiModel.replace(/^models\//, "")];
  return cached("gemini:models", 6 * 3_600_000, async () => {
    const data = await fetchJson<{ models?: { name: string; supportedGenerationMethods?: string[] }[] }>(`${GEMINI_BASE}/models?pageSize=200`, {
      headers: { "x-goog-api-key": apiKey },
      timeoutMs: 10_000,
      provider: "Gemini",
    });
    const names = (data.models ?? []).filter((model) => model.supportedGenerationMethods?.includes("generateContent")).map((model) => model.name.replace(/^models\//, ""));
    const version = (name: string) => Number.parseFloat(name.split("-")[1]) || 0;
    const newestFirst = (pattern: RegExp) => names.filter((name) => pattern.test(name)).sort((x, y) => version(y) - version(x));
    const ordered = [...names.filter((name) => name === "gemini-flash-latest"), ...newestFirst(/^gemini-[\d.]+-flash$/), ...newestFirst(/^gemini-[\d.]+-flash-lite$/)];
    if (!ordered.length) throw new UpstreamError("No Gemini flash model is available for this API key", 404, "Gemini");
    return ordered.slice(0, 5);
  });
}

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
};

/** The model that answered last, so later calls do not wait on an overloaded one again. */
let preferredGeminiModel: string | null = null;

async function callGemini(system: string, prompt: string, maxTokens: number): Promise<string> {
  const apiKey = env.geminiKey!;
  const models = await resolveGeminiModels(apiKey);
  const order = preferredGeminiModel && models.includes(preferredGeminiModel) ? [preferredGeminiModel, ...models.filter((name) => name !== preferredGeminiModel)] : models;
  let data: GeminiResponse | null = null;
  let lastError: unknown = null;
  for (const model of order) {
    try {
      data = await fetchJson<GeminiResponse>(`${GEMINI_BASE}/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", maxOutputTokens: maxTokens },
        }),
        timeoutMs: 75_000,
        retries: 0,
        provider: "Gemini",
      });
      preferredGeminiModel = model;
      break;
    } catch (error) {
      // Overloaded, withdrawn, rate-limited or timed out: try the next model. A bad key fails the same way everywhere.
      lastError = error;
      if (error instanceof UpstreamError && (error.status === 401 || error.status === 403)) break;
    }
  }
  if (!data) throw lastError ?? new Error("Gemini did not respond");
  if (data.promptFeedback?.blockReason) throw new Error(`Gemini blocked the request (${data.promptFeedback.blockReason})`);
  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts ?? []).filter((part) => !part.thought).map((part) => part.text ?? "").join("");
  if (!text) throw new Error(`Gemini returned no text (${candidate?.finishReason ?? "unknown reason"})`);
  if (candidate?.finishReason === "MAX_TOKENS") throw new Error("Gemini reply was cut off (token limit)");
  return text;
}

// ───────────── Claude (optional, paid) ─────────────

const DEFAULT_CLAUDE_MODEL = "claude-opus-5-6";

async function callClaude(system: string, prompt: string, maxTokens: number): Promise<string> {
  const client = new Anthropic({ apiKey: env.anthropicKey });
  const model = env.anthropicModel;
  try {
    // Streaming avoids HTTP timeouts on long itineraries; the SDK assembles the final message.
    const stream = client.beta.messages.stream({
      model,
      max_tokens: Math.max(maxTokens, 32_000),
      system,
      messages: [{ role: "user", content: prompt }],
      output_config: { effort: "medium" },
      // On a safety decline the API re-runs the request on a fallback model (default model only).
      ...(model === DEFAULT_CLAUDE_MODEL ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    });
    const message = await stream.finalMessage();
    if (message.stop_reason === "refusal") throw new Error("Claude declined this request");
    if (message.stop_reason === "max_tokens") throw new Error("Claude reply was cut off (token limit)");
    let text = "";
    for (const block of message.content) {
      if (block.type === "text") text += block.text;
    }
    if (!text) throw new Error("Claude returned no text");
    return text;
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) throw new Error("ANTHROPIC_API_KEY was rejected");
    if (error instanceof Anthropic.RateLimitError) throw new Error("Claude rate limit reached");
    if (error instanceof Anthropic.APIError) throw new Error(`Claude API error ${error.status ?? ""}: ${error.message}`);
    throw error;
  }
}

/**
 * Asks the configured model for JSON matching `schema`. Retries once when the reply fails validation.
 * Throws AiUnavailableError when no model is configured or the model cannot produce a valid reply —
 * callers fall back to the rules-based planner.
 */
export async function generateStructured<T extends z.ZodType>({ system, prompt, schema, maxTokens = 16_000 }: GenerateArgs<T>): Promise<{ data: z.infer<T>; provider: AiProviderName }> {
  const provider = activeAiProvider();
  if (provider === "rules") throw new AiUnavailableError("No AI key is configured", provider);

  let lastError: unknown;
  let correction = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fullPrompt = correction ? `${prompt}\n\n${correction}` : prompt;
      const text = provider === "anthropic" ? await callClaude(system, fullPrompt, maxTokens) : await callGemini(system, fullPrompt, maxTokens);
      const parsed = schema.safeParse(extractJson(text));
      if (parsed.success) return { data: parsed.data, provider };
      const issue = parsed.error.issues[0];
      lastError = new Error(`Model JSON failed validation at ${issue?.path.join(".")}: ${issue?.message}`);
      correction = `Your previous reply was rejected: ${issue?.path.join(".")} — ${issue?.message}. Reply again with JSON that matches the schema exactly.`;
    } catch (error) {
      lastError = error;
      if (error instanceof UpstreamError && error.status && [400, 401, 403, 404, 429].includes(error.status)) break;
      correction = "Reply with a single valid JSON object only.";
    }
  }
  const reason = lastError instanceof Error ? lastError.message : "unknown error";
  console.warn(`[ai] ${provider} generation failed: ${reason}`);
  throw new AiUnavailableError(reason, provider);
}
