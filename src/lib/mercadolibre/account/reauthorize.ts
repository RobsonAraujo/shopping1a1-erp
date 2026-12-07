import { mercadoLibreConfig } from "@/config/mercadolibre";
import { revokeAppAuthorization } from "./oauth";
import { markSellerGrantVersion } from "./persist-seller-tokens";
import { readSession, type MlCookieReader } from "./session";

export type ReauthorizeResult =
  /** Sem sessão: não há o que revogar; volta para a página inicial. */
  | { next: "home" }
  /** Vai para o signin. Só com `revoked` o ML mostra o consentimento de novo. */
  | { next: "signin"; revoked: true }
  | { next: "signin"; revoked: false; status: number };

/**
 * "Reconectar Mercado Livre": apaga a autorização no ML para o próximo login
 * mostrar o consentimento com as permissões atuais do app. Usa o token que
 * está no cookie, sem renovar: renovar aqui gravaria cookies que a resposta
 * apaga logo depois.
 *
 * Revogada a autorização, grava a versão atual (ver `grant-version.ts`): o
 * login que volta do consentimento não revoga de novo. Nada mais do banco é
 * tocado.
 */
export async function reauthorizeSession(
  store: MlCookieReader,
  deps: {
    revoke?: typeof revokeAppAuthorization;
    markVersion?: typeof markSellerGrantVersion;
  } = {},
): Promise<ReauthorizeResult> {
  const revoke = deps.revoke ?? revokeAppAuthorization;
  const markVersion = deps.markVersion ?? markSellerGrantVersion;

  const { accessToken, userId } = readSession(store);
  if (!accessToken || userId === undefined) return { next: "home" };

  const revoked = await revoke(accessToken, userId);
  if (!revoked.ok) return { next: "signin", revoked: false, status: revoked.status };

  await markVersion(userId, mercadoLibreConfig.grantVersion);
  return { next: "signin", revoked: true };
}
