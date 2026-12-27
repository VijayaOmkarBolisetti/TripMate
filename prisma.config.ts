import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    // The CLI (migrations) prefers DIRECT_URL: hosted poolers such as Neon's "-pooler" address
    // do not support the locks migrations need. The running app always uses DATABASE_URL.
    // Falls back to a placeholder so `prisma generate` works before .env exists.
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || "postgresql://user:password@localhost:5432/tripmate",
  },
});
