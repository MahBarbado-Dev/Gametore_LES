# Plano de entrega final — GameStore LES

**Data do plano:** 02/12/2026  
**Prazo assumido:** 3 dias — D1 02/12, D2 03/12, D3 04/12 (se o prazo real for 05/12, use 05/12 como colchão)  
**Entrega:** vídeo + PPT + DVP + caso de uso + casos de teste + estimativa + código + scripts do banco + instruções de ambiente/deploy

Este documento organiza o que falta, o que precisa ser corrigido no sistema e a ordem de execução. O roteiro detalhado de gravação está em `ROTEIRO_GRAVACAO.md`, na mesma pasta.

---

## 1. O que o PDF exige (resumo operacional)

O vídeo tem quatro blocos, nesta ordem:

1. Apresentação dos integrantes e do projeto pelo PPT.
2. Operação manual do sistema, sem cortes no meio do fluxo.
3. Execução de **todos** os cenários automatizados listados no PPT, com navegador visível e resultado final.
4. Explicação do código: fluxo de venda, gráfico de análise e chat de recomendação.

O que será avaliado:

- se cada passo do roteiro funciona como descrito;
- se as regras de negócio são respeitadas pelo sistema, e não só pela tela;
- se o checklist do PPT é honesto (não marcar como pronto o que não funciona);
- se vocês explicam o código com as próprias palavras.

Artefatos obrigatórios: vídeo, PPT, DVP atualizado, especificação de caso de uso no template UC_FATEC, casos de teste com requisitos cobertos, estimativa, código-fonte, script de criação do banco, script de carga e instruções de ambiente/deploy testadas por alguém de fora.

---

## 2. Diagnóstico do projeto hoje

| Área | Situação atual | Gap para o PDF | Prioridade |
| --- | --- | --- | --- |
| Fluxo de venda | Implementado e demonstrável | O roteiro atual usa 2 cartões e 3 compras; o PDF pede 5 produtos (4/2/1/1/1), 3 cartões e 1 cupom de troca na primeira compra | P0 |
| Troca | Fluxo completo de status, autorização, envio, recebimento e estoque | A troca é por **linha inteira** do pedido; o PDF pede trocar **1 unidade de 4** do produto A. Não há campo de quantidade da troca | P0 |
| Cupom na troca | A tela do pedido já exibe `generatedCoupon` | O recebimento do item **não gera** o cupom de troca no backend. O caso de uso A8 já prevê essa emissão | P0 |
| Cupom para cliente novo | O seed só cria cupons para o cliente demo | O cliente criado no vídeo não tem cupom antes da compra. Falta uma forma de o administrador emitir um cupom de troca para ele | P0 |
| Status do pedido | `EM_ABERTO → PAGAMENTO_REALIZADO → EM_TRANSITO → ENTREGUE` | O PDF e o RF0039 falam “EM TRANSPORTE”; a tela mostra “EM TRÂNSITO”. Ajustar o rótulo exibido | P0 (rápido) |
| Regra dos R$ 10,00 | Sem cupom: cada cartão mínimo R$ 10,00. Com cupom: residual abaixo de R$ 10,00 é permitido (RN0035) | O PDF manda tentar um cartão abaixo de R$ 10,00 e ver recusa. Isso só acontece **sem cupom**. É preciso encenar a recusa antes de aplicar o cupom e explicar a RN0035 | P0 (roteiro) |
| Gráfico | Gráfico de linhas em SVG nativo, filtro por mês/ano | O PDF pede o período 10/11/2025 a 15/03/2026. A tela filtra por mês (11/2025 a 03/2026). Os dados do seed cobrem o período | Decisão |
| Chat | Guardrail de escopo + prompt com catálogo + validação da resposta | É preciso testar os pedidos fora de contexto do PDF, inclusive o truque “quando a loja vende discos de vinil”, que menciona “loja” e pode escapar do guardrail | P0 (teste) |
| Testes automatizados | Branch `v1.5`: 2 cenários E2E (venda e cadastro) + 10 testes unitários de escopo do chat | O PPT atual afirma 57 testes unitários e 18 cenários E2E. A suíte antiga (17 E2E + 31 unitários) está arquivada em `historico-testes/` e na branch `es3`. Ou restauramos, ou o PPT precisa ser corrigido | P0 |
| PPT | 23 slides, organizados por etapa, visual pronto | Faltam os blocos obrigatórios: descrição do e-commerce, tecnologias planejadas x usadas, checklist RF/RNF/RN, cenários de teste em bullets, demais entregas. Os números de teste estão desatualizados | P0 |
| DVP | Não existe no repositório. O `DVP.docx` em Downloads é um template de outro projeto (ImoX) | Escrever o DVP do GameStore com o que foi construído | P1 |
| Caso de uso | `Especificacao Caso de Uso...GameStore.docx` existe (CDU01 – Gestão de Vendas) | Atualizar troca parcial, cupom no recebimento e nomes de status. Se der tempo, acrescentar CDU02 (gráfico) e CDU03 (chat) | P1 |
| Casos de teste | Existe o plano da Fase 3 em `docs/es3` | Consolidar um documento final com CT, requisito coberto, passos, resultado esperado e arquivo automatizado | P1 |
| Estimativa | `GameStore_Estimativa.xlsx` existe | Atualizar com horas reais/status e anexar | P1 |
| Banco | Migrations + `seed.ts` funcionam | Gerar também scripts SQL de criação e carga para o pacote | P1 |
| README | Bom passo a passo local | A chave Gemini está versionada no `.env.example` (viola o PDF), falta seção de deploy e falta o teste por alguém de fora | P0 |
| Repositório | `v1.5` está 4 commits à frente da `main`; existe tag e branch com o mesmo nome `v1.5` | Consolidar tudo em `main` (ou branch `entrega-final`) antes de entregar | P1 |

---

## 3. Decisões que precisam ser fechadas

| Dúvida | Recomendação | Impacto |
| --- | --- | --- |
| Recusar cartão abaixo de R$ 10,00 com cupom aplicado? | **Não.** O DRS/RN0035 e o caso de uso dizem que, com cupom, o residual pode ficar abaixo de R$ 10,00. No vídeo, faça a tentativa **sem cupom** para mostrar a recusa (RN0034), depois aplique o cupom e conclua. Narre a diferença. Se a professora exigir recusa mesmo com cupom, aí sim muda a regra — mas isso contraria o DRS | Roteiro |
| Período do gráfico em dias ou meses? | Usar os seletores de mês **11/2025 a 03/2026** e explicar que o agrupamento é mensal (RF0055). Isso cobre 10/11/2025 a 15/03/2026. Só implementar filtro por dia se a professora exigir explicitamente | Baixo |
| Como o cliente novo terá cupom de troca? | Implementar uma ação pequena no dossiê do cliente: **“Emitir cupom de troca”** (valor em R$). No vídeo, o admin cadastra o cliente e emite o cupom antes da compra, explicando a origem. Plano B: script `demo:cupom` rodado no terminal | 1–2 h |
| Trocar 1 unidade de 4 | Implementar `exchangeQuantity` no item do pedido: o cliente escolhe 1..quantidade; o cupom e a devolução ao estoque usam essa quantidade. Sem isso, a troca pega a linha inteira e contraria o PDF | 3–4 h |
| Quando gerar o cupom da troca | No recebimento (`ITEM_RECEBIDO`), como diz o PDF e o caso de uso A8. Valor = preço unitário × quantidade trocada. Código determinístico por pedido/item para não duplicar | 1–2 h |
| Nome do status | Exibir **EM TRANSPORTE** na interface, mantendo o valor interno `EM_TRANSITO` para não quebrar banco/testes | 15 min |
| Suíte de testes | Restaurar a suíte arquivada (`historico-testes/` + branch `es3`) e adaptar. Tempo-limite: 3 h. Se não ficar verde, congelar a suíte que funciona e **corrigir o PPT** para os números reais. Nunca deixar o PPT prometendo 57/18 e executar 2 | 3–4 h |
| É dupla ou solo? | O PPT atual está no nome de Mateus Aires. Se for dupla, dividir a fala e a explicação do código; se for solo, dizer isso no início | A confirmar |
| Data real da entrega | Assumido D3 = 04/12. Se for 05/12, o dia extra é colchão para regravar o vídeo | A confirmar |

---

## 4. Backlog priorizado

### P0 — sem isso a entrega fica incompleta

1. **Fechar o fluxo manual do PDF no sistema**
   - troca parcial (`exchangeQuantity`);
   - cupom de troca gerado no recebimento;
   - emissão de cupom de troca pelo admin para o cliente novo;
   - rótulo “EM TRANSPORTE”;
   - teste manual do fluxo inteiro, do cadastro à segunda compra com o cupom da troca.

2. **Resolver a suíte de testes**
   - restaurar os testes arquivados;
   - adaptar seletores/valores;
   - rodar tudo com navegador visível;
   - congelar a lista final de cenários que entrará no PPT e no vídeo.

3. **Reestruturar o PPT**
   - descrição do e-commerce (o que vende, usuários, funcionalidades);
   - tabela tecnologias planejadas x usadas, com motivo da mudança;
   - checklist RF/RNF/RN com ID exato, situação e observação;
   - bullets de todos os cenários automatizados com objetivo e requisito;
   - resumo das demais entregas (DVP, UC, casos de teste, estimativa);
   - corrigir números antigos (57 unitários / 18 E2E) para os números reais;
   - slides de apoio para a explicação do código (venda, gráfico, chat).

4. **Corrigir o README e a chave de API**
   - remover a chave Gemini real do `.env.example` e substituir por placeholder;
   - revogar/rotacionar a chave exposta (ela está no histórico do Git e o repositório é público);
   - explicar que a chave real vai apenas no `api/.env`, que é ignorado;
   - incluir versões, comandos, banco, variáveis e deploy;
   - testar o passo a passo em uma cópia limpa (ou pedir a alguém de fora).

5. **Gravar o vídeo e montar o pacote**
   - operação manual sem corte;
   - todos os testes listados no PPT;
   - explicação do código;
   - pacote com vídeo, PPT, DVP, UC, casos de teste, estimativa, código e scripts.

### P1 — obrigatório no pacote, mas pode ser conciso

1. DVP do GameStore (10–15 páginas bem feitas bastam; use `docs/es3` como base).
2. Atualização do caso de uso CDU01 (troca parcial, cupom no recebimento, status).
3. Documento consolidado de casos de teste com rastreabilidade para os requisitos.
4. Atualização da planilha de estimativa.
5. Scripts SQL de criação e carga (além das migrations e do seed).
6. Seção de deploy no README (local, Docker e/ou Render/Vercel, com limitação do SQLite).

### P2 — só se sobrar tempo

1. Filtro de data exata no gráfico.
2. Demonstrar também uma troca negada.
3. CDU02 (gráfico) e CDU03 (chat) completos.
4. Polimento visual do PPT e legendas no vídeo.

### O que não fazer agora

- Não refatorar arquitetura, não trocar biblioteca de gráfico, não redesenhar telas.
- Não criar funcionalidades fora do DRS além do mínimo para a demonstração (emissão de cupom pelo admin).
- Não tentar deploy em produção se isso consumir o dia 2; documentar o deploy é suficiente.
- Não regravar o fluxo manual várias vezes por perfeccionismo; uma tomada boa e contínua vale mais.

---

## 5. Cronograma de 3 dias

### D1 — 02/12 — “Sistema e suíte prontos para gravar”

| Horário | Atividade | Saída |
| --- | --- | --- |
| 08:00–09:00 | Obter o DRS completo; congelar escopo; criar branch `entrega-final` a partir de `v1.5`; fazer backup do banco/estado atual | Lista de requisitos e branch criada |
| 09:00–12:30 | Implementar troca parcial, cupom no recebimento, emissão de cupom pelo admin e rótulo “EM TRANSPORTE”; rodar migration; testar pela interface | Fluxo de troca do PDF funcionando |
| 13:30–16:30 | Restaurar a suíte arquivada; adaptar imports/seletores; rodar unitários e E2E; corrigir o que quebrar; congelar a lista final | Suíte verde e lista de cenários |
| 16:30–18:30 | Ensaio completo do roteiro manual (cadastro → compra → status → troca → cupom → nova compra → gráfico → chat); ajustar seed/dados; anotar valores | Um ensaio contínuo aprovado |
| 19:00–21:00 | Criar script de preparação da demo (se necessário); capturar prints para o PPT; escrever os valores exatos no roteiro de gravação | Prints + roteiro atualizado |

**Definição de pronto do D1:** o fluxo inteiro do PDF roda de ponta a ponta, em uma sequência, sem intervenção manual no banco; a suíte que será mostrada no vídeo está verde; o PPT já sabe quais números vai usar.

### D2 — 03/12 — “Artefatos e PPT”

| Horário | Atividade | Saída |
| --- | --- | --- |
| 08:00–11:30 | Escrever o DVP do GameStore (visão, escopo, arquitetura, dados, implementação, qualidade) | DVP v1 em DOCX/PDF |
| 11:30–13:00 | Atualizar o caso de uso CDU01 (troca parcial, cupom, status); se der, CDU02/CDU03 curtos | UC atualizado |
| 14:00–16:00 | Consolidar casos de teste com rastreabilidade; atualizar a planilha de estimativa | Documento de CT + XLSX |
| 16:00–17:30 | Gerar scripts SQL de criação/carga; completar README (chave, versões, deploy); testar clone limpo | README e scripts prontos |
| 17:30–21:00 | Reestruturar o PPT: blocos obrigatórios, números corretos, slides de código, notas de fala; exportar PDF/PNG e revisar | PPT final |

**Definição de pronto do D2:** todos os artefatos existem em versão 1; o PPT não tem nenhum bloco obrigatório faltando; o README não expõe chave real.

### D3 — 04/12 — “Gravar, revisar e entregar”

| Horário | Atividade | Saída |
| --- | --- | --- |
| 08:00–09:00 | Ensaio final; `npm run db:reset`; subir API/web; testar áudio, tela e Firefox; preparar contas e dados | Ambiente de gravação pronto |
| 09:00–11:30 | Gravar a operação manual completa (cadastro, compra, status, troca, cupom, nova compra, gráfico, chat) sem cortes | Bloco 2 gravado |
| 11:30–12:30 | Gravar a execução dos testes automatizados com navegador visível e relatório final | Bloco 3 gravado |
| 13:30–15:00 | Gravar o PPT e a explicação do código (venda, gráfico, chat) | Blocos 1 e 4 gravados |
| 15:00–17:30 | Editar apenas as emendas permitidas; exportar; conferir legibilidade do código e áudio; subir no YouTube/Drive | Vídeo final |
| 17:30–19:00 | Checklist final do PDF; montar pacote (vídeo + artefatos + link do repositório); enviar | Entrega feita |
| 19:00–20:00 | Colchão para regravar um trecho ou corrigir um arquivo | Margem |

**Definição de pronto do D3:** vídeo assistido do início ao fim, checklist do PDF marcado, pacote aberto em outra pasta para conferir se não falta arquivo.

---

## 6. Roteiro de gravação (resumo)

O detalhamento passo a passo está em `ROTEIRO_GRAVACAO.md`. A sequência é:

1. **Abertura e PPT** (10–15 min): integrantes, o que é a GameStore, tecnologias planejadas x usadas, checklist, cenários de teste, demais entregas.
2. **Operação manual** (15–25 min, sem corte):
   - admin cadastra cliente novo com 1 cartão e emite um cupom de troca de R$ 50,00;
   - cliente edita o endereço de entrega, adiciona mais 2 cartões (total 3);
   - adiciona 5 jogos (4/2/1/1/1 = 9 itens);
   - tenta pagar um cartão com R$ 5,00 sem cupom e mostra a recusa;
   - aplica o cupom, divide o restante em 3 cartões e finaliza; mostra o número do pedido;
   - admin altera para EM TRANSPORTE e depois ENTREGUE;
   - cliente solicita troca de 1 unidade do produto A; admin autoriza; cliente marca envio; admin confirma recebimento com devolução de 1 ao estoque; sistema gera o cupom;
   - cliente mostra o cupom no perfil e faz nova compra usando o cupom + cartão na diferença;
   - admin consulta o gráfico de 11/2025 a 03/2026;
   - cliente testa o chat com uma recomendação válida e 5 pedidos fora de contexto.
3. **Testes automatizados** (10–20 min): mostrar a pasta `tests/`, a ferramenta Playwright, rodar todos os cenários congelados no D1 com navegador visível, dizer o objetivo de cada um e mostrar o resultado final.
4. **Explicação do código** (10–15 min):
   - venda: `Checkout.tsx` → `routes/checkout.ts` → `services/orders.ts` → `planCoupons` → transação Prisma → tabelas;
   - gráfico: `SalesHistoryPage.tsx` → `routes/adminSales.ts` → consulta Prisma → `SalesLineChart.tsx`;
   - chat: `routes/ai.ts` → `services/chatScope.ts` → `services/aiChat.ts` → `services/gemini.ts`; treinamento em `recommendation.ts`; validação da resposta contra o catálogo.

---

## 7. Checklist final (baseado na seção 10 do PDF)

### Vídeo

- [ ] Integrantes se apresentam; cada um diz o que implementou.
- [ ] PPT apresentado com descrição, tecnologias, checklist e cenários.
- [ ] Cada cenário automatizado tem bullet com objetivo e requisito.
- [ ] Cadastro do cliente, alteração de endereço e inclusão de cartão.
- [ ] Compra com A (4), B (2), C (1), D (1) e E (1).
- [ ] Pagamento com 3 cartões e 1 cupom de troca.
- [ ] Recusa de cartão abaixo de R$ 10,00 (sem cupom, conforme RN0034; explicar RN0035).
- [ ] Número do pedido exibido.
- [ ] Status EM TRANSPORTE e depois ENTREGUE.
- [ ] Troca de 1 unidade do produto A solicitada, aprovada, enviada e recebida.
- [ ] Cupom de troca gerado e usado em nova compra, com diferença no cartão.
- [ ] Gráfico consultado no período de 11/2025 a 03/2026 (cobrindo 10/11/2025 a 15/03/2026).
- [ ] Chat recomenda produtos do catálogo e recusa pedidos fora de contexto.
- [ ] Todos os cenários do PPT executados, com resultado de cada um.
- [ ] Código do fluxo de venda explicado do frontend ao banco.
- [ ] Construção do gráfico explicada (SVG nativo, consulta, exibição).
- [ ] Integração do chat e estratégia de treinamento explicadas no código.

### Artefatos

- [ ] PPT.
- [ ] DVP atualizado.
- [ ] Caso de uso no template UC_FATEC.
- [ ] Casos de teste com requisitos cobertos.
- [ ] Estimativa.
- [ ] Código-fonte completo.
- [ ] Script de criação do banco e script de carga.
- [ ] Instruções de ambiente e deploy, testadas por alguém de fora.
- [ ] Nenhuma chave de API real no código ou no `.env.example`; chave antiga revogada.

---

## 8. Riscos e planos B

| Risco | Probabilidade | Plano B |
| --- | --- | --- |
| Não encontrar o DRS completo | Alta | Pedir à professora ou usar o que está no README/UC; no PPT, marcar a checklist como “parcial” e explicar o que foi possível mapear. Não inventar IDs |
| A suíte restaurada não ficar verde | Média | Congelar os cenários que passam (venda, cliente, gráfico, API) e atualizar o PPT para o número real. O PDF valoriza honestidade |
| Chat escapar do escopo no truque “loja vende discos de vinil” | Média | Testar os 5 pedidos do PDF com a chave real; adicionar padrões de produto fora do catálogo e validar a resposta; se necessário, ajustar o guardrail antes da gravação |
| Chave Gemini exposta/sem cota | Alta | Revogar a chave atual, gerar outra só para a gravação no `api/.env`, testar o chat antes de gravar; ter um plano de gravação do chat em uma tomada separada |
| Tempo curto para DVP/UC | Alta | Fazer documentos concisos (10–15 páginas), reutilizando `docs/es3`, README e schema; não copiar template de outro projeto |
| Vídeo longo demais ou com erro no meio | Média | Gravar a operação manual em uma tomada contínua; gravar PPT, testes e código em blocos separados; editar só as emendas |
| SQLite no deploy | Média | Documentar deploy local/Docker; se for para nuvem, usar disco persistente ou migrar para Postgres; não prometer deploy que não foi testado |
| Esquecer de mesclar a `v1.5` na `main` | Média | Fazer o merge no D3, antes de gerar o pacote; conferir no GitHub qual branch o link abre |

---

## 9. Confirmações necessárias

1. **DRS completo:** o arquivo `Requisitos.pdf` em Downloads é uma checklist de segurança, não o DRS do LES. Preciso da lista completa de RF/RNF/RN para o checklist do PPT. Se você tiver o PDF/DOCX do DRS, envie.
2. **Solo ou dupla:** o PPT está no nome de Mateus Aires; o PDF fala em dupla. Se houver outra pessoa, precisamos dividir a fala e a explicação do código.
3. **Data real da entrega:** 04/12 ou 05/12?
4. **Chave Gemini:** você consegue gerar uma chave nova no Google AI Studio para a gravação? A atual está exposta no repositório e deve ser revogada.
5. **Autorização para as 3 correções:** troca parcial, cupom no recebimento e emissão de cupom pelo admin. São as únicas mudanças de código previstas no P0.

---

## 10. Primeiro passo hoje (30–60 min)

1. Enviar/confirmar o DRS completo.
2. Rodar `npm run db:reset` e o roteiro atual (`npm run test:venda`) para sentir o tempo e os pontos que travam.
3. Confirmar as 5 decisões da seção 9.
4. Criar a branch `entrega-final` e começar pelas 3 correções P0.

Sem essas confirmações, o risco maior é produzir um PPT bonito com um checklist que não corresponde ao DRS ou prometer testes que não existem.
