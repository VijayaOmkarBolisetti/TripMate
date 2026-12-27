import bcrypt from "bcryptjs";
import { ApiError, enforceRateLimit, parseBody, route } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { registerSchema } from "@/lib/validation/auth";

export const POST = route(async (request) => {
  enforceRateLimit(request, "register", 8, 10 * 60_000);
  const input = await parseBody(request, registerSchema);
  const email = input.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) throw new ApiError(409, "An account with this email already exists. Try signing in.", "email_taken");
  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await prisma.user.create({ data: { name: input.name, email, passwordHash }, select: { id: true } });
  return { id: user.id };
});
