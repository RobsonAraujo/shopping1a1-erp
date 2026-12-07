/**
 * Quando pedir ao vendedor que autorize o app no ML de novo.
 *
 * O ML reaproveita a autorização antiga em todo login (sem tela de
 * consentimento). Se o app ganhou uma permissão funcional depois, ou se o app
 * foi trocado, o token continua sem ela e as chamadas dão 403 PolicyAgent. A
 * versão (`mercadoLibreConfig.grantVersion`) só sobe quando a gente muda isso
 * de propósito, então o consentimento volta uma vez por vendedor, nunca a
 * cada login.
 */

export type GrantStep =
  /** Autorização em dia: entra sem mexer em nada. */
  | "continue"
  /** O consentimento acabou de ser mostrado: grava a versão atual. */
  | "mark_current"
  /** Autorização mais antiga que a versão atual: revoga e pede o consentimento. */
  | "reauthorize";

export function decideGrantStep(args: {
  /** Já existia linha de credencial do vendedor antes deste login. */
  hasCredentials: boolean;
  /** Versão gravada; `null` = autorizou antes de a versão existir. */
  storedVersion: number | null;
  /** Este login é a volta do consentimento que a própria Maipo pediu. */
  reauthAttempted: boolean;
  currentVersion: number;
}): GrantStep {
  // Vendedor novo: a primeira autorização sempre mostra o consentimento.
  if (!args.hasCredentials) return "mark_current";
  if (args.storedVersion !== null && args.storedVersion >= args.currentVersion) {
    return "continue";
  }
  // Já revogamos e o vendedor acabou de consentir: não pede de novo (sem loop).
  if (args.reauthAttempted) return "mark_current";
  return "reauthorize";
}
