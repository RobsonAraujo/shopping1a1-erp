/**
 * Quando pedir ao vendedor que autorize o app no ML de novo.
 *
 * O ML reaproveita a autorização antiga em todo login (sem tela de
 * consentimento). Se o app ganhou uma permissão funcional depois, ou se o app
 * foi trocado, o token continua sem ela e as chamadas dão 403 PolicyAgent. A
 * versão (`mercadoLibreConfig.grantVersion`) só sobe quando a gente muda isso
 * de propósito, então o consentimento volta uma vez por vendedor, nunca a
 * cada login.
 *
 * A versão é gravada na hora em que a Maipo revoga a autorização, não na volta
 * do consentimento: depois de revogada, todo login cria uma autorização nova
 * (com as permissões atuais). Assim um consentimento abandonado ou uma troca
 * de código que falhou não fazem o próximo login revogar de novo.
 */

export type GrantStep =
  /** Autorização em dia: entra sem mexer em nada. */
  | "continue"
  /** Primeira autorização do vendedor (já mostrou o consentimento): grava a versão atual. */
  | "mark_current"
  /** Autorização mais antiga que a versão atual: revoga, grava a versão e pede o consentimento. */
  | "reauthorize";

export function decideGrantStep(args: {
  /** Já existia linha de credencial do vendedor antes deste login. */
  hasCredentials: boolean;
  /** Versão gravada; `null` = autorizou antes de a versão existir. */
  storedVersion: number | null;
  currentVersion: number;
}): GrantStep {
  if (!args.hasCredentials) return "mark_current";
  if (args.storedVersion !== null && args.storedVersion >= args.currentVersion) {
    return "continue";
  }
  return "reauthorize";
}
