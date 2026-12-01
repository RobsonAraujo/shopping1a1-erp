import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Regras do AGENTS.md / .claude/rules que dá para checar automaticamente.
// Arquivos listados em "(dívida)" já violavam a regra quando ela entrou: não
// copie o padrão deles; ao mexer num deles, corrija e tire-o da lista.

const RADIX_ONLY_IN_UI = {
  group: ["@radix-ui/*"],
  message:
    "Use os primitivos de @/components/ui (Radix só é importado lá dentro). Se não existir, `npx shadcn add`.",
};

const NO_DB_IN_UI = {
  name: "@/lib/db/db",
  message:
    "Componente e hook não acessam o banco. Busque os dados no servidor (route handler / Server Component) e passe só os campos necessários.",
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/test-setup/**"],
    rules: {
      // Harness de teste (renderHook) publica o retorno do hook para o caller.
      "react-hooks/immutability": "off",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      // Log de servidor é console.info/warn/error com prefixo "[modulo]" (os
      // `[tax-report]`, `[home-core]`… são lidos em produção para medir).
      // console.log/debug de depuração não vão para o repo.
      "no-console": ["error", { allow: ["info", "warn", "error"] }],
      // Confirmação é AlertDialog; feedback é toast/UserFeedback.
      "no-alert": "error",
      // Regra 6 do AGENTS.md: nada de catch vazio (um comentário dizendo por
      // que ignorar é aceito) e erro relançado guarda a causa original.
      "no-empty": ["error", { allowEmptyCatch: false }],
      "preserve-caught-error": "error",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/components/**", "src/hooks/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [RADIX_ONLY_IN_UI] }],
    },
  },
  {
    files: ["src/components/**/*.{ts,tsx}", "src/hooks/**/*.{ts,tsx}"],
    ignores: ["src/components/ui/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { paths: [NO_DB_IN_UI], patterns: [RADIX_ONLY_IN_UI] },
      ],
    },
  },
  {
    files: ["src/components/ui/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { paths: [NO_DB_IN_UI] }],
    },
  },
  // (dívida) importam Radix direto: alvo é um `ui/dialog`.
  {
    files: [
      "src/components/shared/MobileDashboardMenu.tsx",
      "src/components/marketing/MarketingMobileNav.tsx",
    ],
    rules: {
      "no-restricted-imports": ["error", { paths: [NO_DB_IN_UI] }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
