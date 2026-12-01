/**
 * Tutorial guiado: passos que destacam partes da tela e explicam o que são,
 * o que fazer e as regras. Conteúdo é dado puro (pode ir para o navegador).
 * Como criar um: `src/lib/tutorials/README.md`.
 */

/** Um passo do tutorial. */
export type TutorialStep = {
  /** Parte do tour, mostrada em cima do título ("Os números", "Você faz"…). */
  section?: string;
  /**
   * Âncora(s) `data-tour` a destacar. Vale a primeira visível (desktop e
   * celular, elemento que nem sempre aparece). Sem alvo, ou nenhum visível:
   * o cartão fica no centro.
   */
  target?: string | readonly string[];
  title: string;
  /**
   * Parágrafos curtos, em palavras simples. `{ajuda}` e `{tour}` viram o
   * ícone de verdade no meio da frase (`tutorial-text.ts`). Vale também em
   * `example`, `rule` e `replayHint`.
   */
  body: readonly string[];
  /** Caixa "Exemplo", com números. */
  example?: string;
  /** Caixa "Regra". */
  rule?: string;
};

export type TutorialDefinition = {
  key: string;
  /**
   * Subir quando a tela mudar muito: todo mundo vê o tour de novo, uma vez.
   * Mudança pequena de texto não sobe.
   */
  version: number;
  /**
   * Página onde o tour roda, para o "Fazer o tour" de outra página navegar até
   * lá. `null` em página com id na rota (o tour só roda na página aberta).
   */
  path: string | null;
  title: string;
  /** Onde rever o tour, dito no cartão de encerramento ("Para rever, use o ? ao lado do título"). */
  replayHint: string;
  steps: readonly TutorialStep[];
};

/** Como o tour terminou. `postponed`: "Mostrar de novo na próxima vez" (não grava nada). */
export type TutorialResult = "completed" | "skipped" | "postponed";
