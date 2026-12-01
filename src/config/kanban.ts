/** Limites das notas avulsas dos quadros (Compras e Agendamento Full). */
export const kanbanNotesConfig = {
  /** Tamanho máximo de uma nota, em caracteres. */
  maxChars: 1000,
  /** Notas por quadro. A lista carrega inteira no painel, então tem teto;
   * ao chegar nele, apagar libera espaço. */
  maxPerBoard: 200,
} as const;
