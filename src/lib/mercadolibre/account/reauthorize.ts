import { revokeAppAuthorization } from "./oauth";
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
 * apaga logo depois. Nada do banco é tocado.
 */
export async function reauthorizeSession(
  store: MlCookieReader,
  revoke: typeof revokeAppAuthorization = revokeAppAuthorization,
): Promise<ReauthorizeResult> {
  const { accessToken, userId } = readSession(store);
  if (!accessToken || userId === undefined) return { next: "home" };

  const revoked = await revoke(accessToken, userId);
  return revoked.ok
    ? { next: "signin", revoked: true }
    : { next: "signin", revoked: false, status: revoked.status };
}
