import { PlugZap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CATEGORY_BADGE_CLASS } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

/**
 * "Reconectar Mercado Livre": leva o vendedor ao consentimento do ML de novo,
 * para o token voltar com todas as permissões do app. Form sem JS: a rota
 * responde com redirect.
 */
export function MercadoLivreConnectionCard() {
  return (
    <Card className="overflow-hidden rounded-2xl p-0">
      <div className="flex items-start gap-3 px-4 py-4 sm:px-5">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            CATEGORY_BADGE_CLASS.primary,
          )}
        >
          <PlugZap className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 space-y-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Conexão com o Mercado Livre
            </h2>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              Se alguma tela não conseguir ler seus dados do Mercado Livre (por exemplo,
              as promoções), reconecte. Você vai ao Mercado Livre, autoriza a Maipo de
              novo e volta para cá. Seus dados na Maipo não são apagados.
            </p>
          </div>
          <form action="/api/auth/mercadolibre/reauthorize" method="post">
            <Button type="submit" variant="outline">
              Reconectar Mercado Livre
            </Button>
          </form>
        </div>
      </div>
    </Card>
  );
}
