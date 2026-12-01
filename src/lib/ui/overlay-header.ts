/**
 * Botões da barra translúcida do quadro em tela cheia (Kanban). A barra fica
 * por cima do fundo escolhido pelo usuário (cor, gradiente), então os botões
 * são brancos translúcidos em vez de seguir os tokens de tema, que não
 * contrastam com qualquer fundo.
 */
export const OVERLAY_HEADER_BUTTON_CLASS = "text-white hover:bg-white/15 hover:text-white";

/** Item da barra translúcida que representa a página atual. */
export const OVERLAY_HEADER_ACTIVE_CLASS = "bg-white/20 text-white";
