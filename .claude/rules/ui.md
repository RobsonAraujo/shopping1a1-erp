---
paths:
  - "src/components/**"
  - "src/app/**/*.tsx"
  - "src/hooks/**"
---

# UI e design system

## Ordem obrigatória para qualquer UI

1. **Use o que existe em `src/components/ui/`** (primitivos) e depois em `src/components/shared/` (peças de produto usadas em mais de um módulo).
2. **Não existe, mas o shadcn tem?** Adicione com o CLI antes de escrever markup (`components.json` já está configurado, versão fixa):
   ```bash
   npx shadcn@4.23.0 add <componente> --dry-run   # confere o que vai criar ou alterar
   npx shadcn@4.23.0 add <componente>
   ```
   Depois de adicionar:
   - **nunca** deixe o CLI sobrescrever um arquivo que já existe em `ui/` (responda "não" se ele perguntar; o `--dry-run` mostra antes);
   - confira se ele não adicionou variáveis ao `globals.css` nem mexeu em `lib/utils.ts`. Se mexeu, desfaça e use os tokens existentes;
   - importe `cn` de `@/lib/utils`;
   - troque as cores para os tokens do projeto (seção Cores).
3. **Só o que o shadcn não oferece** é feito à mão, compondo os primitivos acima e os tokens.
4. Peça de produto usada em 2+ módulos vai para `src/components/shared/`. Peça de um módulo só fica em `src/components/<módulo>/`.

**Variação vira prop ou `variant` no `cva`**, nunca componente novo (`ButtonRed` ❌, `<Button variant="destructive">` ✅). Não edite `components/ui` sem motivo. Se editar, a mudança vale para o app inteiro.

## Qual componente usar

| Preciso de | Use |
|---|---|
| Botão, link com cara de botão | `Button` (`variant`, `size`) |
| Campo de texto ou número | `FormInput` (dinheiro: `react-number-format`, já instalado) |
| Seleção | `FormSelect` (form simples), `Select` (controlado), `Combobox` (com busca) |
| Liga/desliga | `Switch` |
| Abas ou alternância de visão | `SegmentedTabs` |
| Agrupar conteúdo | `Card` (`CardHeader`, `CardTitle`, `CardContent`…) |
| Rótulo de estado | `Badge`; status de anúncio: `ListingStatusBadge` |
| Dica ao passar o mouse | `Tooltip`; explicação de métrica: `MetricWithHint` |
| Conteúdo flutuante ancorado | `Popover` |
| Modal ou painel lateral | `Sheet` (`SheetContent`, `SheetHeader`, `SheetBody`, `SheetFooter`) |
| Confirmar ação destrutiva | `AlertDialog`. **Nunca** `window.confirm`/`alert` (o lint bloqueia) |
| Carregando | `Skeleton` |
| Data e período | `DatePicker`, `DateRangePicker`, `Calendar` |
| Cabeçalho de tabela ordenável | `SortableTh` + `useTableSort` |
| Título de página com ações | `PageHeader` (`shared/`). **(dívida)** `StockPageHeader` e `CalculatorPageHeader` repetem o markup |
| Filtro rápido com contagem (chips) | `FilterChips` (tom de `FILTER_CHIP_CLASS` em `tone.ts`) |
| Menu de ações ("⋯" da linha, "Importar ▾") | `ActionMenu` + `ActionMenuItem`. **(dívida)** `KanbanCardMenu`, `RotinaActionRow`, `RotinaStaleSalesGroup` e `HomeViewSwitcher` ainda montam o menu à mão com `Popover` |
| Aviso dentro da página (erro, atenção, sucesso, info) | `UserFeedback` (`tone`) |
| Feedback rápido de ação | `toast.success` / `toast.error` do `sonner` (o `<Toaster>` está no layout do dashboard) |
| Erro que ocupa a página | `FullPageError` |
| Outros de `shared/` | `BlurredValue`, `Sparkline`, `ItemListSearch`, `Breadcrumbs`, `TacosBasisToggle`, `ShowPausedListingsSwitch`, `PlanningInfoTrigger` |

`@radix-ui/*` só é importado dentro de `src/components/ui/` (o lint bloqueia fora). **(dívida)** `MobileDashboardMenu.tsx` e `MarketingMobileNav.tsx` importam Radix direto. **(alvo)** um `ui/dialog` para eles.

## Cores e tom

- Cores **só** pelos tokens de `src/app/globals.css` (`bg-[var(--card)]`, `text-[var(--muted-foreground)]`, `--primary`, `--destructive`, `--overdue*`…) ou pelas classes de `src/lib/ui/tone.ts`.
- `tone.ts` tem duas famílias que não se misturam: `CategoryTone` (`CATEGORY_*`) nomeia um grupo e nunca significa bom ou ruim; `StatusTone` (`STATUS_PILL_CLASS`) diz como algo está indo. Valor positivo ou negativo: `valueToneClass`.
- Sem hex e sem paleta crua do Tailwind (`text-emerald-600`, `bg-rose-50`) em código novo. Cor nova vira token em `globals.css` ou entrada em `tone.ts`. **(dívida)** ~500 classes de paleta crua e hex em 17 arquivos: não copie.

## Padrões de produto (já decididos)

- **Ação longa no servidor** (sync, geração de relatório, importação) bloqueia a tela com overlay de progresso + `useBeforeUnloadGuard` (aviso ao fechar a aba). **(dívida)** existem 5 overlays quase iguais (`DreSyncOverlay`, `TaxReportGenerationOverlay`, `FullShipmentImportOverlay`, `StockBlockingOverlay`, `RotinaRefreshOverlay`). **(alvo)** `ui/blocking-overlay.tsx`. Ao criar o sexto, proponha extrair (regra dos dois).
- **Avisos de auditoria** (inconsistências informativas) são discretos: ícone `Info` cinza, abertos sob demanda. Nunca âmbar ou exclamação. Item que exige ação do usuário fica separado.
- **Tabelas:** **(dívida)** 29 arquivos com `<table>` cru. **(alvo)** `ui/table` via `npx shadcn add table` na próxima tabela nova.
- **Tela de lista** (cabeçalho, nota de uma linha, filtros com contagem, linha com Editar + ⋯): siga [`docs/decisions/0002-padrao-de-tela-de-lista.md`](../../docs/decisions/0002-padrao-de-tela-de-lista.md).
- **Copy** em português do Brasil, frase curta, sem jargão técnico para o vendedor. A marca é "a Maipo" (feminino), vinda do módulo `lib/brand`.

## Dados no client

- Server Component por padrão. `"use client"` só para estado, efeito, evento ou API do navegador, e o mais baixo possível na árvore (folhas, não layouts).
- GET no client: `useApiResource` (recurso simples) ou `useWidgetFetch` (widgets com cache). Não escreva `useState` + `useEffect` + `fetch` novo. Erro via `readApiError` + `formatApiErrorMessage`. **(dívida)** ~40 componentes têm `fetch` próprio.
- Mutation: depois da resposta, mescle o resultado no estado local (padrão atual). Botão fica desabilitado enquanto envia.

## Performance

- Bibliotecas pesadas (`jspdf`, `xlsx`) com `import()` dinâmico no clique de exportar, nunca no topo de um Client Component.
- Lista longa: paginar primeiro; se precisar mostrar tudo, `@tanstack/react-virtual` (já instalado).
- Imagens do ML com `next/image` (domínios já liberados em `next.config.ts`).
- `memo`, `useMemo` e `useCallback` só com motivo medido.

## Acessibilidade e mobile

- HTML semântico; `label` em todo input; `aria-label` em botão só com ícone; foco visível; tudo operável pelo teclado (os primitivos Radix já dão isso, não quebre).
- Toda tela funciona em largura de celular (o dashboard tem `DashboardMobileTabBar`; teste com `useIsMobile` quando o layout mudar).

## Testes de componente

- Em `__tests__/` ao lado do componente; rodar com `npm run test:dom`.
- Busque por papel e nome (`getByRole("button", { name: … })`), não por classe nem test id.
