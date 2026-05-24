import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  engine: "classic",
  datasource: {
    // Session pooler (port 5432) for migrations — supports DDL
    // Transaction pooler (port 6543) is used at runtime via DATABASE_URL in schema.prisma
    url: env("DIRECT_URL"),
  },
});
