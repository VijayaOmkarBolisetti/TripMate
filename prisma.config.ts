import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    // Falls back to a placeholder so `prisma generate` works before .env exists.
    url: process.env.DATABASE_URL ?? "postgresql://user:password@localhost:5432/tripmate",
  },
});
