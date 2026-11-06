# Fase 3 — Plano de Testes, Evidências e Refatoração

**Projeto:** GameStore-LES  
**Disciplina:** Engenharia de Software III  
**Branch:** `es3`  
**Data:** 06/11/2026

---

## 1. Objetivo e escopo

Este documento atende à Fase 3 da disciplina, cujo foco é garantir que a arquitetura do GameStore-LES suporta mudanças e continua funcionando corretamente. A entrega é composta por três itens, mapeados diretamente nas seções seguintes:

| Item exigido | Onde está neste documento |
|---|---|
| 1. Plano de testes com pelo menos 5 casos fundamentais | Seções 2 e 3 (sete casos: CT-01 a CT-07) |
| 2. Evidência da execução de pelo menos um teste | Seção 5, com saídas completas e capturas de tela |
| 3. Código refatorado com correções baseadas nos testes | Seção 6 |

O sistema é uma loja de jogos eletrônicos com catálogo, cadastro de clientes, carrinho, checkout, cupons, acompanhamento de pedidos, trocas e painel administrativo com análise de vendas. A API usa Node.js, TypeScript, Express e Prisma sobre SQLite; a interface usa React e Vite.

O escopo dos testes desta fase é o fluxo comercial e as regras de negócio associadas: autenticação e autorização, carrinho e estoque, checkout, cupons, transições de status, análise de vendas e cálculo de frete. Ficam fora do escopo:

- o assistente de recomendações com IA, por depender de um serviço externo não determinístico;
- testes de carga e de segurança ofensiva;
- navegadores além do Chromium nesta execução;
- acessibilidade e responsividade em dispositivos físicos.

---

## 2. Estratégia de testes

### 2.1 Níveis adotados

A suíte combina testes de unidade, de integração HTTP e de ponta a ponta. A distribuição segue a lógica da pirâmide: muitos testes rápidos e isolados na base, poucos testes caros no topo.

```mermaid
flowchart LR
    UNIT["Unidade — 57 testes<br/>Node Test Runner, sem banco"]
    INT["Integração HTTP — 8 cenários<br/>Playwright request + SQLite real"]
    E2E["E2E e interface — 10 cenários<br/>Playwright + Chromium"]
    UNIT --> INT --> E2E
```

- **Unidade (57):** exercitam funções e serviços puros — frete, cupons, transições de status, expiração do carrinho e formatação monetária. Não abrem banco nem sobem servidor.
- **Integração HTTP (8):** usam o cliente de requisições do Playwright contra a API real, com sessão, cookies e SQLite. Cobrem autenticação, carrinho, transições administrativas e consultas de vendas.
- **Ponta a ponta (10):** abrem o Chromium, navegam pela interface e verificam o resultado visível ao usuário — checkout, perfil e gráfico de vendas.

Ao todo, **75 verificações automatizadas** compõem a suíte.

### 2.2 Ferramentas e justificativa

| Camada | Ferramenta | Motivo da escolha |
|---|---|---|
| Unidade | `node:test` + `node:assert/strict`, executados com `tsx` | Runner nativo do Node.js, sem dependência adicional e com execução em cerca de 1 segundo |
| Integração e E2E | Playwright 1.64.1 (Chromium) | Já era usado desde a Etapa 1; permite testar API e interface no mesmo projeto, com traces e capturas em caso de falha |
| Dados | Seed determinístico + Prisma Client nos testes | Garante massas reproduzíveis e permite montar/restaurar cenários diretamente no banco |

### 2.3 Critérios de entrada e saída

**Entrada:** dependências instaladas, banco migrado e populado, código compilando.

**Saída:** todos os testes da suíte aprovados, builds de API e web concluídos sem erro e evidências arquivadas. Uma falha impede o aceite da entrega e deve ser investigada antes da conclusão.

### 2.4 Ambiente e execução

| Item | Configuração |
|---|---|
| Sistema operacional | Windows 11 |
| Node.js | 24.19.0 |
| Gerenciador de pacotes | npm (workspaces `api` e `web`) |
| Banco | SQLite em `api/prisma/dev.db`, recriado pelo seed antes do E2E |
| Navegador | Chromium fornecido pelo Playwright |
| Paralelismo | 1 worker, execução serial |
| Timeout | 60 s por teste; 10 s por asserção |

Comandos usados:

```bash
npm run test:unit    # 57 testes de unidade, sem tocar no banco
npm run test:e2e     # recria o banco e executa os 18 cenários Playwright
npm run build -w api
npm run build -w web
```

O script `test:e2e` executa `prisma migrate reset --force` antes do Playwright. Isso garante que cada execução parta do mesmo estado, mas **apaga dados criados manualmente** no banco local.

### 2.5 Massa de teste e isolamento

- Contas fixas: `cliente@demo.com` / `Senha@123` e `admin@demo.com` / `Admin@123`.
- O seed cria 30 jogos, cinco usuários, endereços, cartões, oito cupons e 234 pedidos históricos.
- Os testes de carrinho limpam o carrinho antes e depois; os de status restauram o estado original em `finally`; os de vendas revertem alterações no banco ao final.
- Cenários que dependem de pedidos criados por outros testes são executados em série, na mesma ordem em que aparecem na suíte.

---

## 3. Casos de teste

### 3.1 Visão geral

| ID | Caso de teste | Tipo | Automação | Requisitos principais |
|---|---|---|---|---|
| CT-01 | Login, logout e autorização por perfil | Integração HTTP | `tests/api.spec.ts` | Sessão, perfis CLIENT/ADMIN, 401/403 |
| CT-02 | Carrinho respeita estoque e remove itens | Integração HTTP | `tests/api.spec.ts` | RF0031, RF0032, RN0031 |
| CT-03 | Checkout com endereço, cartão e múltiplos cartões | E2E | `tests/checkout.spec.ts` (cenários 1–4) | RF0033, RF0035–RF0038, RN0034 |
| CT-04 | Regras de cupons e cupom de troca | Unidade + E2E | `api/test/coupons.test.ts` e `tests/checkout.spec.ts` (cenários 5–6) | RN0033, RN0035, RN0036 |
| CT-05 | Transições de status de pedido e troca | Unidade + integração | `api/test/orderStatus.test.ts` e `tests/api.spec.ts` | RF0039–RF0044 |
| CT-06 | Análise do histórico de vendas | Integração + E2E | `tests/sales.spec.ts` (cenários 1–8) | RF0055–RF0057 |
| CT-07 | Cálculo de frete por UF | Unidade | `api/test/shipping.test.ts` | RF0034 |

Cada caso é detalhado a seguir com objetivo, pré-condições, passos e resultado esperado.

---

### 3.2 CT-01 — Login, logout e autorização por perfil

**Objetivo:** verificar que a sessão é criada apenas com credenciais válidas, que o perfil do usuário é respeitado e que o logout invalida o acesso.

**Pré-condições:** API e banco disponíveis; contas de demonstração presentes no seed.

**Passos:**

1. Enviar `POST /api/auth/login` com a senha `senha-incorreta`.
2. Autenticar com `cliente@demo.com` e consultar `GET /api/auth/me`.
3. Com a sessão do cliente, chamar `GET /api/admin/orders`.
4. Executar `POST /api/auth/logout` e repetir `GET /api/auth/me`.
5. Autenticar com `admin@demo.com` e chamar `GET /api/admin/orders`.

**Resultado esperado:**

| Passo | Resultado |
|---|---|
| 1 | HTTP **401** com mensagem de credenciais inválidas |
| 2 | HTTP **200**, usuário com papel `CLIENT` |
| 3 | HTTP **403**, acesso administrativo negado |
| 4 | HTTP **204** no logout e **401** na consulta seguinte |
| 5 | HTTP **200**, com uma página de pedidos retornada |

**Automação:** `tests/api.spec.ts:43` — aprovado.

---

### 3.3 CT-02 — Carrinho respeita estoque e remove itens

**Objetivo:** validar inclusão, alteração de quantidade, limite de estoque e remoção de itens no carrinho.

**Pré-condições:** cliente autenticado; produto `XB008` com estoque de pelo menos 2 unidades; carrinho vazio.

**Passos:**

1. Limpar o carrinho do cliente.
2. Adicionar 2 unidades de `XB008` com `POST /api/cart/items`.
3. Alterar a quantidade para o estoque disponível com `PATCH /api/cart/items/:id`.
4. Alterar a quantidade para estoque + 1.
5. Remover o item com `DELETE /api/cart/items/:id`.
6. Tentar adicionar estoque + 1 unidades.

**Resultado esperado:**

| Passo | Resultado |
|---|---|
| 2 | HTTP **201**, item com quantidade 2 |
| 3 | HTTP **200**, quantidade atualizada no limite |
| 4 | HTTP **409** com mensagem contendo “acima do estoque” |
| 5 | HTTP **200**, item ausente do carrinho |
| 6 | HTTP **409**, inclusão recusada |

**Automação:** `tests/api.spec.ts:83` — aprovado. O carrinho é limpo novamente em `finally`, mesmo em caso de falha.

---

### 3.4 CT-03 — Checkout com endereço, cartão e múltiplos cartões

**Objetivo:** comprovar que o pedido é criado a partir do carrinho, com endereço e pagamento corretos, e que as regras de valor mínimo por cartão são aplicadas.

**Pré-condições:** cliente autenticado; endereços “Casa” e “Trabalho” e cartões finais 4242 e 4444 cadastrados; produtos do seed disponíveis.

**Passos:**

1. Adicionar `XB002` (2 unidades) e `XB003` (1 unidade); ajustar `XB002` para 2 no carrinho.
2. Abrir o checkout, selecionar endereço salvo e cartão salvo, e finalizar.
3. Repetir com endereço “Trabalho” e cartão 4444.
4. Informar novo endereço e novo cartão, marcando as opções de salvar no perfil, e finalizar.
5. Adicionar dois produtos, usar dois cartões e tentar pagar R$ 5,00 no primeiro.
6. Corrigir os valores para R$ 100,00 e R$ 254,70 e finalizar.

**Resultado esperado:**

| Passo | Resultado |
|---|---|
| 1 | Subtotal de **R$ 699,60**; frete deixa o total em **R$ 719,50** |
| 2 | Pedido `PED-AAAA-XXXX` criado com status **EM ABERTO**, dois itens e total **R$ 719,50** |
| 3 | Frete **R$ 12,40**, total **R$ 112,30**, pedido com endereço e cartão corretos |
| 4 | Total **R$ 47,30**; novo endereço e novo cartão aparecem em **Meu perfil** |
| 5 | Erro informando mínimo de **R$ 10,00** por cartão (RN0034) |
| 6 | Pedido de **R$ 354,70**, com R$ 100,00 no cartão 4242 e R$ 254,70 no cartão 4444 |

**Automação:** `tests/checkout.spec.ts` — cenários 1 a 4 aprovados.

---

### 3.5 CT-04 — Regras de cupons e cupom de troca

**Objetivo:** verificar as regras de elegibilidade, o limite de um cupom promocional, o abatimento do total e a geração de cupom de troca quando os cupons excedem a compra.

**Pré-condições:** cupons do seed disponíveis; cliente com cupons de troca `TROCA40A`, `TROCA40B`, `TROCA20B` e `TROCA35B`; produtos `NS008` com valor de R$ 47,30.

**Passos:**

1. Executar os testes unitários de `planCoupons` com: nenhum cupom, cupom inexistente, cupom já utilizado, cupom expirado, cupom de troca de outro cliente, cupom promocional nominal de outro cliente e dois cupons promocionais.
2. Aplicar cupons de R$ 40,00 + R$ 20,00 sobre uma compra de R$ 47,30.
3. Acrescentar um terceiro cupom de R$ 35,00.
4. Na interface, aplicar `PROMO10` e tentar `PROMO15`.
5. Aplicar `TROCA40A` e pagar o restante de R$ 7,30 com cartão.
6. Aplicar `TROCA40B` + `TROCA20B` e finalizar a compra sem cartão.

**Resultado esperado:**

| Passo | Resultado |
|---|---|
| 1 | Rejeições com mensagens específicas; nenhum cupom retorna valores zerados; apenas um promocional é aceito (RN0033) |
| 2 | R$ 47,30 abatidos e **R$ 12,70** de excedente (RN0036) |
| 3 | Terceiro cupom recusado como “desnecessário” (RN0036) |
| 4 | Segundo promocional recusado; `PROMO10` permanece aplicado |
| 5 | Restante de **R$ 7,30** aceito no cartão, abaixo do mínimo, porque há cupom (RN0035) |
| 6 | Total **R$ 0,00**, cupom de troca de **R$ 12,70** gerado e visível no perfil |

**Automação:** `api/test/coupons.test.ts` (10 testes) e `tests/checkout.spec.ts` — cenários 5 e 6. Todos aprovados.

---

### 3.6 CT-05 — Transições de status de pedido e troca

**Objetivo:** impedir saltos e retrocessos no fluxo de pedidos e de trocas, garantindo que apenas as transições previstas sejam aceitas.

**Pré-condições:** pedido em `EM_ABERTO` no banco; administrador autenticado.

**Passos:**

1. Executar os testes unitários dos fluxos de pedido e de troca.
2. Enviar `PATCH /api/admin/orders/:id/status` com `ENTREGUE` para um pedido `EM_ABERTO`.
3. Enviar o mesmo pedido para `PAGAMENTO_REALIZADO`.
4. Tentar retornar o pedido para `EM_ABERTO`.
5. Restaurar o status original no banco.

**Resultado esperado:**

| Passo | Resultado |
|---|---|
| 1 | Fluxo válido aceito; salto direto para `ENTREGUE` bloqueado; status terminais não reabrem; fluxo de troca respeita `TROCA_SOLICITADA → AUTORIZADA → ENVIADO → RECEBIDO → PROCESSADA` e permite negação |
| 2 | HTTP **409** com “Transição inválida” |
| 3 | HTTP **200** com status `PAGAMENTO_REALIZADO` |
| 4 | HTTP **400**: o esquema de validação aceita apenas os status de avanço |
| 5 | Pedido retorna ao estado anterior, sem resíduo para os próximos testes |

**Automação:** `api/test/orderStatus.test.ts` (10 testes) e `tests/api.spec.ts:134` — aprovados.

---

### 3.7 CT-06 — Análise do histórico de vendas

**Objetivo:** validar a consulta administrativa de vendas por período e categoria, incluindo agrupamento mensal, exclusão de pedidos não entregues, controle de acesso e tempo de resposta.

**Pré-condições:** administrador autenticado; pedidos históricos do seed; banco com pedidos em status variados.

**Passos:**

1. Consultar uma categoria entre novembro de 2025 e abril de 2026 e comparar com os totais calculados diretamente no banco.
2. Consultar duas categorias no mesmo período.
3. Abrir a tela de vendas e conferir o gráfico de linhas em reais.
4. Alterar o período e verificar a atualização do resultado.
5. Consultar um mês com pedidos entregues e não entregues.
6. Alterar um pedido para `ENTREGUE` e repetir a consulta.
7. Acessar a consulta como administrador e como cliente.
8. Medir o tempo de três consultas de um período amplo.

**Resultado esperado:**

| Passo | Resultado |
|---|---|
| 1 | Meses e valores idênticos ao cálculo no banco; totais e contagem coerentes |
| 2 | Duas séries independentes, uma por categoria |
| 3 | Eixo mensal, rótulos em reais e uma linha por categoria |
| 4 | Novo período produz novos rótulos e novos valores |
| 5 | Apenas pedidos `ENTREGUE` entram no total |
| 6 | Total e contagem aumentam exatamente pelo valor do pedido alterado |
| 7 | **200** para administrador, **403** para cliente e tela “Acesso restrito” |
| 8 | Todas as respostas em até **1 segundo** (RF de desempenho) |

**Automação:** `tests/sales.spec.ts` — cenários 1 a 8 aprovados. O cenário 6 restaura o status original em `finally`.

---

### 3.8 CT-07 — Cálculo de frete por UF

**Objetivo:** garantir que o frete seja calculado pela região correta e que todas as 27 UFs mantenham os valores definidos.

**Pré-condições:** nenhuma; os testes não acessam banco nem rede.

**Passos:**

1. Calcular o frete para uma UF de cada região, com diferentes quantidades de itens.
2. Repetir para todas as 27 UFs.
3. Informar UF em minúsculas e com espaços.
4. Informar UF inexistente.
5. Comparar duas UFs da mesma região e duas de regiões diferentes.

**Resultado esperado:**

| Passo | Resultado |
|---|---|
| 1–2 | Valor igual a `taxa-base + R$ 2,50 × itens`: Sudeste R$ 9,90; Sul R$ 12,90; Centro-Oeste R$ 15,90; Nordeste R$ 18,90; Norte R$ 22,90 |
| 3 | UF normalizada e aceita |
| 4 | Erro “UF inválida” |
| 5 | Mesma instância de estratégia para a mesma região e instâncias distintas entre regiões |

**Automação:** `api/test/shipping.test.ts` (31 testes) — aprovado.

---

## 4. Matriz de rastreabilidade

| Requisito / regra | Caso de teste | Evidência de automação |
|---|---|---|
| Autenticação, sessão e autorização por perfil | CT-01 | `tests/api.spec.ts` |
| RF0031 / RF0032 — carrinho e quantidade | CT-02 | `tests/api.spec.ts` |
| RN0031 — estoque reservado e baixa | CT-02 | `tests/api.spec.ts` |
| RF0033 / RF0035–RF0038 — criação do pedido | CT-03 | `tests/checkout.spec.ts` |
| RN0034 — mínimo de R$ 10,00 por cartão | CT-03 | `tests/checkout.spec.ts` cenário 4 |
| RN0033 — um cupom promocional por compra | CT-04 | `api/test/coupons.test.ts`, cenário 5 |
| RN0035 — cartão abaixo de R$ 10,00 com cupom | CT-04 | `tests/checkout.spec.ts` cenário 5 |
| RN0036 — excedente e cupom desnecessário | CT-04 | `api/test/coupons.test.ts`, cenário 6 |
| RF0039 / RF0040 — status do pedido | CT-05 | `api/test/orderStatus.test.ts`, `tests/api.spec.ts` |
| RF0041–RF0044 — fluxo de troca | CT-05 | `api/test/orderStatus.test.ts` |
| RF0055–RF0057 — histórico de vendas | CT-06 | `tests/sales.spec.ts` |
| RF0034 — frete por região | CT-07 | `api/test/shipping.test.ts` |
| RNF0012 — auditoria das alterações | CT-05 (transição registrada) | `api/src/routes/adminOrders.ts` |

---

## 5. Execução e evidências

### 5.1 Resultado consolidado

| Verificação | Comando | Resultado |
|---|---|---|
| Testes de unidade | `npm run test:unit` | **57 aprovados, 0 falhas**, 7 suítes, ~1,08 s |
| Testes E2E e de integração | `npm run test:e2e` | **18 aprovados, 0 falhas**, 0 instáveis, 0 ignorados, 1,5 min |
| Build da API | `npm run build -w api` | Concluído sem erros |
| Build da web | `npm run build -w web` | Concluído sem erros |

### 5.2 Distribuição dos testes de unidade

| Suíte | Testes | O que cobre |
|---|---:|---|
| Strategy de frete por região | 29 | 27 UFs, normalização e UF inválida |
| ShippingStrategyFactory | 2 | Reutilização por região e separação entre regiões |
| Planejamento de cupons | 10 | Elegibilidade, RN0033, RN0035, RN0036 |
| Transições de status do pedido | 5 | Fluxo válido, saltos e estados terminais |
| Transições de troca | 5 | Fluxo válido, negação e estados terminais |
| Expiração do carrinho | 3 | Reserva de 20 minutos e cálculo da expiração |
| Formatação monetária | 3 | Valores em reais, inteiros e zero |
| **Total** | **57** | |

### 5.3 Captura — testes de unidade

Saída completa do runner nativo do Node.js, com as 57 verificações aprovadas:

![Suíte unitária com 57 testes aprovados](evidencias/testes-unitarios.png)

### 5.4 Captura — relatório do Playwright

Relatório HTML gerado após a execução E2E, com os 18 cenários aprovados:

![Relatório do Playwright com 18 cenários aprovados](evidencias/playwright-report.png)

### 5.5 Onde estão as saídas completas

| Arquivo | Conteúdo |
|---|---|
| `docs/es3/evidencias/testes-unitarios.txt` | Saída integral dos 57 testes |
| `docs/es3/evidencias/testes-e2e.txt` | Saída integral dos 18 cenários |
| `docs/es3/evidencias/playwright-report-resumo.txt` | Nomes, durações e status de cada cenário |
| `docs/es3/evidencias/*.png` | Capturas das duas execuções |

---

## 6. Código refatorado

Os testes não revelaram defeitos de comportamento no produto: as regras implementadas correspondem ao roteiro da disciplina. As correções e refatorações desta fase vieram, portanto, de dois lugares: da instabilidade observada na primeira execução E2E e da limpeza de pontos que dificultavam a leitura e a manutenção dos testes.

### 6.1 Correção — sincronização do preenchimento no login

**Sintoma:** na primeira execução da suíte, o cenário 1 do checkout falhou ao aguardar o catálogo. A captura mostrava a tela de login com os campos vazios.

**Causa:** o botão “Preencher” atualiza o estado do React de forma assíncrona. O teste clicava em “Entrar” imediatamente depois, e o envio ocorria com o estado anterior, ainda vazio. Não era um defeito do produto, mas uma condição de corrida do teste.

**Correção:** o preenchimento passou a ser repetido até que os campos refletissem os valores esperados, antes do clique em “Entrar”.

```ts
// tests/helpers.ts
await expect(async () => {
  await page.getByRole('button', { name: 'Preencher' }).click();
  await expect(email).toHaveValue('cliente@demo.com', { timeout: 1_000 });
  await expect(password).toHaveValue('Senha@123', { timeout: 1_000 });
}).toPass({ timeout: 15_000 });

await page.getByRole('button', { name: 'Entrar' }).click();
await expect(page.getByTestId('catalog-title')).toBeVisible();
```

A mesma correção foi aplicada ao login administrativo em `tests/sales.spec.ts`, usando o botão “Usar administrador” e as credenciais de administrador. Depois da correção, a suíte passou de falha no cenário 1 para **18/18 aprovados**.

### 6.2 Refatoração — normalização de UF centralizada

A fábrica de frete normalizava a UF em dois métodos diferentes (`isValidState` e `forState`). A regra foi extraída para uma função única:

```ts
// api/src/services/shipping/ShippingStrategyFactory.ts
function normalizeState(state: string): string {
  return state.trim().toUpperCase();
}

export class ShippingStrategyFactory {
  static isValidState(state: string): boolean {
    return Object.prototype.hasOwnProperty.call(STRATEGY_BY_STATE, normalizeState(state));
  }

  static forState(state: string): ShippingStrategy {
    const strategy = STRATEGY_BY_STATE[normalizeState(state)];
    if (!strategy) throw new Error(`UF inválida: ${state}`);
    return strategy;
  }
}
```

**Ganho:** uma única definição de “UF normalizada”. Se a regra mudar (por exemplo, aceitar apenas duas letras), a alteração acontece em um ponto e os testes de normalização continuam válidos.

### 6.3 Refatoração — remoção de código morto

A função `nextOrderStatus` em `api/src/services/orderStatus.ts` duplicava a leitura da tabela de transições e não era usada por nenhuma rota ou serviço. Foi removida após confirmação de que não havia referências no código:

```ts
// removido
export function nextOrderStatus(current: string): string | null {
  return (ORDER_TRANSITIONS[current] ?? [])[0] ?? null;
}
```

**Ganho:** menos uma forma de consultar a regra de transição; a única fonte de verdade passa a ser `assertOrderTransition`.

### 6.4 Refatoração — script de testes ampliado

O script `test:unit` executava apenas `test/shipping.test.ts`. Passou a executar todos os arquivos de teste da API:

```json
"test:unit": "node --import tsx --test \"test/*.test.ts\""
```

**Ganho:** um único comando cobre as 57 verificações; novos arquivos passam a ser descobertos automaticamente. O script da raiz (`npm run test:unit`) já delegava para o workspace e não precisou mudar.

### 6.5 Ajustes de documentação

O README foi atualizado para refletir a suíte atual: 18 cenários E2E, 57 testes unitários, comandos de execução e descrição dos novos testes de API. Também foi registrado que `npm run test:e2e` recria o banco.

### 6.6 Resumo dos arquivos alterados

| Arquivo | Natureza | Mudança |
|---|---|---|
| `tests/helpers.ts` | Correção de teste | Sincronização do login com `toPass` |
| `tests/sales.spec.ts` | Correção de teste | Mesma sincronização no login administrativo |
| `api/src/services/shipping/ShippingStrategyFactory.ts` | Refatoração | `normalizeState` centralizado |
| `api/src/services/orderStatus.ts` | Limpeza | Remoção de `nextOrderStatus` |
| `api/package.json` | Infraestrutura | Script executa todos os testes de unidade |
| `api/test/cart.test.ts` | Novo teste | Expiração do carrinho |
| `api/test/coupons.test.ts` | Novo teste | Regras de cupons |
| `api/test/money.test.ts` | Novo teste | Formatação monetária |
| `api/test/orderStatus.test.ts` | Novo teste | Transições de pedido e troca |
| `tests/api.spec.ts` | Novo teste | Integração HTTP: auth, carrinho e status |
| `README.md` | Documentação | Contagens e comandos atualizados |

Nenhuma rota, contrato JSON, tela ou regra de negócio foi alterada nesta fase. As mudanças de produção são preservadoras de comportamento: a normalização de UF mantém exatamente os valores anteriores, e a remoção de código morto não afeta nenhum fluxo.

---

## 7. Limitações e decisões conscientes

1. **Cobertura por requisito, não por linha.** O projeto não usa ferramenta de cobertura instrumentada. A cobertura é demonstrada pela matriz da seção 4, que liga cada caso a requisitos e regras. Uma medição percentual pode ser adicionada em uma fase futura com `c8` ou `nyc`.
2. **E2E dependente do ambiente local.** Os testes iniciam API e web e usam Chromium; não há pipeline de integração contínua configurado. A execução é reproduzível, mas exige as portas 4000 e 5173 livres.
3. **Massa de dados recriada.** `npm run test:e2e` apaga o banco local. Isso é intencional para determinismo, mas significa que dados manuais devem ser recriados depois.
4. **Estado compartilhado entre testes.** Alguns cenários dependem de pedidos criados por testes anteriores e rodam em série. É uma escolha para manter a suíte simples; testes totalmente independentes exigiriam criação e limpeza de massa própria para cada caso.
5. **Serviço de IA não testado.** A recomendação depende do Gemini e de respostas variáveis; testá-la de forma determinística exigiria simulação do provedor, o que ficou fora do escopo desta fase.
6. **Desempenho limitado a um orçamento.** O único critério de desempenho é a resposta da consulta de vendas em até 1 segundo, verificado no cenário 8. Não há testes de carga ou de concorrência.

---

## 8. Conclusão

A Fase 3 entrega uma suíte automatizada com **75 verificações**: 57 testes de unidade, 8 de integração HTTP e 10 de interface. Os sete casos de teste cobrem autenticação, carrinho e estoque, checkout, cupons, transições de status, análise de vendas e frete, com rastreabilidade explícita para os requisitos do sistema.

A execução final foi integralmente aprovada: **57/57** testes unitários, **18/18** cenários Playwright e builds de API e web sem erros. A única falha encontrada no processo estava no próprio teste de login, causada por uma condição de corrida com o estado do React, e foi corrigida com uma espera explícita até o preenchimento dos campos.

O código final incorpora essa correção e três refatorações preservadoras de comportamento: normalização de UF centralizada, remoção de código morto e ampliação do script de testes. Com isso, a entrega atende aos três itens solicitados — plano de testes, evidência de execução e código refatorado — e deixa a base preparada para a evolução do sistema.

---

## Referências

- PRESSMAN, Roger S.; MAXIM, Bruce R. *Engenharia de Software: uma abordagem profissional*. 8. ed. AMGH, 2016.
- SOMMERVILLE, Ian. *Engenharia de Software*. 10. ed. Pearson, 2019.
- Documentação do Node.js Test Runner: <https://nodejs.org/api/test.html>
- Documentação do Playwright: <https://playwright.dev/docs/intro>
- Documentação do Prisma ORM: <https://www.prisma.io/docs>
