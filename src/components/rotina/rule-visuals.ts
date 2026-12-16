import type { LucideIcon } from "lucide-react";
import {
  CircleOff,
  Copy,
  Gauge,
  Hourglass,
  LayoutList,
  Megaphone,
  Percent,
  ShieldAlert,
  Store,
  Tag,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import type { RotinaRuleKey, RotinaSegment } from "@/lib/rotina/rules/rule-registry";
import { CATEGORY_BADGE_CLASS, STATUS_PILL_CLASS, type StatusTone } from "@/lib/ui/tone";

/**
 * Cor só para **estado** (`tone`): catálogo **perdendo** é vermelho, **dividindo**
 * o 1º lugar é âmbar, **ganhando com folga para subir** é verde (faixa lateral +
 * pílula). O tema (catálogo, preço, promoção, ADS, vendas) só agrupa a lista e
 * não tem cor própria: com uma cor por tema, o âmbar da promoção e o verde do
 * ADS se confundiam com "atenção" e "ok" (decisão do usuário, 12/2026).
 */
export type RuleTheme = "catalog" | "price" | "promo" | "ads" | "sales";

export type RuleVisual = {
  icon: LucideIcon;
  theme: RuleTheme;
  tone: Extract<StatusTone, "danger" | "warning" | "ok" | "neutral">;
  /** Rótulo da pílula de estado no card (só regras com cor). */
  pill: string | null;
  /**
   * Explicação curta, menor, ao lado do nome do grupo — onde o nome da tarefa
   * sozinho não diz qual é a situação ("Brigar no catálogo" × "Ganhar sozinho").
   */
  taskHint: string | null;
};

export const RULE_VISUALS: Record<RotinaRuleKey, RuleVisual> = {
  catalog_losing: {
    icon: TrendingDown,
    theme: "catalog",
    tone: "danger",
    pill: "Perdendo",
    taskHint: "anúncios perdendo",
  },
  no_recent_sales: {
    icon: CircleOff,
    theme: "sales",
    tone: "warning",
    pill: "Parado",
    taskHint: "sem nenhuma venda no prazo",
  },
  catalog_shared: {
    icon: Users,
    theme: "catalog",
    tone: "warning",
    pill: "Dividindo o 1º lugar",
    taskHint: "anúncios dividindo o 1º lugar",
  },
  catalog_raise_price: {
    icon: TrendingUp,
    theme: "catalog",
    tone: "ok",
    pill: "Ganhando com folga",
    taskHint: "estimativa: concorrência acima do seu preço",
  },
  catalog_takeover: { icon: Copy, theme: "catalog", tone: "neutral", pill: null, taskHint: null },
  promo_expiring: { icon: Hourglass, theme: "promo", tone: "neutral", pill: null, taskHint: null },
  promo_missing: { icon: Tag, theme: "promo", tone: "neutral", pill: null, taskHint: null },
  margin_below_min: { icon: Percent, theme: "price", tone: "neutral", pill: null, taskHint: null },
  below_pma: { icon: ShieldAlert, theme: "price", tone: "neutral", pill: null, taskHint: null },
  tacos_above: { icon: Gauge, theme: "ads", tone: "neutral", pill: null, taskHint: null },
  ads_missing: { icon: Megaphone, theme: "ads", tone: "neutral", pill: null, taskHint: null },
};

export const RULE_THEME_LABEL: Record<RuleTheme, string> = {
  catalog: "Catálogo",
  price: "Preço e margem",
  promo: "Promoção",
  ads: "ADS",
  sales: "Vendas",
};

/** Fundo + cor do ícone da tarefa (cabeçalho do grupo, lista de Metas): o azul da marca em todas. */
export const RULE_ICON_CLASS = CATEGORY_BADGE_CLASS.primary;

/** Faixa à esquerda do card. */
export const RULE_ACCENT_CLASS: Record<RuleVisual["tone"], string> = {
  danger: "border-l-4 border-l-rose-500",
  warning: "border-l-4 border-l-amber-400",
  ok: "border-l-4 border-l-emerald-500",
  neutral: "",
};

/**
 * Próprio × Catálogo é **categoria** (nomeia o tipo de anúncio), não estado:
 * etiqueta neutra, o ícone é que diferencia.
 */
const SEGMENT_TAG_CLASS =
  "border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)]/80";

export const SEGMENT_VISUALS: Record<
  RotinaSegment,
  { label: string; icon: LucideIcon; className: string }
> = {
  own: { label: "Próprio", icon: Store, className: SEGMENT_TAG_CLASS },
  catalog: { label: "Catálogo", icon: LayoutList, className: SEGMENT_TAG_CLASS },
};

export { STATUS_PILL_CLASS };
