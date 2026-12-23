/**
 * Junção de lista em pt-BR: "a", "a e b", "a, b e c".
 *
 * Na mão de propósito: `Intl.ListFormat` daria o mesmo resultado, mas depende do
 * ICU completo da imagem de CI, e o projeto já escreve pt-BR à mão.
 */

/**
 * Os itens com os separadores pt-BR entre eles (`[a, ", ", b, " e ", c]`), para
 * quem monta a frase em partes (ex.: cada item vira uma tag na tela).
 */
export function interleaveListPtBr<T>(
  items: readonly T[],
  separator: (text: string) => T,
): T[] {
  return items.flatMap((item, index) => {
    if (index === 0) return [item];
    return [separator(index === items.length - 1 ? " e " : ", "), item];
  });
}

export function joinListPtBr(parts: readonly string[]): string {
  return interleaveListPtBr(parts, (text) => text).join("");
}
