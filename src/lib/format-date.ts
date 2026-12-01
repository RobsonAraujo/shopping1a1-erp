import { reportsConfig } from "@/config/reports";

const timeZone = reportsConfig.catalogCompetitionTimezone;

/** "02/12/2026", no fuso do negócio (o servidor roda em UTC). */
export function formatDateBR(date: Date | string): string {
  return new Date(date).toLocaleDateString("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** "02/12 às 14:05", no fuso do negócio. */
export function formatDateTimeShortBR(date: Date | string): string {
  const value = new Date(date);
  const day = value.toLocaleDateString("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
  });
  const time = value.toLocaleTimeString("pt-BR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${day} às ${time}`;
}

/** Dia civil `YYYY-MM-DD` como "02/12", sem passar por fuso. */
export function formatYmdShortBR(ymd: string): string {
  const [, month, day] = ymd.split("-");
  return `${day}/${month}`;
  /**
   * Exibição de datas guardadas como texto `AAAA-MM-DD` (o "ymd" que relatórios,
   * DRE e incentivos já salvam no dia civil de São Paulo — BASE-02).
   *
   * Só reorganiza o texto, nunca passa por `new Date(...)`: `new Date("2026-11-30")`
   * é meia-noite em UTC, que em São Paulo ainda é dia 29, e a tela mostraria o
   * dia errado.
   */
}
export function formatYmdBr(ymd: string): string {
  const [year, month, day] = ymd.split("-");
  return year && month && day ? `${day}/${month}/${year}` : ymd;
}

/** Mesma formatação, com vazio/`null` virando "—" (o caso comum em tabela). */
export function formatYmdBrOrDash(ymd: string | null): string {
  if (!ymd) return "—";
  return formatYmdBr(ymd);
}
