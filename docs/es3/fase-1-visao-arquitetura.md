# Fase 1 — Concepção e Arquitetura Básica

**Projeto:** GameStore-LES  
**Disciplina:** Engenharia de Software III  
**Branch:** `es3`  
**Data:** 06/11/2026

---

## 1. Objetivo e escopo

Este documento atende à Fase 1 da disciplina, que define o que o sistema fará e como será estruturado em alto nível. A entrega é composta por três itens, mapeados diretamente nas seções seguintes:

| Item exigido | Onde está neste documento |
|---|---|
| 1. Documento de visão | Seção 2 |
| 2. Modelagem básica: casos de uso e classes de domínio | Seção 3 (12 casos de uso, 13 classes no diagrama e 18 entidades no dicionário) |
| 3. Definição arquitetural e justificativa técnica | Seção 4 |

O GameStore-LES é uma loja virtual de jogos eletrônicos originalmente construída para a disciplina de Laboratório de Engenharia de Software e reaproveitada nesta disciplina. O código já existe e está funcional; esta fase não altera o comportamento do sistema. O esforço é registrar a visão, o domínio e as decisões arquiteturais que o código materializa, criando a base para as Fases 2 e 3.

A Fase 2 documentou os padrões Singleton, Facade, Strategy e Factory aplicados ao código. A Fase 3 documentou o plano de testes, as evidências de execução e a refatoração. Este documento fecha a sequência, explicando a concepção que antecede as duas fases anteriores.

---

## 2. Documento de visão

### 2.1 Contexto e problema

Uma loja de jogos físicos trabalha com títulos de plataformas diferentes, preços e estoques que mudam com frequência. Sem um sistema integrado, as atividades ficam dispersas:

- o controle de estoque é feito em planilhas e não distingue unidades já reservadas por clientes de unidades realmente disponíveis;
- o carrinho e o checkout são manuais, o que dificulta aceitar vários cartões, cupons promocionais e cupons de troca na mesma compra;
- o cliente não consegue acompanhar o status do pedido nem solicitar a troca de um item específico sem contato por telefone ou mensagem;
- a equipe não tem uma visão consolidada das vendas por plataforma e por período;
- o histórico de alterações fica sem rastro, dificultando auditoria e atendimento.

Esse cenário gera três riscos principais: venda acima do estoque, erros de cobrança e perda de histórico pós-venda.

### 2.2 Solução proposta

O GameStore-LES centraliza a operação em uma aplicação web com dois perfis de acesso. O cliente encontra o catálogo, reserva itens no carrinho, finaliza a compra com endereço, cartões e cupons, acompanha o pedido e solicita trocas. O administrador cadastra e consulta clientes, conduz o status dos pedidos, gerencia trocas e analisa o histórico de vendas. Um assistente com IA complementa a experiência, sugerindo jogos a partir do histórico e das avaliações do próprio cliente.

| Frente | O que entrega | Etapa de origem |
|---|---|---|
| Catálogo e conta | Vitrine por plataforma, login, perfil, endereços e cartões | Etapas 1 e 2 |
| Compra | Carrinho com reserva, frete por região, cupons, vários cartões e pedido | Etapa 1 |
| Pós-venda | Acompanhamento do pedido, troca item a item e auditoria | Etapa 4 |
| Gestão | Clientes, pedidos, trocas e análise de vendas por período | Etapas 2, 3 e 4 |
| Recomendação | Chat com IA, sugestões treinadas localmente e avaliação das respostas | Etapa 5 |

### 2.3 Usuários e atores

| Ator | Objetivo | Permissões principais |
|---|---|---|
| Cliente | Comprar jogos, acompanhar pedidos e resolver trocas | Catálogo, carrinho, checkout, próprio perfil, próprios pedidos e assistente de IA |
| Administrador | Operar a loja e acompanhar resultados | Cadastrar e consultar clientes, ativar/inativar, avançar pedidos, gerenciar trocas e consultar vendas |
| API Gemini (ator secundário) | Gerar respostas em linguagem natural no chat | Consumida apenas pela API, com chave configurada no servidor |
| Operadora de cartão (fora do escopo) | Validar e capturar pagamentos reais | Não integrada nesta versão |

O administrador **não** altera dados cadastrais, endereços, cartões ou senhas de clientes. A manutenção do cadastro é feita pelo próprio cliente em **Meu perfil**. Essa separação reduz o risco de alteração indevida e preserva o histórico.

### 2.4 Escopo

**Dentro do escopo:**

- autenticação com sessão, bloqueio de cliente inativo e autorização por perfil;
- catálogo com plataformas, preço, estoque disponível e capas;
- carrinho com reserva de estoque por 20 minutos e expiração;
- checkout com endereço de entrega, frete por região, cupons, vários cartões e troco em cupom;
- pedido com status, histórico, auditoria e troca item a item;
- área administrativa de clientes, pedidos, trocas e análise de vendas;
- assistente de IA com recomendador local, conversas e avaliação das respostas;
- seed, contas de demonstração e execução local em outra máquina.

**Fora do escopo desta versão:**

- integração com operadora de cartão, antifraude e captura real de pagamento;
- integração com transportadoras, cálculo de prazo e código de rastreio;
- emissão de nota fiscal e cálculo de impostos;
- CRUD administrativo de catálogo e de cupons promocionais;
- exportação dos dados do gráfico de vendas (RF0058);
- aplicativo móvel nativo, infraestrutura de produção, backup e monitoramento;
- treinamento de um modelo de linguagem próprio.

### 2.5 Requisitos não funcionais e restrições

| Requisito | Decisão adotada | Evidência no projeto |
|---|---|---|
| Segurança de sessão | JWT em cookie `httpOnly`, `SameSite=Lax`, validade de 8 horas e verificação do usuário ativo a cada requisição | `api/src/auth.ts` |
| Proteção de senha | Hash bcrypt, senha forte e confirmação no cadastro | `api/src/routes/profile.ts`, `api/src/validation.ts` |
| Autorização | Middlewares `requireAuth`, `requireClient` e `requireAdmin` | `api/src/app.ts` |
| Dados de cartão | Apenas bandeira, nome impresso, apelido e últimos quatro dígitos são persistidos | `prisma/schema.prisma` |
| Integridade monetária | Valores em centavos (`Int`), sem ponto flutuante | Todos os modelos e serviços |
| Consistência | Transações para pedido, cupons, baixa de estoque e auditoria | `api/src/services/orders.ts` |
| Concorrência de estoque | Atualização condicional `stock >= quantidade`, impedindo venda acima do disponível | `api/src/services/orders.ts` |
| Auditoria | Toda escrita relevante gera `AuditLog` com autor, data, ação e valores | `api/src/audit.ts`, RNF0012 |
| Portabilidade | SQLite + Prisma, migrations, seed e `.env.example` versionado | `api/prisma`, README |
| Desempenho | Índices por status/data, filtros no banco e paginação de 10 pedidos | `schema.prisma`, `adminOrders.ts` |
| Usabilidade | SPA responsiva, mensagens de erro claras e capa substituta quando a imagem falha | `web/src` |
| Testabilidade | Serviços isolados da interface, 57 testes unitários e 18 cenários E2E | `api/test`, `tests` |
| Dependência externa | Gemini é opcional; sem chave, o restante do sistema continua funcionando e o chat responde 503 | `api/src/services/gemini.ts` |

### 2.6 Critérios de sucesso

A Fase 1 é considerada bem-sucedida quando o documento permite responder, sem consultar o código, o que o sistema faz, quem o utiliza, quais são seus limites e por que a arquitetura escolhida sustenta as fases seguintes. No plano funcional, os critérios são:

- as cinco etapas de LES podem ser demonstradas com o seed e as contas de demonstração;
- as regras de compra são validadas no servidor, não apenas na interface;
- o estoque não fica negativo em compras simultâneas;
- as transições de pedido e de troca seguem a ordem definida;
- toda escrita relevante deixa rastro de auditoria;
- a suíte automatizada e os builds concluem sem erro;
- o projeto pode ser clonado, instalado e executado em outra máquina seguindo o README.

---

## 3. Modelagem básica

### 3.1 Diagrama de casos de uso

Os casos UC-01 a UC-09 pertencem ao cliente e estão agrupados por área na Figura 1; os casos UC-10 a UC-12 pertencem ao administrador e aparecem na Figura 2. O ator secundário Gemini participa apenas do caso de conversa com o assistente.

```mermaid
flowchart LR
    Cliente((Cliente))
    Gemini[Gemini API]

    subgraph Conta["Conta e catálogo"]
        direction TB
        UC01([UC-01<br/>Autenticar-se])
        UC02([UC-02<br/>Consultar catálogo])
        UC07([UC-07<br/>Manter perfil])
    end

    subgraph Compra["Compra e pós-venda"]
        direction TB
        UC03([UC-03<br/>Gerenciar carrinho])
        UC04([UC-04<br/>Finalizar compra])
        UC05([UC-05<br/>Acompanhar pedidos])
        UC06([UC-06<br/>Solicitar troca])
    end

    subgraph Assistente["Assistente de IA"]
        direction TB
        UC08([UC-08<br/>Conversar com assistente])
        UC09([UC-09<br/>Avaliar resposta])
    end

    Cliente --> Conta
    Cliente --> Compra
    Cliente --> Assistente
    UC08 -.-> Gemini
```

<p class="caption">Figura 1 — Casos de uso do cliente.</p>

```mermaid
flowchart LR
    Admin((Administrador))

    subgraph Gestao["Administração"]
        direction TB
        UC10([UC-10<br/>Gerenciar clientes])
        UC11([UC-11<br/>Gerenciar pedidos e trocas])
        UC12([UC-12<br/>Consultar histórico de vendas])
    end

    Admin --> Gestao
```

<p class="caption">Figura 2 — Casos de uso do administrador.</p>

O caso UC-04 inclui, internamente, a validação de estoque, o cálculo de frete e a aplicação de cupons. Esses passos não aparecem como casos separados porque não têm valor isolado para o ator: são etapas obrigatórias da finalização da compra.

### 3.2 Catálogo de casos de uso

| ID | Caso de uso | Ator principal | Resultado observável | Requisitos |
|---|---|---|---|---|
| UC-01 | Autenticar-se | Cliente/Administrador | Sessão iniciada ou encerrada; cliente inativo é bloqueado | RF de acesso |
| UC-02 | Consultar catálogo | Cliente | Lista de jogos por plataforma com preço e estoque disponível | RF0031 |
| UC-03 | Gerenciar carrinho | Cliente | Itens adicionados, alterados ou removidos, com reserva de 20 minutos | RF0031, RF0032, RN0031 |
| UC-04 | Finalizar compra | Cliente | Pedido criado em `EM_ABERTO`, estoque baixado e carrinho vazio | RF0033–RF0038, RN0033–RN0036 |
| UC-05 | Acompanhar pedidos | Cliente | Lista e detalhe dos próprios pedidos com status atual | RF0039, RF0040 |
| UC-06 | Solicitar troca | Cliente | Item de pedido entregue marcado como `TROCA_SOLICITADA` | RF0041 |
| UC-07 | Manter perfil | Cliente | Dados, endereços, cartões e senha atualizados | RF0022, RF0026–RF0028 |
| UC-08 | Conversar com assistente | Cliente | Resposta em linguagem natural com sugestões de jogos | RNF0044 |
| UC-09 | Avaliar resposta | Cliente | Feedback `UTIL` ou `NAO_UTIL` registrado e modelo atualizado | RNF0044 |
| UC-10 | Gerenciar clientes | Administrador | Cliente cadastrado, consultado, inativado ou reativado | RF0021–RF0025 |
| UC-11 | Gerenciar pedidos e trocas | Administrador | Status do pedido avançado; troca autorizada, negada ou processada | RF0039–RF0044 |
| UC-12 | Consultar histórico de vendas | Administrador | Totais mensais por plataforma no período selecionado | RF0055–RF0057 |

### 3.3 Especificação dos casos principais

#### UC-04 — Finalizar compra

**Atores:** Cliente (principal) e API (apoio).  
**Pré-condições:** cliente autenticado e ativo; carrinho com ao menos um item e reserva válida; itens com estoque; ao menos um endereço de entrega e um cartão disponíveis.  
**Gatilho:** o cliente confirma a compra na tela de checkout.

**Fluxo principal:**

1. O cliente escolhe um endereço de entrega cadastrado ou informa um novo endereço.
2. O cliente seleciona os cartões, informa o valor de cada um e escolhe os cupons disponíveis.
3. A interface solicita uma cotação ao servidor, que calcula subtotal, frete, alocação dos cupons e valor restante por cartão.
4. O servidor valida a reserva do carrinho; se expirou, responde com conflito e libera os itens.
5. O servidor revalida o estoque e recalcula os valores com os dados atuais do banco.
6. Os cupons são aplicados do maior para o menor, com no máximo um cupom promocional por compra.
7. O servidor valida os cartões: a soma deve fechar o total; sem cupons, cada cartão precisa de no mínimo R$ 10,00.
8. Na confirmação, uma transação cria o pedido, os itens, os pagamentos e os usos de cupom; baixa o estoque de forma condicional; gera cupom de troca se houver excedente; registra auditoria; e esvazia o carrinho.
9. A API responde com o pedido criado em `EM_ABERTO`.
10. O cliente é direcionado para **Meus pedidos**, onde acompanha o novo pedido.

**Fluxos alternativos:**

- **Reserva expirada:** a API responde com conflito, o carrinho é liberado e a interface pede que o cliente recomece.
- **Estoque insuficiente:** a compra é recusada e o item é ajustado ou removido.
- **Cupom desnecessário:** cupons que excedem o total sem utilidade são recusados com mensagem específica.
- **Cartões inconsistentes:** valores que não fecham o total ou ficam abaixo do mínimo são recusados.
- **UF inválida:** o endereço novo é recusado antes de qualquer escrita.
- **Concorrência:** se outro cliente comprar o último item antes, a baixa condicional falha e a transação é desfeita.

**Pós-condições:** pedido persistido, estoque físico reduzido, reserva encerrada, cupons consumidos, eventual cupom de troca disponível no perfil e auditoria registrada.  
**Regras:** RF0033–RF0038, RN0031, RN0033–RN0036 e RNF0012.

#### UC-06 — Solicitar troca

**Atores:** Cliente.  
**Pré-condições:** pedido do próprio cliente com status `ENTREGUE`; item sem troca em andamento.  
**Gatilho:** o cliente seleciona um item em **Meus pedidos** e confirma a solicitação.

**Fluxo principal:**

1. O cliente abre o detalhe de um pedido entregue.
2. Seleciona o item, informa o motivo e confirma.
3. O servidor verifica a propriedade do pedido, o status `ENTREGUE` e o estado `NENHUMA` do item.
4. O item passa para `TROCA_SOLICITADA`, com data de solicitação e motivo.
5. A alteração é registrada em auditoria.
6. A interface atualiza o status do item no detalhe do pedido.

**Fluxos alternativos:** pedido ainda não entregue, item já em troca ou pedido de outro cliente são recusados sem alteração.  
**Pós-condições:** o pedido permanece `ENTREGUE`; apenas o item entra no fluxo de troca.

#### UC-11 — Gerenciar pedidos e trocas

**Atores:** Administrador.  
**Pré-condições:** sessão de administrador ativa.  
**Gatilho:** o administrador acessa **Administração → Pedidos**.

**Fluxo principal:**

1. O administrador lista e filtra pedidos por número, cliente, status ou status de troca.
2. Abre o detalhe de um pedido, com cliente, itens, endereço, pagamento e histórico.
3. Para o pedido, avança o status na ordem `EM_ABERTO → PAGAMENTO_REALIZADO → EM_TRANSITO → ENTREGUE`.
4. Para uma troca, autoriza, nega, confirma o recebimento ou conclui o processamento.
5. Ao confirmar o recebimento, pode marcar a devolução dos itens ao estoque.
6. Cada ação é validada no servidor, executada em transação e registrada em auditoria.

**Fluxos alternativos:** saltar etapas, repetir uma transição ou aplicar uma ação já concluída responde com conflito; duas alterações concorrentes não sobrescrevem a primeira.  
**Pós-condições:** status atualizado, histórico preservado e, quando marcado, estoque incrementado uma única vez.

### 3.4 Diagrama de classes de domínio

O diagrama representa o núcleo comercial com as entidades e seus relacionamentos. Os atributos de cada entidade estão no dicionário da seção 3.5, o que mantém o diagrama legível. Os modelos complementares (`StockEntry`, `AuditLog`, `AiConversation`, `AiMessage` e `RecommendationModel`) também aparecem no dicionário.

A tabela a seguir resume a leitura das relações principais, com a razão de negócio de cada uma.

| Relação | Leitura | Justificativa de domínio |
|---|---|---|
| `User` → `Address`, `Card` | 1 : N | O cliente mantém vários endereços de entrega e cartões; o pedido copia esses dados no momento da compra. |
| `User` → `Cart` → `CartItem` | 1 : 0..1 e 1 : N | Cada cliente tem no máximo um carrinho ativo, com itens que guardam a quantidade escolhida. |
| `Platform` → `Product`, `Product` → `CartItem` | 1 : N | O catálogo agrupa jogos por plataforma; o mesmo produto pode estar em carrinhos de clientes distintos. |
| `User` → `Order` → `OrderItem` | 1 : N | O pedido pertence a um cliente e registra os itens comprados com título e preço congelados. |
| `Order` → `CardPayment` | 1 : N | O pedido pode ter mais de uma tentativa ou cobrança de cartão, cada uma com seu valor. |
| `Coupon` → `CouponUsage` ← `Order` | 1 : N | O uso do cupom é registrado por pedido, permitindo validar limites por cliente e por campanha. |

```mermaid
classDiagram
    direction LR

    class User
    class Address
    class Card
    class Brand
    class Cart
    class CartItem
    class Product
    class Platform
    class Order
    class OrderItem
    class CardPayment
    class Coupon
    class CouponUsage

    User "1" --> "0..*" Address
    User "1" --> "0..*" Card
    Brand "1" --> "0..*" Card
    User "1" --> "0..1" Cart
    Cart "1" *-- "0..*" CartItem
    Product "1" --> "0..*" CartItem
    Platform "1" --> "0..*" Product
    User "1" --> "0..*" Order
    Order "1" *-- "1..*" OrderItem
    Product "1" --> "0..*" OrderItem
    Order "1" *-- "0..*" CardPayment
    Coupon "1" --> "0..*" CouponUsage
    Order "1" --> "0..*" CouponUsage
    User "1" --> "0..*" Coupon
    Order "1" --> "0..1" Coupon
```

<p class="caption">Figura 3 — Classes de domínio do núcleo comercial.</p>

### 3.5 Dicionário de entidades

| Entidade | Papel no domínio | Atributos e relações relevantes |
|---|---|---|
| `User` | Cliente ou administrador | Código único, nome, e-mail, perfil, situação, ranking; possui endereços, cartões, carrinho, pedidos e cupons |
| `Address` | Endereço residencial, de cobrança ou de entrega | Tipo, logradouro, número, bairro, CEP, cidade, estado e país; pertence a um usuário |
| `Card` | Cartão salvo para compras | Apelido, bandeira, últimos quatro dígitos, nome impresso e preferência; nunca armazena número completo ou CVV |
| `Brand` | Bandeira do cartão | Nome único; classifica cartões |
| `Cart` | Carrinho ativo do cliente | Um por usuário, com prazo de reserva; contém itens |
| `CartItem` | Item do carrinho | Produto e quantidade; unicidade por carrinho e produto |
| `Product` | Jogo vendido | Código, título, gênero, preço em centavos, estoque, capa e situação; pertence a uma plataforma |
| `Platform` | Plataforma do jogo | Nome e identificador amigável; agrupa produtos |
| `Order` | Pedido finalizado | Número único, status, subtotal, frete, total, cupons aplicados e endereço copiado no momento da compra |
| `OrderItem` | Item do pedido | Título, plataforma, preço unitário e quantidade copiados; guarda o estado da troca |
| `CardPayment` | Parcela paga com um cartão | Bandeira, últimos quatro dígitos, nome impresso e valor |
| `Coupon` | Cupom promocional ou de troca | Código único, tipo, valor, situação, validade e proprietário; pode ter sido gerado por um pedido |
| `CouponUsage` | Uso de um cupom em um pedido | Liga cupom e pedido, registrando o valor abatido |
| `StockEntry` | Entrada de estoque | Produto, quantidade, custo, fornecedor e data; complementa o histórico de reposição |
| `AuditLog` | Trilha de auditoria | Autor, ação, entidade, identificador e valores anterior/novo |
| `AiConversation` | Conversa com o assistente | Pertence a um cliente e agrupa mensagens |
| `AiMessage` | Mensagem da conversa | Papel, conteúdo, recomendações, versão do modelo e feedback |
| `RecommendationModel` | Modelo de recomendação local | Versão, pesos, data de treinamento, amostras e métricas |

### 3.6 Invariantes e regras estruturantes

- **Dinheiro em centavos:** todos os valores monetários são inteiros; a formatação para real acontece apenas na borda de apresentação.
- **Pedido como registro histórico:** o pedido copia endereço, título, plataforma e preço unitário. Alterações posteriores no cadastro do cliente ou no catálogo não reescrevem o passado.
- **Reserva temporária:** o carrinho reserva estoque por 20 minutos; o prazo não reinicia a cada alteração e a expiração libera os itens.
- **Um cupom promocional:** no máximo um cupom desse tipo por compra; cupons de troca podem ser combinados dentro do limite do valor.
- **Cupom de troca:** o excedente de cupons sobre o total vira um cupom `TROCA-PED-...` vinculado ao pedido.
- **Transições controladas:** pedido e troca só avançam pelas transições permitidas; o servidor é a autoridade, não a interface.
- **Auditoria:** criação e alteração relevante registram autor, data, ação e valores anterior/novo.
- **Minimização de dados:** o sistema não persiste número completo de cartão nem código de segurança.

---

## 4. Definição arquitetural

### 4.1 Estilo adotado

O sistema adota **arquitetura cliente-servidor em três camadas lógicas**, organizada como um monorepo com dois workspaces npm. A interface é uma SPA React; a API é um serviço HTTP Express; a persistência é feita por Prisma sobre SQLite. A separação é lógica, não física: em desenvolvimento, os dois processos sobem na mesma máquina e se comunicam por HTTP.

```mermaid
flowchart LR
    subgraph AP["Apresentação — web/"]
        direction TB
        UI["React 19 + Vite 7<br/>React Router 7"]
        CTX["AuthContext e CartContext"]
        HTTP["Cliente HTTP (fetch)"]
        UI --> CTX --> HTTP
    end

    subgraph SR["Aplicação e domínio — api/"]
        direction TB
        RT["Rotas Express 5<br/>Zod + JWT"]
        SV["Serviços de domínio<br/>pedidos, carrinho, cupons,<br/>frete, status e IA"]
        ORM["Prisma Client<br/>(Singleton)"]
        RT --> SV --> ORM
    end

    HTTP -->|"HTTP/JSON"| RT
    ORM --> DB[("SQLite<br/>dev.db")]
    SV -.->|"HTTPS"| GM["Gemini API<br/>(Adapter)"]
```

<p class="caption">Figura 4 — Arquitetura em camadas do GameStore-LES.</p>

### 4.2 Responsabilidades das camadas

| Camada | Pastas | Responsabilidade | Não faz |
|---|---|---|---|
| Apresentação | `web/src` | Renderizar telas, manter estado de sessão e carrinho, validar formulários e chamar a API | Não decide regras de negócio nem acessa o banco |
| Aplicação/HTTP | `api/src/routes`, `api/src/app.ts` | Autenticar, autorizar, validar payload com Zod, traduzir HTTP para serviços e formatar erros | Não concentra cálculo de frete, cupom ou pedido |
| Domínio | `api/src/services` | Executar regras de carrinho, checkout, cupons, frete, status, clientes, vendas e recomendação | Não conhece detalhes de React nem de roteamento HTTP |
| Persistência | `api/src/prisma.ts`, `api/prisma` | Mapear o domínio para tabelas, migrations, seed e transações | Não implementa regra de negócio |
| Integração externa | `api/src/services/gemini.ts` | Adaptar a API Gemini ao contrato interno do chat | Não é necessário para o restante do sistema |

### 4.3 Fluxo de uma compra

O diagrama de sequência mostra o caminho de uma confirmação de compra pelas camadas, incluindo a validação no servidor e a transação de persistência.

```mermaid
sequenceDiagram
    actor C as Cliente
    participant W as Web React
    participant R as API Express
    participant S as createOrder
    participant P as Prisma + SQLite

    C->>W: confirma a compra
    W->>R: POST /api/checkout/orders
    R->>R: valida sessão e payload (Zod)
    R->>S: createOrder(userId, dados)
    S->>P: valida carrinho, estoque e cupons
    P-->>S: dados atuais
    S->>P: transação: pedido, itens, pagamentos, baixa e auditoria
    P-->>S: pedido persistido
    S-->>R: pedido serializado
    R-->>W: 201 Created
    W-->>C: confirmação e pedido em Meus pedidos
```

<p class="caption">Figura 5 — Fluxo de finalização de compra entre as camadas.</p>

### 4.4 Justificativa técnica

**Cliente-servidor com SPA e API REST.** A separação permite que a interface evoluída (catálogo, carrinho, checkout e painel administrativo) consuma a mesma API que os testes de integração usam. O contrato HTTP/JSON é simples, testável e independente do framework de interface. Uma aplicação renderizada no servidor (SSR) traria complexidade de sessão e de build sem benefício para o escopo, que é uma loja com interação intensa no navegador.

**Três camadas em vez de MVC clássico.** Em MVC, o controller tende a acumular validação, orquestração e regra de negócio. Aqui, as rotas cuidam apenas de HTTP e validação de entrada; os serviços concentram o domínio; o Prisma isola a persistência. Isso permitiu testar 57 regras sem abrir servidor nem banco e aplicar o padrão Facade em `createOrder` sem alterar a rota.

**Serviços como núcleo do domínio.** Frete, cupons, status, carrinho e pedidos são funções e classes com dependências explícitas. O cálculo de frete, por exemplo, usa Strategy e Factory; a criação de pedido usa Facade; o acesso ao banco usa Singleton. A arquitetura, portanto, não é apenas organizacional: ela viabiliza os padrões documentados na Fase 2.

**Persistência com Prisma e SQLite.** O Prisma oferece migrations, tipagem e transações, reduzindo SQL manual e risco de divergência entre código e banco. O SQLite elimina a necessidade de um servidor de banco na demonstração acadêmica e torna o projeto portátil. Como o acesso está isolado no Prisma, a migração para PostgreSQL exige trocar o provider e recriar as migrations, sem reescrever as regras de negócio.

**Sessão em cookie `httpOnly`.** O token não fica exposto ao JavaScript da página, reduzindo o impacto de XSS. A verificação do usuário ativo a cada requisição garante que a inativação pelo administrador bloqueie inclusive sessões já abertas.

**Monorepo com workspaces.** Um único `npm install` e um único clone colocam API, web, testes e documentação no mesmo lugar. O custo é que os dois projetos compartilham o mesmo repositório e o mesmo pipeline; para o tamanho da entrega, o benefício de simplicidade supera esse custo.

### 4.5 Alternativas consideradas

| Alternativa | Motivo para não adotar |
|---|---|
| Microsserviços | O domínio é pequeno e transacional; a compra envolve várias tabelas na mesma transação. Distribuir aumentaria complexidade operacional sem ganho |
| Aplicação monolítica com templates no servidor | Perderia a separação entre interface e API e dificultaria os testes de integração e a evolução do front-end |
| SQL manual sem ORM | Aumentaria o risco de erro, exigiria mapeamento manual e dificultaria migrations e testes |
| Token em `localStorage` | Ficaria acessível a scripts da página; o cookie `httpOnly` reduz a superfície de ataque |
| Banco NoSQL | O domínio é fortemente relacional (pedido, itens, cupons, pagamentos) e exige consistência transacional |
| Integração real com operadora | Fora do escopo acadêmico e exigiria credenciais, conformidade e ambiente de homologação |

### 4.6 Consequências e limites

- **SQLite:** bom para demonstração e testes, mas tem escrita serializada e não é indicado para alta concorrência em produção.
- **API externa de IA:** o chat depende de rede e de chave; sem ela, o recurso fica indisponível, ainda que o restante do sistema continue operando.
- **Pagamento simulado:** o checkout valida os cartões e os valores, mas não captura pagamento real.
- **Administração parcial:** catálogo e cupons promocionais são populados pelo seed; não há CRUD administrativo completo.
- **Monólito:** API e web são implantados juntos; a separação em serviços poderia ser feita no futuro, se o volume justificar.

### 4.7 Relação com as fases seguintes

A arquitetura foi o que permitiu entregar a Fase 2 e a Fase 3 sem reescrever o sistema:

- os serviços isolados receberam Strategy, Factory e Facade sem alterar as rotas;
- o Singleton do Prisma já era o ponto único de acesso ao banco;
- as regras puras puderam ser cobertas por 57 testes unitários;
- os fluxos completos puderam ser cobertos por 18 cenários Playwright, com API e interface reais;
- a refatoração da Fase 3 ficou restrita a normalização de UF, remoção de código morto e sincronização de testes.

---

## 5. Rastreabilidade entre requisitos, casos de uso e código

| Requisito ou etapa | Caso de uso | Módulos principais | Verificação |
|---|---|---|---|
| RF0031–RF0032 — carrinho | UC-03 | `routes/cart.ts`, `services/cart.ts` | CT-02 |
| RF0033–RF0038 — compra | UC-04 | `routes/checkout.ts`, `services/orders.ts` | CT-03 |
| RN0031 — reserva de estoque | UC-03, UC-04 | `services/cart.ts`, `services/orders.ts` | CT-02 |
| RN0033–RN0036 — cupons | UC-04 | `services/coupons.ts` | CT-04 |
| RF0034 — frete | UC-04 | `services/shipping` | CT-07 |
| RF0039–RF0040 — status do pedido | UC-05, UC-11 | `services/orderStatus.ts`, `routes/adminOrders.ts` | CT-05 |
| RF0041–RF0044 — trocas | UC-06, UC-11 | `routes/orders.ts`, `routes/adminOrders.ts` | CT-05 |
| RF0021–RF0028 — clientes e perfil | UC-07, UC-10 | `routes/profile.ts`, `routes/adminClients.ts` | CT-01 e regressão de perfil |
| RF0055–RF0057 — análise de vendas | UC-12 | `routes/adminSales.ts` | CT-06 |
| RNF0044 — assistente de IA | UC-08, UC-09 | `routes/ai.ts`, `services/aiChat.ts`, `services/recommendation.ts` | Validação manual e serviço simulado |
| RNF0012 — auditoria | Transversal | `audit.ts` e serviços de escrita | Verificado nos fluxos de CT-03 e CT-05 |

---

## 6. Considerações finais

O GameStore-LES tem visão, atores, escopo, casos de uso e domínio bem delimitados. A arquitetura em três camadas não é apenas uma escolha de organização: ela permitiu isolar as regras de negócio, aplicar os padrões GoF documentados na Fase 2, escrever testes unitários sem banco e validar os fluxos completos na Fase 3.

Esta fase não introduziu alterações de código. O documento registra a concepção do sistema que já está implementado e serve como referência para avaliar a coerência entre o que foi concebido, o que foi codificado e o que foi testado. As limitações declaradas — pagamento simulado, ausência de integração com transportadora, CRUD administrativo parcial e dependência externa de IA — são conscientes e estão fora do escopo acadêmico desta entrega.

---

## Referências

- GameStore-LES. **README do projeto** — funcionalidades, instalação, contas de demonstração e regras de negócio. Repositório do projeto.
- GameStore-LES. **Fase 2 — Implementação e Padrões de Projeto**. `docs/es3/fase-2-padroes-de-projeto.pdf`.
- GameStore-LES. **Fase 3 — Plano de Testes, Evidências e Refatoração**. `docs/es3/fase-3-plano-de-testes.pdf`.
- Documento de orientação da disciplina. **Projeto Prático Semestral — Engenharia de Software III**, Fases 1 a 3.
- Código-fonte: `api/prisma/schema.prisma`, `api/src/app.ts`, `api/src/routes`, `api/src/services` e `web/src`.
