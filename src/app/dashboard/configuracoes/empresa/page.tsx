import type { Metadata } from "next";
import { CompanyRegimeClient } from "@/components/configuracoes/CompanyRegimeClient";
import { MercadoLivreConnectionCard } from "@/components/configuracoes/MercadoLivreConnectionCard";

export const metadata: Metadata = {
  title: "Empresa — Configurações",
};

export default function ConfiguracoesEmpresaPage() {
  return (
    <div className="space-y-6">
      <CompanyRegimeClient />
      <MercadoLivreConnectionCard />
    </div>
  );
}
