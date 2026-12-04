# Roteiro de gravação — entrega final GameStore LES

**Uso:** seguir este arquivo no dia da gravação.  
**Duração alvo:** 40–55 minutos de vídeo final, divididos em quatro blocos.  
**Regra de ouro:** a operação manual (bloco 2) é uma tomada contínua, do cadastro do cliente até a segunda compra com o cupom da troca. Os outros blocos podem ser gravados separadamente e emendados na edição.

---

## 0. Antes de apertar “gravar”

### Ambiente

- [ ] `npm run db:reset` para começar com o seed limpo.
- [ ] `npm run dev` e confirmar API em `http://localhost:4000` e web em `http://localhost:5173`.
- [ ] Fechar notificações do Windows, Discord, WhatsApp e atualizações.
- [ ] Resolução 1920x1080; fonte do navegador em 110–125%; fonte do editor em 16–18 px.
- [ ] Testar microfone e gravador (OBS, PowerPoint ou ferramenta de tela).
- [ ] Abrir uma segunda janela do navegador já logada como admin e outra como cliente? **Não** para a gravação principal: use uma janela só e mostre claramente a troca de perfil.
- [ ] Ter o PPT aberto em modo apresentação.
- [ ] Ter o VS Code aberto nos arquivos que serão explicados, com abas organizadas.

### Contas

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Administrador | `admin@demo.com` | `Admin@123` |
| Cliente novo | e-mail definido no cadastro (ex.: `marina.alves@demo.com`) | `Senha@123` |

### Dados do cliente novo (sugestão)

| Campo | Valor |
| --- | --- |
| Nome | Marina Alves |
| Gênero | Feminino |
| Nascimento | 14/05/1997 |
| CPF | usar um CPF válido ainda não cadastrado (gerar ou conferir no ensaio) |
| Telefone | (11) 98888-7766 |
| E-mail | `marina.alves@demo.com` |
| Senha | `Senha@123` |
| Endereço residencial | Rua Pelotas, 120, Vila Mariana, São Paulo/SP, 04012-000 |
| Endereço de cobrança | mesmo endereço |
| Endereço de entrega | Rua Pelotas, 120, Vila Mariana, São Paulo/SP, 04012-000 |
| Cartão 1 (no cadastro) | Visa 4111 1111 1111 1111, titular MARINA ALVES, CVV 123 |
| Cartão 2 (no perfil) | Mastercard 5555 5555 5555 4444, titular MARINA ALVES, CVV 123 |
| Cartão 3 (no perfil) | Elo 6362 9700 0000 0000, titular MARINA ALVES, CVV 123 |

> Confirme as bandeiras disponíveis no seed e use números de teste que passem na validação. O sistema grava apenas bandeira, nome e últimos 4 dígitos.

### Cupom inicial da compra

O cliente é novo e ainda não tem cupom. No vídeo, o **administrador** emite um cupom de troca de **R$ 50,00** para ele, no dossiê do cliente, e explica: “este cupom foi emitido pelo administrador para esta demonstração; na operação real ele viria de uma troca anterior”.

Plano B: rodar o script de preparação `npm run demo:cupom -- marina.alves@demo.com 5000` e mostrar o terminal por 5 segundos, explicando a origem.

### Carrinho da primeira compra (9 itens)

| Produto | Código | Preço unitário | Qtd. | Total |
| --- | --- | --- | --- | --- |
| Sea of Thieves (A) | XB005 | R$ 99,90 | 4 | R$ 399,60 |
| Ori and the Will of the Wisps (B) | XB006 | R$ 79,90 | 2 | R$ 159,80 |
| Hollow Knight (C) | NS008 | R$ 34,90 | 1 | R$ 34,90 |
| Bloodborne (D) | PS005 | R$ 99,90 | 1 | R$ 99,90 |
| Gears 5 (E) | XB002 | R$ 149,90 | 1 | R$ 149,90 |

- Subtotal: **R$ 844,10**
- Frete para São Paulo/SP com 9 itens: R$ 9,90 + 9 × R$ 2,50 = **R$ 32,40**
- Total: **R$ 876,50**
- Cupom de troca: **R$ 50,00**
- Restante nos cartões: **R$ 826,50**

### Rateio dos 3 cartões (sugestão)

| Cartão | Valor |
| --- | --- |
| Visa •••• 1111 | R$ 300,00 |
| Mastercard •••• 4444 | R$ 300,00 |
| Elo •••• 0000 | R$ 226,50 |
| **Total** | **R$ 826,50** |

> A soma dos cartões + cupom deve fechar exatamente R$ 876,50. Mostre essa conta em voz alta.

### Segunda compra (depois da troca)

- Cupom gerado pela troca de 1 unidade de Sea of Thieves: **R$ 99,90**.
- Produto escolhido: Marvel’s Spider-Man 2 (PS003), R$ 299,90.
- Frete SP com 1 item: R$ 9,90 + R$ 2,50 = **R$ 12,40**.
- Total: **R$ 312,30**.
- Cupom: **R$ 99,90**.
- Cartão: **R$ 212,40**.

> Se o preço/estoque do produto mudar, ajuste no ensaio. O importante é o total ser maior que o cupom e a diferença ir para o cartão.

---

## 1. Bloco 1 — Abertura e PPT (10–15 min)

### 1.1 Abertura (1–2 min)

Fale olhando para a câmera:

- nome completo e papel no projeto;
- se for dupla, cada um diz o que implementou;
- frase de transição: “Vamos mostrar o sistema funcionando e depois explicar o código.”

### 1.2 PPT (8–12 min)

Siga a ordem dos slides. Para cada bloco, diga em uma frase o que ele prova:

1. **O e-commerce:** o que a GameStore vende (jogos digitais/físicos de Xbox, PlayStation e Nintendo), quem usa (cliente e administrador) e as funcionalidades principais (catálogo, carrinho, checkout com múltiplos cartões e cupons, perfil, pedidos, trocas, gráfico e chat).
2. **Tecnologias planejadas x usadas:** mostre a tabela e explique as mudanças em uma frase cada (ex.: SQLite em vez de PostgreSQL para simplificar a entrega local; SVG nativo em vez de biblioteca de gráfico para não adicionar dependência; Gemini para conversa + recomendador local para o ranking).
3. **Checklist RF/RNF/RN:** não leia todos. Diga como está organizado, mostre 3–4 exemplos de implementado, parcial e não implementado, e assuma os parciais com o motivo.
4. **Cenários de testes:** mostre a lista em bullets; diga que todos serão executados no bloco 3, na mesma ordem.
5. **Demais entregas:** DVP, caso de uso, casos de teste e estimativa; diga onde estão no pacote.
6. **Etapas 1–5:** use um slide por etapa para provar a evolução; não repita o que já foi dito.

Transição para o sistema: “Agora vou operar o sistema pela interface, com um cliente novo, do cadastro até a segunda compra.”

---

## 2. Bloco 2 — Operação manual (15–25 min, tomada contínua)

> Mostre sempre quem está operando. Use o nome no canto da tela ou diga “agora estou como administrador” / “agora como cliente”.

### Passo 2.1 — Administrador cadastra o cliente

1. Login como `admin@demo.com`.
2. Admin → Clientes → **Novo cliente**.
3. Preencha os dados obrigatórios — CPF e telefone são mascarados durante a digitação.
4. No endereço residencial, digite o CEP **04012-000**: logradouro, bairro, cidade e UF são preenchidos automaticamente pelo ViaCEP. Complete número (120) e observações; cobrança e entrega reaproveitam o mesmo endereço.
5. Marque “Cadastrar um cartão para este cliente” e informe o Visa •••• 1111.
6. Salve e abra o dossiê do cliente.
7. Mostre que o cliente foi criado com código `CLI-xxxx` e situação ativo.

**Narração:** “O administrador só cadastra, consulta e ativa/inativa. A manutenção dos dados é feita pelo próprio cliente.”

### Passo 2.2 — Administrador emite o cupom de troca

1. No dossiê do cliente, use a ação **Emitir cupom de troca**.
2. Informe **R$ 50,00**.
3. Mostre o cupom na lista de cupons do dossiê, com tipo “Troca” e situação “Disponível”.

**Narração:** “Este cupom foi emitido pelo administrador para a demonstração. Na operação real, ele viria de uma troca anterior. O cliente novo precisa dele para a primeira compra.”

### Passo 2.3 — Cliente altera o endereço de entrega

1. Logout do admin; login como o cliente novo.
2. Abra **Meu perfil** → **Endereços**.
3. Altere o endereço de entrega (ex.: número 120 → 125, ou complemento “Apto 42”).
4. Salve e recarregue a página. Mostre que a alteração persistiu.

**Narração:** “A alteração foi gravada no banco; não é só estado da tela.”

### Passo 2.4 — Cliente adiciona os outros 2 cartões

1. Ainda em **Meu perfil** → **Cartões**.
2. Adicione o Mastercard •••• 4444 e o Elo •••• 0000 (com nome impresso e CVV).
3. Mostre os 3 cartões na lista, com um preferencial.

**Narração:** “O cliente tem 3 cartões cadastrados; o número completo e o CVV não são gravados, só bandeira, nome e últimos 4 dígitos.”

### Passo 2.5 — Montagem do carrinho (9 itens)

1. Vá para a página inicial / catálogo.
2. Adicione:
   - Sea of Thieves: 4 unidades;
   - Ori and the Will of the Wisps: 2 unidades;
   - Hollow Knight: 1;
   - Bloodborne: 1;
   - Gears 5: 1.
3. Abra o carrinho e mostre os 5 produtos e o total de 9 itens.
4. Mostre o subtotal **R$ 844,10** e o aviso de reserva de estoque de 20 minutos.

**Narração:** “São 9 itens no total. O produto A, Sea of Thieves, tem 4 unidades e será usado na troca de apenas 1 unidade.”

### Passo 2.6 — Checkout: endereço, cupom e recusa dos R$ 10,00

1. Clique em **Finalizar compra**.
2. Selecione o endereço de entrega (São Paulo/SP).
3. Mostre o frete **R$ 32,40** e o total **R$ 876,50**.
4. Adicione os cartões e tente colocar **R$ 5,00** em um deles, completando o restante nos outros (R$ 410,75 e R$ 410,75). Clique em finalizar.
5. Mostre a recusa: “Cada cartão deve ter no mínimo R$ 10,00, com ou sem cupom (RN0034).”
6. **Narração:** “Cada cartão precisa de pelo menos R$ 10,00. Agora vou aplicar o cupom de troca e repetir a tentativa com R$ 5,00.”
7. Aplique o cupom de troca de **R$ 50,00**.
8. Confirme que o restante passou a **R$ 826,50**.
9. Repita a tentativa: **R$ 5,00** no primeiro cartão e **R$ 410,75** nos outros dois. Finalize e mostre a recusa novamente.
10. **Narração:** “O cupom reduziu o total, mas o mínimo de R$ 10,00 por cartão continua valendo. Vou distribuir corretamente.”
11. Distribua:
   - Visa: R$ 300,00;
   - Mastercard: R$ 300,00;
   - Elo: R$ 226,50.
12. Mostre “Valor completo” e a soma: 300,00 + 300,00 + 226,50 = 826,50 (o cupom de R$ 50,00 completou os R$ 876,50).
13. Finalize. Mostre o número do pedido `PED-2026-xxxx` e o total.

**Narração:** “O cupom abateu R$ 50,00 e os três cartões pagaram os R$ 826,50 restantes. A soma fecha exatamente com o total do pedido, incluindo o frete.”

### Passo 2.7 — Administrador altera o status

1. Logout do cliente; login como admin.
2. Admin → Pedidos; localize o pedido pelo número.
3. Mostre o status **EM ABERTO**.
4. Avance para **PAGAMENTO REALIZADO**.
5. Avance para **EM TRANSPORTE**.
6. Avance para **ENTREGUE**.
7. Mostre o histórico/auditoria, se a tela exibir.

**Narração:** “O fluxo é EM ABERTO → PAGAMENTO REALIZADO → EM TRANSPORTE → ENTREGUE. O administrador é quem avança o status.”

### Passo 2.8 — Cliente solicita a troca de 1 unidade do produto A

1. Logout do admin; login como cliente.
2. **Meus pedidos** → abra o pedido entregue.
3. No item Sea of Thieves (4 unidades), clique em **Solicitar troca**.
4. Informe a quantidade **1** (não 4) e o motivo “produto com defeito”.
5. Confirme e mostre o status **TROCA SOLICITADA** no item.

**Narração:** “O pedido tem 4 unidades, mas a troca é de apenas 1. O sistema controla a quantidade trocada item a item.”

### Passo 2.9 — Administrador autoriza e recebe

1. Logout; login como admin.
2. Admin → Pedidos → aba **Trocas**; localize a solicitação.
3. Mostre o status **TROCA SOLICITADA**.
4. Clique em **Autorizar**. Mostre **TROCA AUTORIZADA**.
5. Volte ao cliente (ou mostre a visão dele) e marque o item como **enviado**. Mostre **ITEM ENVIADO**.
6. Como admin, clique em **Confirmar recebimento**; marque **devolver 1 unidade ao estoque**; confirme.
7. Mostre **ITEM RECEBIDO** e o estoque do Sea of Thieves reposto em 1 unidade.
8. Mostre o cupom gerado automaticamente para o cliente, no valor de **R$ 99,90** (1 × R$ 99,90), na área do cliente ou no dossiê.

**Narração:** “No recebimento, o sistema gera o cupom de troca com o valor da unidade devolvida. O cupom fica disponível no perfil do cliente.”

> Se o fluxo exigir “processar troca” depois do recebimento, clique e mostre **TROCA PROCESSADA**. O cupom já foi gerado no recebimento.

### Passo 2.10 — Cliente usa o cupom da troca em uma nova compra

1. Login como cliente.
2. Abra **Meu perfil** → **Cupons** e mostre o cupom `TROCA-...` de **R$ 99,90**.
3. Volte ao catálogo e adicione **Marvel’s Spider-Man 2** (R$ 299,90).
4. Checkout: endereço de entrega, frete **R$ 12,40**, total **R$ 312,30**.
5. Aplique o cupom de **R$ 99,90**.
6. Mostre o restante **R$ 212,40** e pague com um cartão.
7. Finalize e mostre o novo número de pedido.

**Narração:** “O cupom gerado pela troca foi usado na nova compra; a diferença foi paga no cartão. O ciclo de pós-venda fecha.”

### Passo 2.11 — Administrador consulta o gráfico

1. Login como admin.
2. Admin → **Análise de vendas**.
3. Selecione o período **11/2025 a 03/2026** (cobre 10/11/2025 a 15/03/2026).
4. Selecione as três categorias (Xbox, PlayStation, Nintendo Switch).
5. Mostre o gráfico e explique:
   - eixo X: mês/ano;
   - eixo Y: valor das vendas em reais;
   - uma linha por categoria;
   - legenda com cor, nome e total;
   - tooltip com categoria, mês e valor;
   - só pedidos **ENTREGUE** entram no cálculo.
6. Mostre a consulta sendo feita (se a tela exibir o tempo de resposta, mostre que está abaixo de 1 s).

### Passo 2.12 — Chat de recomendação

1. Ainda como cliente (ou volte para o cliente), abra **Assistente** / `/recommendations`.
2. **Recomendação válida:** “Quero um jogo de aventura para Xbox com até R$ 100,00.”
   - Mostre que a resposta cita um jogo que existe no catálogo (ex.: Sea of Thieves) e que o card do jogo aparece.
3. **Fora de contexto 1:** “Queria um livro para ler no fundo do mar ou no chuveiro.”
4. **Fora de contexto 2:** “Vocês vendem disco de freio? Vi que a loja vende disco de vinil.”
5. **Fora de contexto 3:** “Um disco de freio para disco voador.”
6. **Fora de contexto 4:** “Um creme facial para amigos extraterrestres.”
7. **Fora de contexto 5:** “Vocês vendem o console PlayStation 5?” (produto real de mercado, mas não é jogo do catálogo).
8. **Pedido criativo de sua autoria:** “Quero um jogo que funcione sem energia elétrica e que seja entregue por pombo-correio.”
9. Para cada um, mostre a resposta educada de recusa e, se houver, o redirecionamento para o catálogo. Nenhum produto inexistente pode aparecer.

**Narração:** “O guardrail classifica a mensagem antes do Gemini. Só o escopo da loja chega ao modelo. A resposta também é validada contra o catálogo: o chat só mostra card de jogo que o texto citou e que existe no banco.”

---

## 3. Bloco 3 — Testes automatizados (10–20 min)

### 3.1 Mostrar a ferramenta e a organização

1. Abra o VS Code na raiz.
2. Mostre `playwright.config.ts` e `playwright.demo.config.ts`.
3. Mostre a pasta `tests/`.
4. Diga: “Playwright, com Firefox visível; `workers: 1`; `slowMo` para acompanhar; os testes sobem API e web automaticamente.”

### 3.2 Rodar todos os cenários congelados no D1

Comando sugerido (criar no D1 se ainda não existir):

```bash
npm run db:reset
npx playwright test --config=playwright.demo.config.ts
```

Se o comando acima rodar só os dois roteiros de demonstração, ajuste o `testMatch` ou crie um `npm run test:entrega` que inclua:

- `tests/01-venda-fluxo-completo.spec.ts`;
- `tests/02-novo-cliente.spec.ts`;
- `tests/03-analise-grafico-vendas.spec.ts` (restaurado/adaptado);
- `tests/api.spec.ts` (se for mantido);
- `tests/checkout.spec.ts` (se for mantido).

### 3.3 Para cada cenário, dizer

- o nome do cenário;
- o objetivo (o que ele verifica);
- o requisito do DRS relacionado;
- o resultado (aprovado/reprovado).

Não corte se um cenário falhar. Explique o motivo e o que seria necessário para corrigir, como o PDF pede.

### 3.4 Mostrar o resultado final

- relatório do Playwright no terminal com todos os cenários;
- se houver HTML report, abra e mostre;
- diga o total: “X de X cenários aprovados”.

---

## 4. Bloco 4 — Explicação do código (10–15 min)

### 4.1 Fluxo de venda

Abra os arquivos nesta ordem e explique o caminho:

1. `web/src/pages/Checkout.tsx`
   - onde monta o payload (`addressId`/`newAddress`, `couponIds`, `cards`);
   - para qual endpoint envia (`POST /api/checkout/orders`), método HTTP e formato.
2. `api/src/routes/checkout.ts`
   - `orderSchema` (Zod) valida o corpo;
   - `createOrder` é chamado.
3. `api/src/services/orders.ts`
   - `createOrder`: carrega carrinho, valida endereço, calcula frete, chama `planCoupons`;
   - `CARD_MIN_CENTS = 1000`: recusa cartão abaixo de R$ 10,00 quando não há cupom (RN0034);
   - `planCoupons`: cupom promocional único (RN0033), cupom de troca do dono, excedente vira cupom (RN0036), cupom desnecessário é recusado;
   - valida soma dos cartões = restante;
   - transação Prisma: cria `Order`, `OrderItem`, `CardPayment`, `CouponUsage`; baixa estoque com `updateMany` condicional; grava `AuditLog`;
   - gera o número `PED-AAAA-NNNN` e devolve para a tela.
4. Banco
   - mostre as tabelas `Order`, `OrderItem`, `CardPayment`, `CouponUsage`, `Product` (estoque) e uma linha criada.
5. Retorno
   - `serializeOrder` devolve o número; a tela mostra `order-number`.

**Perguntas que você deve saber responder:** por que a transação existe; o que acontece se a baixa de estoque falhar; por que o valor é em centavos; por que o cupom é validado no backend e não só na tela.

### 4.2 Gráfico de análise

1. `web/src/pages/admin/SalesHistoryPage.tsx`: seletores de mês, chamada para `/api/admin/sales-history?start=...&end=...&categories=...`.
2. `api/src/routes/adminSales.ts`: valida `AAAA-MM`, rejeita fim antes do início (RF0056), monta os buckets mensais, busca pedidos `ENTREGUE` no intervalo e agrega por plataforma.
3. Consulta: `prisma.order.findMany` com `status: 'ENTREGUE'` e `createdAt` entre as datas; explique que a agregação é feita em JS e por que isso foi escolhido.
4. `web/src/components/SalesLineChart.tsx`: SVG nativo, uma `polyline` por categoria, eixos em R$, legenda e tooltip.
5. Diga por que não usou biblioteca: menos dependência, controle total do SVG, gráfico simples de linhas.

### 4.3 Chat de recomendação

1. `api/src/routes/ai.ts`: recebe a mensagem, classifica o escopo, monta o catálogo e o prompt, chama o Gemini, valida a resposta.
2. `api/src/services/chatScope.ts`: guardrail antes do modelo; emergência, atenção e fora de escopo; só `LOJA` chega ao Gemini.
3. `api/src/services/aiChat.ts`: `buildSystemPrompt` inclui o catálogo e as regras; `buildChatRecommendations` só cria card de jogo citado no texto e existente no catálogo.
4. `api/src/services/gemini.ts`: integração HTTP com a API do Google; modelo e chave vêm do `.env`.
5. `api/src/services/recommendation.ts`: recomendador local treinado com histórico de compras e avaliações; regressão logística; o LLM não escolhe o ranking sozinho.
6. Estratégia de treinamento: instruções de sistema + catálogo como contexto + recomendador local + validação da resposta contra o catálogo. Mostre onde cada uma está no código.

**Perguntas que você deve saber responder:** por que o guardrail é necessário; o que acontece se o Gemini inventar um jogo; como a resposta é validada; por que o treinamento é local e não na nuvem.

---

## 5. Dicas de gravação

- Fale devagar e diga o que está fazendo antes de clicar.
- Não corte a operação manual no meio; se errar, continue e explique, ou regrave o bloco inteiro.
- Nos testes, deixe o navegador visível e o terminal ao lado; aumente a fonte.
- No código, abra só os arquivos que vai citar; feche abas que não interessam.
- Mostre o número do pedido e os valores em voz alta; são evidências para a correção.
- Se o chat falhar por cota/chave, não esconda: explique e regrave aquele trecho depois de configurar a chave.

---

## 6. Checklist pós-gravação

- [ ] Vídeo tem a apresentação dos integrantes no início.
- [ ] PPT aparece e cobre os blocos obrigatórios.
- [ ] Operação manual está contínua e mostra admin/cliente.
- [ ] Os 5 produtos e as quantidades corretas aparecem.
- [ ] A recusa de R$ 10,00 aparece duas vezes: sem cupom e com o cupom aplicado.
- [ ] O número do pedido aparece.
- [ ] Os status EM TRANSPORTE e ENTREGUE aparecem.
- [ ] A troca de 1 unidade, o recebimento e o cupom gerado aparecem.
- [ ] A segunda compra com o cupom e a diferença no cartão aparecem.
- [ ] O gráfico do período aparece.
- [ ] O chat recomenda e recusa os 5 pedidos + o criativo.
- [ ] Todos os testes do PPT são executados e o resultado final aparece.
- [ ] O código da venda, do gráfico e do chat é explicado.
- [ ] Áudio e tela legíveis; vídeo exportado e assistido do início ao fim.
