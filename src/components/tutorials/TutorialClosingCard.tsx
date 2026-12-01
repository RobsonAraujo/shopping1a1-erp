"use client";

import { useState, type RefObject } from "react";
import { Link2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormInput } from "@/components/ui/form-input";
import { TutorialText } from "@/components/tutorials/TutorialText";
import { tutorialLink } from "@/lib/tutorials/tutorial-registry";

/**
 * Encerramento do tour (ao concluir ou pular). O mesmo login costuma ser usado
 * por várias pessoas da empresa: a pessoa escolhe se o tour pode sumir ou se
 * volta na próxima visita, e pode copiar o link para quem ainda não viu.
 */
export function TutorialClosingCard({
  tutorialKey,
  replayHint,
  finished,
  titleId,
  primaryRef,
  onDismiss,
  onPostpone,
}: {
  tutorialKey: string;
  replayHint: string;
  /** Foi até o último passo (senão, pulou). */
  finished: boolean;
  titleId: string;
  primaryRef: RefObject<HTMLButtonElement | null>;
  onDismiss: () => void;
  onPostpone: () => void;
}) {
  const [manualLink, setManualLink] = useState<string | null>(null);

  async function copyLink() {
    const link = tutorialLink(window.location.origin, window.location.pathname, tutorialKey);
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copiado. Quem abrir, logado neste login, vê o tutorial.");
    } catch {
      // Navegador sem acesso à área de transferência: mostra o link para copiar à mão.
      setManualLink(link);
    }
  }

  return (
    <div className="space-y-3">
      <h2 id={titleId} className="text-base font-semibold leading-snug text-[var(--foreground)]">
        {finished ? "Tour concluído" : "Tour pausado"}
      </h2>
      <div className="space-y-2 text-sm leading-relaxed text-[var(--muted-foreground)]">
        <p>Este tutorial não vai aparecer de novo sozinho para este login. Mais alguém da sua equipe usa este login?</p>
        <p>
          Escolha &quot;Mostrar de novo na próxima vez&quot; para ele voltar na próxima visita, ou mande o link para
          quem ainda não viu.
        </p>
      </div>
      <Button variant="link" size="sm" className="h-auto p-0" onClick={() => void copyLink()}>
        <Link2 aria-hidden />
        Copiar link do tutorial
      </Button>
      {manualLink ? (
        <FormInput
          readOnly
          aria-label="Link do tutorial"
          value={manualLink}
          onFocus={(e) => e.target.select()}
          className="space-y-0"
          inputClassName="h-9 text-xs sm:h-9"
        />
      ) : null}
      <p className="text-xs text-[var(--muted-foreground)]">
        <TutorialText text={replayHint} />
      </p>
      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <Button variant="outline" size="sm" onClick={onPostpone}>
          Mostrar de novo na próxima vez
        </Button>
        <Button ref={primaryRef} size="sm" onClick={onDismiss}>
          Pode sumir
        </Button>
      </div>
    </div>
  );
}
