import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { hasApiErrorMessage } from "@/lib/api/api-client-error";

/**
 * Toda rota de `src/app/api` só pode devolver ao usuário:
 * - um código traduzido em `API_ERROR_MESSAGES` (`api-client-error.ts`), ou
 * - uma frase já escrita em português para o usuário.
 * Código técnico sem tradução aparece para o vendedor como "Não foi possível
 * concluir esta ação" e ainda gera um alerta no Bugsink. Rota nova com código
 * novo: traduza-o em `api-client-error.ts`.
 */

/** Códigos que o cliente trata sem mostrar mensagem. */
const HANDLED_WITHOUT_MESSAGE = new Map([
  ["stale_revision", "layout da Home: o cliente trata o 409 mesclando as mudanças"],
]);

const API_DIR = path.join(process.cwd(), "src/app/api");

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return routeFiles(full);
    return name === "route.ts" ? [full] : [];
  });
}

const RESPONSE_CODE_PATTERNS = [
  /apiErrorPayload\(\s*\w+,\s*"([^"]+)"\s*\)/g,
  /routeErrorResponse\(\s*\w+,\s*"[^"]*",\s*"([^"]+)"/g,
  /NextResponse\.json\(\s*\{\s*error:\s*"([^"]+)"/g,
  /errorCode:\s*"([^"]+)"/g,
];

function codesIn(source: string): string[] {
  return RESPONSE_CODE_PATTERNS.flatMap((pattern) =>
    [...source.matchAll(pattern)].map((m) => m[1] ?? ""),
  );
}

/** Frase em português escrita para o usuário (acento ou palavra comum). */
function isPortugueseSentence(text: string): boolean {
  return /[ãõçáéíóúâêôà]/i.test(text) || /\b(de|do|da|não|Informe|Escolha|para)\b/.test(text);
}

describe("mensagens de erro das rotas", () => {
  it("encontra as rotas", () => {
    assert.ok(routeFiles(API_DIR).length > 50);
  });

  it("todo código técnico devolvido por uma rota tem tradução para o usuário", () => {
    const missing: string[] = [];
    for (const file of routeFiles(API_DIR)) {
      for (const code of codesIn(readFileSync(file, "utf8"))) {
        if (hasApiErrorMessage(code)) continue;
        if (HANDLED_WITHOUT_MESSAGE.has(code)) continue;
        if (isPortugueseSentence(code)) continue;
        missing.push(`${path.relative(process.cwd(), file)}: "${code}"`);
      }
    }
    assert.deepEqual(missing, [], `Sem tradução em api-client-error.ts:\n${missing.join("\n")}`);
  });

  it("a lista de exceções só tem códigos que alguma rota ainda devolve", () => {
    const all = new Set(routeFiles(API_DIR).flatMap((f) => codesIn(readFileSync(f, "utf8"))));
    for (const code of HANDLED_WITHOUT_MESSAGE.keys()) {
      assert.ok(all.has(code), `"${code}" não é mais devolvido por nenhuma rota: tire da lista`);
    }
  });
});
