"use client";

import { Loader2, RotateCw, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useCurvaARefresh } from "@/components/insights/curva-a/use-curva-a-refresh";

/** Primeira visita de todas: lê as vendas e mostra o andamento na própria página. */
export function CurvaAFirstRead() {
  const { progress, error, retry } = useCurvaARefresh();
  const percent =
    progress?.total && progress.total > 0
      ? Math.min(100, Math.round((progress.done / progress.total) * 100))
      : 0;

  return (
    <Card className="rounded-3xl px-6 py-14 text-center sm:py-20">
      <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-[var(--primary)]/10 text-[var(--primary)]">
        <Trophy className="size-7" aria-hidden />
      </span>
      {error ? (
        <div role="alert">
          <h2 className="mt-5 text-xl font-semibold text-[var(--foreground)]">
            Não deu para montar sua curva A agora
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--muted-foreground)]">{error}</p>
          <Button className="mt-5" onClick={retry}>
            <RotateCw aria-hidden />
            Tentar de novo
          </Button>
        </div>
      ) : (
        <>
          <h2 className="mt-5 text-xl font-semibold text-[var(--foreground)]">
            Montando sua curva A
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--muted-foreground)]">
            Estamos lendo suas vendas no Mercado Livre. Só a primeira vez demora: depois a página
            abre na hora.
          </p>
          <div
            role="progressbar"
            aria-label="Leitura das vendas"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="mx-auto mt-6 h-2 max-w-sm overflow-hidden rounded-full bg-[var(--muted)]"
          >
            <span
              className="block h-full rounded-full bg-[var(--primary)] transition-[width] duration-300 motion-reduce:transition-none"
              style={{ width: `${percent}%` }}
            />
          </div>
          <p className="mt-2 h-4 text-xs tabular-nums text-[var(--muted-foreground)]">
            {progress?.total
              ? `${progress.done.toLocaleString("pt-BR")} de ${progress.total.toLocaleString("pt-BR")} pedidos`
              : null}
          </p>
        </>
      )}
    </Card>
  );
}

/** Já há resultado na tela, só que de antes de ontem: atualiza sem atrapalhar. */
export function CurvaABackgroundRefresh() {
  const { error, retry } = useCurvaARefresh();
  if (error) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-[var(--muted-foreground)]">
        Não deu para atualizar agora.
        <Button variant="link" size="sm" className="px-0" onClick={retry}>
          Tentar de novo
        </Button>
      </p>
    );
  }
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-[var(--muted-foreground)]">
      <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
      Incluindo as vendas até ontem…
    </p>
  );
}
