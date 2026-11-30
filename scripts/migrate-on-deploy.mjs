#!/usr/bin/env node
/**
 * Roda `prisma migrate deploy` antes do `next build` — só no deploy de
 * PRODUÇÃO da Vercel (`VERCEL_ENV=production`). Chamado pelo script
 * `vercel-build` do package.json, que a Vercel usa no lugar de `build`.
 *
 * - Preview e local: pula (preview não pode migrar o banco com código de
 *   outra branch).
 * - Se a migration falhar, sai com erro: o deploy falha e o código antigo
 *   continua no ar.
 *
 * Por isso toda migration precisa funcionar com o código antigo E com o novo
 * (expand/contract). Processo completo: docs/operations/production-migrations.md
 */
import { spawnSync } from "node:child_process";

const env = process.env.VERCEL_ENV ?? "(não definido)";

if (process.env.VERCEL_ENV !== "production") {
  console.log(`[migrate-on-deploy] migrations puladas (VERCEL_ENV=${env}).`);
  process.exit(0);
}

if (!process.env.DATABASE_URL_DIRECT_URL) {
  console.warn(
    "[migrate-on-deploy] DATABASE_URL_DIRECT_URL não definido — usando DATABASE_URL. " +
      "No Supabase, o pooler em modo transação (6543) não serve para migration: " +
      "defina DATABASE_URL_DIRECT_URL (pooler em modo sessão, 5432) nas env vars de Production.",
  );
}

console.log("[migrate-on-deploy] aplicando migrations pendentes (produção)…");
const result = spawnSync("npx", ["prisma", "migrate", "deploy"], {
  stdio: "inherit",
});

if (result.error) {
  console.error("[migrate-on-deploy] não foi possível executar o Prisma:", result.error);
  process.exit(1);
}
process.exit(result.status ?? 1);
