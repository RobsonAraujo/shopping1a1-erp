#!/usr/bin/env node
/**
 * PreToolUse hook (Bash) do Claude Code: bloqueia comandos que leem segredos
 * ou mexem em produção / destroem o banco. É a segunda camada — a primeira é o
 * sandbox de `.claude/settings.json`, que impede no nível do sistema a leitura
 * do `.env`. Este hook cobre o que o sandbox não cobre: Prisma destrutivo,
 * URL de banco remota, Vercel.
 *
 * Contrato: recebe o JSON do hook no stdin; exit 0 = segue; exit 2 = bloqueia,
 * e a mensagem do stderr volta para o Claude explicando o porquê.
 *
 * Testar: echo '{"tool_input":{"command":"cat .env"}}' | node .claude/hooks/guard-bash.mjs
 */

const ALLOWED_ENV_FILES = new Set([".env.test", ".env.example"]);

const RULES = [
  {
    // Arquivos `.env`, `.env.local`, `.env.production`… (como caminho: o ponto
    // não vem colado numa palavra, então `process.env.X` não conta). Liberados
    // só os nomes exatos `.env.test` e `.env.example`.
    test: (cmd) =>
      [...cmd.matchAll(/(?<![\w$])\.env(?:\.[\w.-]+)?(?![\w.-])/g)].some(
        (m) => !ALLOWED_ENV_FILES.has(m[0]),
      ),
    reason:
      "Arquivos .env com segredos reais são bloqueados. Use .env.example para ver os nomes das variáveis e .env.test para valores de teste.",
  },
  {
    test: (cmd) =>
      /\bprisma\b[^|;&]*\bmigrate\s+(?:reset|deploy|resolve)\b/.test(cmd) ||
      /\bprisma\b[^|;&]*\bdb\s+push\b/.test(cmd) ||
      /--force-reset\b|--accept-data-loss\b/.test(cmd),
    reason:
      "prisma migrate reset/deploy/resolve e db push são bloqueados para o Claude. Local: use `npx prisma migrate dev --create-only` + `npx prisma migrate dev`. Produção migra sozinha no deploy (docs/operations/production-migrations.md); incidentes são resolvidos pelo usuário.",
  },
  {
    test: (cmd) => /\bnpm\s+run\s+db:deploy\b/.test(cmd) || /\bVERCEL_ENV=["']?production\b/.test(cmd),
    reason: "Comandos de produção são executados só pelo usuário.",
  },
  {
    // Só `vercel` na posição de comando (início, depois de ; && || | ( ou npx),
    // para não bloquear um `grep vercel`.
    test: (cmd) => /(?:^|[;&|(]\s*|\bnpx\s+)vercel\b/.test(cmd.trim()),
    reason: "A CLI da Vercel (deploy, env pull…) é usada só pelo usuário.",
  },
  {
    // postgres://user:pass@HOST — qualquer host que não seja local.
    test: (cmd) => {
      const hosts = [
        ...cmd.matchAll(/postgres(?:ql)?:\/\/(?:[^@\s'"/]*@)?([^:/\s'"?]+)/g),
      ].map((m) => m[1]);
      return hosts.some((h) => !isLocalHost(h));
    },
    reason: "Só é permitido usar o banco local (localhost). Banco remoto/produção é acessado só pelo usuário.",
  },
  {
    test: (cmd) => {
      if (!/\bpsql\b/.test(cmd)) return false;
      const host = cmd.match(/(?:-h|--host)[=\s]+["']?([^\s'"]+)/);
      return Boolean(host && !isLocalHost(host[1]));
    },
    reason: "psql só no banco local (localhost).",
  },
  {
    test: (cmd) => /\bpsql\b/.test(cmd) && /\b(?:DROP|TRUNCATE)\b/i.test(cmd),
    reason: "DROP/TRUNCATE via psql são bloqueados. Mudança de schema é migration; peça ao usuário se for mesmo necessário.",
  },
];

function isLocalHost(host) {
  return ["localhost", "127.0.0.1", "::1", "0.0.0.0"].includes(host.toLowerCase());
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

const raw = await readStdin();
let command = "";
try {
  command = String(JSON.parse(raw)?.tool_input?.command ?? "");
} catch {
  // Entrada inesperada: falhar fechado é pior que aberto aqui (travaria todo
  // Bash). O sandbox continua protegendo o .env.
  process.exit(0);
}

const hit = RULES.find((rule) => rule.test(command));
if (hit) {
  process.stderr.write(`[guard-bash] Bloqueado: ${hit.reason}\n`);
  process.exit(2);
}
process.exit(0);
