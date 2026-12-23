import { Badge } from "@/components/ui/badge";
import type { CatalogReasonLine } from "@/lib/rotina/view/catalog-loss-reasons";
import type { RotinaActionView } from "@/lib/rotina/view/view";

/**
 * "Por que você perde" no card de catálogo: quem ganha, a que preço e as
 * vantagens dele que o anúncio não tem. As frases vêm prontas da view
 * (`catalog-loss-reasons.ts`); aqui o texto fica em cinza, abaixo do veredito,
 * e cada vantagem vira uma tag (neutra: cor nas Ações do dia é só de estado).
 */
export function RotinaCatalogReasons({ action }: { action: RotinaActionView }) {
  const reasons = action.catalog?.reasons ?? [];
  if (reasons.length === 0) return null;
  const label =
    action.rule === "catalog_shared" ? "Por que você divide o 1º lugar" : "Por que você perde";
  return (
    <ul
      aria-label={label}
      className="mt-1.5 space-y-1 text-[13px] leading-6 text-[var(--muted-foreground)]"
    >
      {reasons.map((line) => (
        <li key={lineKey(line)}>
          {line.map((part, index) =>
            part.kind === "tag" ? (
              <Badge
                key={index}
                variant="outline"
                className="mx-0.5 bg-[var(--card)] px-1.5 py-0 align-baseline text-xs font-medium"
              >
                {part.text}
              </Badge>
            ) : (
              <span key={index}>{part.text}</span>
            ),
          )}
        </li>
      ))}
    </ul>
  );
}

function lineKey(line: CatalogReasonLine): string {
  return line.map((part) => part.text).join("");
}
