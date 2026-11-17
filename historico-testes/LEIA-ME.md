# Histórico dos testes automatizados (arquivados em 17/11/2026)

Os testes automatizados do projeto foram **apagados de propósito** para serem
recriados do zero, pelo próprio autor do projeto. Esta pasta é apenas um
arquivo de referência: nada aqui é executado pelo build, pelo dev ou por
qualquer script. A documentação em `docs/` não foi alterada.

Além desta cópia, os testes originais continuam no histórico do Git até o
commit `761e70d` (branch `es3`), caso seja preciso consultar diffs ou versões
anteriores.

## O que existia

### 1. Testes unitários da API — `unitarios/` (origem: `api/test/`)

- Ferramenta: runner nativo do Node (`node:test` + `node:assert/strict`),
  executado com `tsx` (sem Jest/Vitest).
- Comando antigo: `npm run test:unit` → `node --import tsx --test "test/*.test.ts"` (dentro de `api/`).
- Não usavam banco de dados: testavam funções puras de `api/src/services/`.

| Arquivo | O que cobria |
| --- | --- |
| `cart.test.ts` | Expiração do carrinho: TTL de 20 minutos (`CART_TTL_MINUTES`), cálculo de `cartExpiryFrom` e imutabilidade da data original. |
| `money.test.ts` | `formatBRL`: centavos → "R$ 12,34", separador de milhar, zero. Normalizava o espaço não separável (`\u00a0`) do `Intl`. |
| `orderStatus.test.ts` | Máquina de estados do pedido (`EM_ABERTO → PAGAMENTO_REALIZADO → EM_TRANSITO → ENTREGUE`, mais `CANCELADO`) e da troca (`NENHUMA → SOLICITADA → AUTORIZADA → ENVIADO → RECEBIDO → PROCESSADA`, com `TROCA_NEGADA`). Bloqueios de salto, retrocesso e reabertura. |
| `shipping.test.ts` | Frete por UF (Strategy): tabela de preços por região (Sudeste 990, Sul 1290, Centro-Oeste 1590, Nordeste 1890, Norte 2290 centavos) + adicional por item; normalização de UF; `ShippingStrategyFactory` reutilizando a mesma estratégia por região. |
| `coupons.test.ts` | `planCoupons` com um repositório falso (mock do Prisma): cupom inexistente/usado/expirado/de outro cliente, apenas 1 promocional por compra (RN0033), excedente que vira cupom de troca (RN0036), rejeição de cupom desnecessário, ids duplicados. |

### 2. Testes E2E — `e2e/` (origem: `tests/` + configs na raiz)

- Ferramenta: Playwright (`@playwright/test` ^1.64.1), só Chromium,
  `workers: 1` e modo `serial` (um teste por vez, na ordem).
- `playwright.config.ts` subia API (porta 4000) e web (porta 5173) via
  `webServer` com `reuseExistingServer: true`.
- Comandos antigos (na raiz, todos faziam `npm run db:reset` antes):
  - `npm run test:e2e` — suíte completa, headless.
  - `npm run test:demo` — só `sales.spec.ts`, UI mode do Playwright.
  - `npm run test:demo:browser` — só `sales.spec.ts`, Chromium visível,
    tela cheia (`viewport: null` + `--start-maximized`), `slowMo: 1500` e
    pausas extras ativadas por `metadata.demo`.

| Arquivo | O que cobria |
| --- | --- |
| `helpers.ts` | Funções compartilhadas: login (botão "Preencher" + "Entrar"), adicionar ao catálogo via `data-testid`, abrir checkout, selecionar endereço/cartão salvos, finalizar pedido e conferir status "EM ABERTO". |
| `api.spec.ts` | API via `request` do Playwright (sem tela): CT-01 login/logout/403 por perfil; CT-02 carrinho respeita estoque (409 acima do estoque) e remove itens; CT-05 transições de status na API admin (409 salto inválido, 400 retrocesso). Usava Prisma direto no SQLite para preparar/restaurar dados. |
| `checkout.spec.ts` | 7 cenários de compra pela tela: múltiplos itens e ajuste de quantidade; endereço/cartão salvos; novo endereço e cartão incorporados ao perfil; múltiplos cartões com mínimo de R$ 10,00 por cartão; cupom com cartão abaixo de R$ 10,00 (RN0035); excedente de cupons gerando cupom de troca (RN0036); listagem de pedidos "EM ABERTO". |
| `sales.spec.ts` | 7 cenários do gráfico de vendas (`/admin/vendas`): soma mensal por categoria (só ENTREGUE); formato do gráfico (eixos em R$, pontos por mês); mudança de período recalcula; status ≠ ENTREGUE fica fora; pedido que vira ENTREGUE aparece na consulta seguinte; acesso só para admin; resposta da consulta em < 1 s (media `fetch` dentro da página). Comparava a tela com totais calculados direto no banco via Prisma. |

## Dados do seed que os testes antigos assumiam

Ao recriar, lembre que os valores conferidos dependem de `api/prisma/seed.ts`
(o `db:reset` rodava antes de cada suíte E2E):

- Usuários: `cliente@demo.com` / `Senha@123` e `admin@demo.com` / `Admin@123`.
- Produtos citados: XB002 (Gears 5), XB003 (Halo Infinite), XB004, XB005,
  XB008, NS008; catálogo com 30 jogos.
- Endereços salvos: "Casa" e "Trabalho" (frete R$ 12,40 para os exemplos usados).
- Cartões salvos: Visa •••• 4242 e Mastercard •••• 4444.
- Cupons: PROMO10, PROMO15 (promocionais), TROCA40A, TROCA40B, TROCA20B,
  TROCA35B (troca).
- Vendas: pedidos ENTREGUE espalhados por meses de 2025-06 a 2026-11, com
  pedidos EM_TRANSITO em 2026-03 e mistura de status em 2026-09.
- Números de pedido no formato `PED-AAAA-NNNN`; cupom de troca gerado como
  `TROCA-PED-AAAA-NNNN`.

## Por que a suíte antiga ficou ruim (lições para a recriação)

A sensação era de testes "travados". Os principais motivos identificados:

1. **Tudo serial e em 1 worker**, com `db:reset` completo antes de cada
   execução — cada rodada demorava muito e um teste quebrava os seguintes.
2. **Retry em cima de sintoma**: o helper de login repetia o clique em
   "Preencher" com `toPass` porque o estado do React atualiza assíncrono.
   Isso mascarava o problema real (a tela deveria refletir o valor na hora).
3. **Valores do seed cravados nos testes** (R$ 719,50, contagem de 6 pedidos,
   meses fixos): qualquer mudança na massa de dados quebrava a suíte inteira.
4. **Modo demonstração misturado nos testes** (`metadata.demo`, pausas,
   `slowMo`, scroll do gráfico): lógica de apresentação dentro dos testes
   deixou o código pesado e difícil de manter.
5. **Testes E2E fazendo contas no banco via Prisma** para prever o resultado
   da tela — duplicava a regra de negócio dentro do teste.

Sugestão para o recomeço (decisão sua): escolher a ferramenta de novo sem
herdar nada, começar pequeno (poucos testes por arquivo, independentes entre
si), e só depois pensar em demonstração, se ainda for necessária.