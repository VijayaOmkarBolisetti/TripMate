import { requireUserId, route, uuidParam } from "@/lib/api";
import { createShare, revokeShare } from "@/services/trips";

type Context = { params: Promise<{ id: string }> };

/** Creates (or returns) the trip's public read-only link. */
export const POST = route(async (_request, { params }: Context) => {
  const userId = await requireUserId();
  const id = uuidParam.parse((await params).id);
  const share = await createShare(userId, id);
  return { token: share.token, createdAt: share.createdAt.toISOString() };
});

/** Revokes the link; anyone holding it loses access immediately. */
export const DELETE = route(async (_request, { params }: Context) => {
  const userId = await requireUserId();
  const id = uuidParam.parse((await params).id);
  await revokeShare(userId, id);
  return { ok: true };
});
