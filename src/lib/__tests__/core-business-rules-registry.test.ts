/**
 * Mantém docs/CORE_BUSINESS_RULES.md e os testes de referência
 * (`*.reference.test.ts`) em sincronia: todo ID citado num teste existe no
 * registro, todo teste declarado no registro existe e cita a regra, e regra
 * validada tem teste (salvo as que dependem de IO).
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const ROOT = process.cwd();
const REGISTRY_PATH = "docs/CORE_BUSINESS_RULES.md";
const STATUSES = new Set(["PENDENTE DE VALIDAÇÃO", "VALIDADA", "ALTERAÇÃO APROVADA"]);
const RULE_HEADING = /^### ((?:BASE|LUC|PRE|TRI|DRE)-\d{2}) · /;
const TEST_RULE_ID = /\bit\(\s*["'`]((?:BASE|LUC|PRE|TRI|DRE)-\d{2}) ·/g;

type RegistryRule = { status: string | null; testFiles: string[]; dependsOnIo: boolean };

function parseRules(markdown: string): Map<string, RegistryRule> {
  const rules = new Map<string, RegistryRule>();
  for (const section of markdown.split(/^(?=#{2,4} )/m)) {
    const id = section.match(RULE_HEADING)?.[1];
    if (!id) continue;
    const status = section.match(/\*\*Status:\*\* (.+?) ·/)?.[1] ?? null;
    const testField = section.match(/\*\*Teste de referência:\*\* (.+)$/m)?.[1] ?? "";
    rules.set(id, {
      status,
      testFiles: [...testField.matchAll(/`([^`]+\.reference\.test\.ts)`/g)].map((m) => m[1]),
      dependsOnIo: testField.includes("depende de IO"),
    });
  }
  return rules;
}

function referenceTestFiles(): string[] {
  return readdirSync(path.join(ROOT, "src"), { encoding: "utf8", recursive: true })
    .filter((file) => file.endsWith(".reference.test.ts"))
    .map((file) => path.posix.join("src", file.split(path.sep).join("/")))
    .sort();
}

const registry = readFileSync(path.join(ROOT, REGISTRY_PATH), "utf8");
const rules = parseRules(registry);
const divIds = new Set([...registry.matchAll(/^#### (DIV-\d{2}) · /gm)].map((m) => m[1]));
const testFiles = referenceTestFiles();
const citedByFile = new Map(
  testFiles.map((file) => {
    const source = readFileSync(path.join(ROOT, file), "utf8");
    return [file, { ids: new Set([...source.matchAll(TEST_RULE_ID)].map((m) => m[1])), source }];
  }),
);

describe("registro das regras críticas", () => {
  it("tem regras e testes de referência", () => {
    assert.ok(rules.size > 0, "nenhuma regra encontrada no registro");
    assert.ok(testFiles.length > 0, "nenhum *.reference.test.ts encontrado");
  });

  it("toda regra tem status válido", () => {
    for (const [id, rule] of rules) {
      assert.ok(rule.status && STATUSES.has(rule.status), `${id}: status "${rule.status}"`);
    }
  });

  it("o índice lista exatamente as regras do registro", () => {
    const indexed = new Set(
      [...registry.matchAll(/^\| ((?:BASE|LUC|PRE|TRI|DRE)-\d{2}) \|/gm)].map((m) => m[1]),
    );
    assert.deepEqual([...indexed].sort(), [...rules.keys()].sort());
  });

  it("toda divergência citada no registro existe", () => {
    for (const [, id] of registry.matchAll(/\b(DIV-\d{2})\b/g)) {
      assert.ok(divIds.has(id), `${id} citada, mas sem seção`);
    }
  });

  it("todo ID e toda DIV citados num teste de referência existem no registro", () => {
    for (const [file, { ids, source }] of citedByFile) {
      assert.ok(ids.size > 0, `${file} não cita nenhuma regra`);
      for (const id of ids) assert.ok(rules.has(id), `${file}: ${id} não está no registro`);
      for (const [, div] of source.matchAll(/\b(DIV-\d{2})\b/g)) {
        assert.ok(divIds.has(div), `${file}: ${div} não está no registro`);
      }
    }
  });

  it("o registro aponta para cada arquivo que testa a regra, e o arquivo cita a regra", () => {
    for (const [file, { ids }] of citedByFile) {
      for (const id of ids) {
        assert.ok(
          rules.get(id)?.testFiles.includes(file),
          `${id}: o registro não lista ${file} em "Teste de referência"`,
        );
      }
    }
    for (const [id, rule] of rules) {
      for (const file of rule.testFiles) {
        assert.ok(existsSync(path.join(ROOT, file)), `${id}: ${file} não existe`);
        assert.ok(citedByFile.get(file)?.ids.has(id), `${id}: ${file} não tem teste "${id} ·"`);
      }
    }
  });

  it("regra validada tem teste de referência (salvo as que dependem de IO)", () => {
    for (const [id, rule] of rules) {
      if (rule.status === "PENDENTE DE VALIDAÇÃO" || rule.dependsOnIo) continue;
      assert.ok(rule.testFiles.length > 0, `${id} está ${rule.status} sem teste de referência`);
    }
  });
});
