import { connection } from "next/server";
import { route } from "@/lib/api";
import { getCapabilities } from "@/lib/env";

export const GET = route(async () => {
  await connection();
  return getCapabilities();
});
