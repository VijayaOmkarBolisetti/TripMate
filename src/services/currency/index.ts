import "server-only";
import { cached, fetchJson, UpstreamError } from "@/lib/http";
import { parseISODate, toISODate } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import type { CurrencyQuote } from "@/types";

// Latest rates: ExchangeRate-API open endpoint (free, no key, ~160 currencies, updated daily).
// Historical rates: Frankfurter (free, no key, ECB reference rates, ~30 major currencies).
const LATEST_SOURCE = "open.er-api.com";
const HISTORICAL_SOURCE = "Frankfurter (ECB)";
const CODE = /^[A-Z]{3}$/;

interface LatestTable {
  base: string;
  rates: Record<string, number>;
  rateDate: string;
  fetchedAt: string;
}

async function latestTable(base: string): Promise<LatestTable> {
  return cached(`fx:latest:${base}`, 60 * 60_000, async () => {
    const data = await fetchJson<{ result: string; base_code: string; time_last_update_unix: number; rates: Record<string, number>; "error-type"?: string }>(
      `https://open.er-api.com/v6/latest/${base}`,
      { timeoutMs: 10_000, provider: LATEST_SOURCE },
    );
    if (data.result !== "success") throw new UpstreamError(`${LATEST_SOURCE}: ${data["error-type"] ?? "request failed"}`, 400, LATEST_SOURCE);
    return {
      base: data.base_code,
      rates: data.rates,
      rateDate: toISODate(new Date(data.time_last_update_unix * 1000)),
      fetchedAt: new Date().toISOString(),
    };
  });
}

async function store(quote: CurrencyQuote) {
  const rateDate = parseISODate(quote.rateDate);
  await prisma.currencyRate
    .upsert({
      where: { base_quote_rateDate: { base: quote.base, quote: quote.quote, rateDate } },
      update: { rate: quote.rate, source: quote.source, fetchedAt: new Date(quote.fetchedAt) },
      create: { base: quote.base, quote: quote.quote, rate: quote.rate, rateDate, source: quote.source, fetchedAt: new Date(quote.fetchedAt) },
    })
    .catch(() => undefined);
}

function assertCodes(...codes: string[]) {
  for (const code of codes) {
    if (!CODE.test(code)) throw new UpstreamError(`"${code}" is not a valid currency code`, 400, "currency");
  }
}

/**
 * Exchange rate: 1 `base` = `rate` `quote`.
 * With `date`, a historical ECB reference rate is returned (major currencies only).
 * If the provider is down, the most recent stored rate is returned with `stale: true`.
 */
export async function getRate(base: string, quote: string, date?: string): Promise<CurrencyQuote> {
  base = base.toUpperCase();
  quote = quote.toUpperCase();
  assertCodes(base, quote);
  const now = new Date().toISOString();
  if (base === quote) {
    return { base, quote, rate: 1, rateDate: date ?? now.slice(0, 10), fetchedAt: now, source: "identity", stale: false, historical: Boolean(date) };
  }

  if (date) {
    return cached(`fx:hist:${base}:${quote}:${date}`, 24 * 3_600_000, async () => {
      const stored = await prisma.currencyRate.findUnique({ where: { base_quote_rateDate: { base, quote, rateDate: parseISODate(date) } } }).catch(() => null);
      if (stored && stored.source === HISTORICAL_SOURCE) {
        return { base, quote, rate: Number(stored.rate), rateDate: date, fetchedAt: stored.fetchedAt.toISOString(), source: stored.source, stale: false, historical: true };
      }
      const data = await fetchJson<{ date: string; rates: Record<string, number> }>(`https://api.frankfurter.dev/v1/${date}?base=${base}&symbols=${quote}`, {
        timeoutMs: 10_000,
        provider: HISTORICAL_SOURCE,
      });
      const rate = data.rates?.[quote];
      if (!rate) throw new UpstreamError(`No historical rate for ${base}/${quote}`, 404, HISTORICAL_SOURCE);
      // Frankfurter returns the nearest earlier working day; report that date, not the requested one.
      const result: CurrencyQuote = { base, quote, rate, rateDate: data.date, fetchedAt: new Date().toISOString(), source: HISTORICAL_SOURCE, stale: false, historical: true };
      await store(result);
      return result;
    });
  }

  try {
    const table = await latestTable(base);
    const rate = table.rates[quote];
    if (!rate) throw new UpstreamError(`No rate available for ${base}/${quote}`, 404, LATEST_SOURCE);
    const result: CurrencyQuote = { base, quote, rate, rateDate: table.rateDate, fetchedAt: table.fetchedAt, source: LATEST_SOURCE, stale: false, historical: false };
    void store(result);
    return result;
  } catch (error) {
    if (error instanceof UpstreamError && error.status === 404) throw error;
    const stored = await prisma.currencyRate.findFirst({ where: { base, quote }, orderBy: { rateDate: "desc" } }).catch(() => null);
    if (!stored) throw error;
    return { base, quote, rate: Number(stored.rate), rateDate: toISODate(stored.rateDate), fetchedAt: stored.fetchedAt.toISOString(), source: stored.source, stale: true, historical: false };
  }
}

/** Currency codes the latest-rate provider supports. */
export async function supportedCurrencies(): Promise<string[]> {
  const table = await latestTable("USD");
  return Object.keys(table.rates).sort();
}
