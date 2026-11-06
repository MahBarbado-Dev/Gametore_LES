# Fase 2 — Implementação e Padrões de Projeto

**Projeto:** GameStore-LES  
**Disciplina:** Engenharia de Software III  
**Branch:** `es3`  
**Data:** 06/11/2026

---

## 1. Objetivo e escopo

Este documento descreve a implementação da Fase 2 do projeto GameStore-LES sob a ótica dos padrões de projeto aplicados. O sistema é uma loja de jogos eletrônicos com cadastro de clientes, catálogo, carrinho, checkout, acompanhamento de pedidos e painel administrativo.

A entrega já possuía um protótipo funcional. Nesta fase, o esforço foi concentrado em tornar explícitas as decisões arquiteturais e aplicar padrões GoF de forma justificada, sem reescrever o sistema nem alterar o comportamento observável pelo usuário.

São documentados quatro padrões:

| Padrão | Categoria GoF | Onde está aplicado |
|---|---|---|
| Singleton | Criacional | Acesso ao banco de dados (`PrismaClient`) |
| Facade | Estrutural | Criação de pedido (`createOrder`) |
| Strategy | Comportamental | Cálculo de frete por região |
| Factory | Criacional | Seleção da estratégia de frete por UF |

Os padrões não foram inseridos de forma artificial: cada um resolve um problema concreto que já existia no código ou que surgiu durante a refatoração. A seção 7 apresenta a rastreabilidade entre problema, solução e arquivo.

---

## 2. Visão geral da arquitetura

O sistema segue uma arquitetura cliente-servidor em três camadas, organizada como monorepo com dois workspaces npm.

```mermaid
flowchart LR
    U[Usuário] --> W[Web<br/>React + Vite]
    W -->|HTTP/JSON| R[API<br/>Express + rotas]
    R --> S[Serviços<br/>regras de negócio]
    S --> P[Prisma ORM]
    P --> D[(SQLite)]
```

- **Apresentação (`web/`):** aplicação React com React Router, responsável por catálogo, carrinho, checkout e telas administrativas.
- **API (`api/src/routes`):** validação de entrada com Zod, autenticação, autorização e tradução de HTTP para chamadas de serviço.
- **Domínio (`api/src/services`):** regras de negócio — carrinho, cupons, frete, pedidos, status, recomendações.
- **Persistência (`api/src/prisma.ts` + `api/prisma`):** Prisma ORM sobre SQLite, com migrations e seed.

Essa separação é o que permite aplicar os padrões sem acoplá-los à interface: as regras ficam nos serviços e podem ser testadas isoladamente.

---

## 3. Singleton

### 3.1 Problema

Cada acesso ao banco exige um cliente Prisma. Se cada módulo criasse sua própria instância com `new PrismaClient()`, o processo abriria múltiplos pools de conexão, aumentaria o consumo de memória e dificultaria o encerramento controlado da aplicação. Além disso, o custo de inicialização do cliente é relevante e não deve ser pago a cada importação.

### 3.2 Solução

Foi criada uma instância única, exportada por módulo e compartilhada por toda a API:

```ts
// api/src/prisma.ts
import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();
```

O mecanismo de módulos do Node.js avalia o arquivo uma única vez por processo; todos os `import { prisma }` recebem a mesma referência. O padrão Singleton, portanto, é garantido pelo cache de módulos, sem a necessidade de uma classe com `getInstance()`.

### 3.3 Participantes

| Participante | Responsabilidade |
|---|---|
| `prisma` (módulo) | Instância única do cliente Prisma |
| Rotas e serviços | Consomem a instância compartilhada |
| `prisma.$transaction` | Reaproveita a mesma conexão lógica para operações atômicas |

### 3.4 Justificativa e consequências

- **Benefício:** um único pool de conexões, inicialização previsível e ponto central para configuração e encerramento.
- **Benefício:** testes e serviços que recebem um leitor de banco (como `planCoupons`) continuam desacoplados, pois dependem de uma interface mínima, não da classe concreta.
- **Limitação:** em execução com múltiplos processos (cluster), haverá uma instância por processo. Isso é esperado: o Singleton é por processo, não global entre máquinas.
- **Limitação:** o estado do cliente é compartilhado; alterações globais de configuração devem ser feitas antes da primeira consulta.

---

## 4. Facade

### 4.1 Problema

Finalizar uma compra envolve várias operações encadeadas: validar o carrinho, resolver o endereço, verificar estoque, calcular frete, aplicar cupons, validar cartões, criar o pedido, baixar estoque, gerar cupom de troca, registrar auditoria e limpar o carrinho. Expor esse conjunto diretamente à rota faria o controller concentrar regras de negócio e conhecer detalhes de subsistemas que não lhe pertencem.

### 4.2 Solução

A função `createOrder` atua como uma fachada: oferece uma única operação de alto nível (`criar pedido`) e coordena os subsistemas internamente, dentro de uma transação.

```ts
// Fluxo resumido de createOrder (pseudocódigo)

export async function createOrder(userId: string, input: CreateOrderInput) {
  const prepared = await prepareCart(userId);
  if (prepared.expired) throw new ApiError(409, CART_EXPIRED_MESSAGE);

  return prisma.$transaction(async (tx) => {
    // 1. carrega e valida o carrinho
    // 2. resolve ou cadastra o endereço de entrega
    // 3. valida estoque e calcula subtotal
    // 4. calcula frete e aplica cupons
    // 5. valida cartões e forma de pagamento
    // 6. cria o pedido, itens e pagamentos
    // 7. consome cupons e gera cupom de troca
    // 8. registra auditoria, baixa estoque e limpa o carrinho
    return serializeOrder(full);
  });
}
```

A rota permanece curta e focada em HTTP:

```ts
// api/src/routes/checkout.ts (trecho)
checkoutRouter.post('/orders', async (req, res) => {
  const body = orderSchema.parse(req.body);
  const order = await createOrder(req.user!.id, body);
  res.status(201).json({ order });
});
```

### 4.3 Participantes

| Participante | Responsabilidade |
|---|---|
| `POST /api/checkout/orders` | Recebe a requisição, valida o formato e devolve a resposta |
| `createOrder` | Fachada que orquestra o caso de uso |
| `prepareCart` | Valida disponibilidade e expiração do carrinho |
| `planCoupons` | Valida e aloca cupons |
| `shippingCentsFor` | Calcula o frete |
| `validateNewCard` | Valida cartões novos |
| `audit` | Registra eventos de auditoria |
| Prisma `$transaction` | Garante atomicidade de todas as escritas |

### 4.4 Fluxo resumido

```mermaid
sequenceDiagram
    participant C as Cliente (web)
    participant R as Rota /checkout/orders
    participant F as createOrder (Facade)
    participant Cart as prepareCart
    participant Cup as planCoupons
    participant Ship as shippingCentsFor
    participant DB as Prisma/SQLite

    C->>R: POST /api/checkout/orders
    R->>F: createOrder(userId, input)
    F->>Cart: validar carrinho
    F->>DB: resolver endereço e estoque
    F->>Ship: calcular frete
    F->>Cup: validar cupons
    F->>DB: criar pedido + itens + pagamentos
    F->>DB: consumir cupons, baixar estoque, auditar
    F-->>R: pedido serializado
    R-->>C: 201 Created
```

### 4.5 Justificativa e consequências

- **Benefício:** a rota não conhece a ordem das operações nem os detalhes de cupom, estoque ou auditoria.
- **Benefício:** a transação é delimitada em um único lugar, o que reduz o risco de pedidos parcialmente gravados.
- **Benefício:** o caso de uso pode ser reutilizado por outro canal (por exemplo, um endpoint administrativo) sem duplicar regras.
- **Trade-off:** a fachada concentra muita responsabilidade. Para manter a legibilidade, ela delega cada regra a serviços especializados e mantém o fluxo linear e comentado por etapas.

---

## 5. Strategy

### 5.1 Problema

O frete é calculado por região de entrega: uma taxa-base por região mais R$ 2,50 por item. Na versão anterior, os valores estavam em uma tabela dentro de `money.ts` e o cálculo era feito por uma função com `if/else` implícito na busca do mapa. Adicionar uma promoção por região, uma transportadora diferente ou uma regra sazonal exigiria alterar a mesma função central, misturando critérios e dificultando testes específicos.

### 5.2 Solução

O cálculo foi extraído para o padrão Strategy. Cada região implementa a mesma interface, e o cliente depende apenas dela.

```ts
// api/src/services/shipping/ShippingStrategy.ts
export interface ShippingStrategy {
  readonly regionName: string;
  readonly baseCents: number;
  calculate(itemCount: number): number;
}

export const PER_ITEM_CENTS = 250;

export abstract class RegionShippingStrategy implements ShippingStrategy {
  abstract readonly regionName: string;
  abstract readonly baseCents: number;

  calculate(itemCount: number): number {
    if (!Number.isInteger(itemCount) || itemCount < 0) {
      throw new Error(`Quantidade de itens inválida: ${itemCount}`);
    }
    return this.baseCents + PER_ITEM_CENTS * itemCount;
  }
}

export class SoutheastShippingStrategy extends RegionShippingStrategy {
  readonly regionName = 'Sudeste';
  readonly baseCents = 990;
}
```

As demais regiões seguem o mesmo formato:

| Estratégia | Região | Taxa-base |
|---|---|---|
| `SoutheastShippingStrategy` | Sudeste | R$ 9,90 |
| `SouthShippingStrategy` | Sul | R$ 12,90 |
| `CenterWestShippingStrategy` | Centro-Oeste | R$ 15,90 |
| `NortheastShippingStrategy` | Nordeste | R$ 18,90 |
| `NorthShippingStrategy` | Norte | R$ 22,90 |

O ponto de entrada permanece simples para quem consome:

```ts
// api/src/services/shipping/index.ts
export function shippingCentsFor(state: string, itemCount: number): number {
  return ShippingStrategyFactory.forState(state).calculate(itemCount);
}
```

### 5.3 Participantes

| Participante | Responsabilidade |
|---|---|
| `ShippingStrategy` | Contrato comum de cálculo |
| `RegionShippingStrategy` | Comportamento compartilhado (taxa por item e validação) |
| Estratégias concretas | Taxa-base de cada região |
| `shippingCentsFor` | Ponto de uso (contexto) que delega o cálculo |

### 5.4 Diagrama de classes

```mermaid
classDiagram
    class ShippingStrategy {
        <<interface>>
        +string regionName
        +number baseCents
        +calculate(itemCount) number
    }

    class RegionShippingStrategy {
        <<abstract>>
        +calculate(itemCount) number
    }

    class SoutheastShippingStrategy {
        +string regionName
        +number baseCents
    }
    class SouthShippingStrategy
    class CenterWestShippingStrategy
    class NortheastShippingStrategy
    class NorthShippingStrategy

    ShippingStrategy <|.. RegionShippingStrategy
    RegionShippingStrategy <|-- SoutheastShippingStrategy
    RegionShippingStrategy <|-- SouthShippingStrategy
    RegionShippingStrategy <|-- CenterWestShippingStrategy
    RegionShippingStrategy <|-- NortheastShippingStrategy
    RegionShippingStrategy <|-- NorthShippingStrategy
```

### 5.5 Justificativa e consequências

- **Benefício:** cada região é uma unidade isolada e testável; a regra comum fica na classe-base, sem duplicação.
- **Benefício:** novas regras podem ser adicionadas criando outra estratégia, sem alterar as existentes.
- **Benefício:** o restante do sistema não conhece taxas nem regiões; depende do contrato.
- **Trade-off:** há mais arquivos e uma indireção adicional. Para um sistema com apenas uma tarifa fixa, a abstração seria exagerada; aqui ela se justifica porque já existem cinco regiões e a tendência é variar.

---

## 6. Factory

### 6.1 Problema

Com as estratégias separadas, alguém precisa decidir qual delas usar para cada UF. Se essa decisão ficasse espalhada pelo checkout, pelo pedido e pelo seed, o mapa de UFs seria duplicado e qualquer inclusão de estado exigiria mudanças em vários pontos.

### 6.2 Solução

A `ShippingStrategyFactory` centraliza a criação e o mapeamento UF → estratégia:

```ts
// api/src/services/shipping/ShippingStrategyFactory.ts
const STRATEGY_BY_STATE: Record<string, ShippingStrategy> = {};

const REGION_STATES: { strategy: ShippingStrategy; states: string[] }[] = [
  { strategy: new SoutheastShippingStrategy(), states: ['SP', 'RJ', 'MG', 'ES'] },
  { strategy: new SouthShippingStrategy(), states: ['PR', 'SC', 'RS'] },
  { strategy: new CenterWestShippingStrategy(), states: ['DF', 'GO', 'MT', 'MS'] },
  {
    strategy: new NortheastShippingStrategy(),
    states: ['BA', 'SE', 'AL', 'PE', 'PB', 'RN', 'CE', 'PI', 'MA'],
  },
  {
    strategy: new NorthShippingStrategy(),
    states: ['AM', 'PA', 'AC', 'AP', 'RO', 'RR', 'TO'],
  },
];

for (const { strategy, states } of REGION_STATES) {
  for (const state of states) STRATEGY_BY_STATE[state] = strategy;
}

export class ShippingStrategyFactory {
  static isValidState(state: string): boolean {
    return Object.prototype.hasOwnProperty.call(
      STRATEGY_BY_STATE,
      state.trim().toUpperCase(),
    );
  }

  static forState(state: string): ShippingStrategy {
    const normalized = state.trim().toUpperCase();
    const strategy = STRATEGY_BY_STATE[normalized];
    if (!strategy) throw new Error(`UF inválida: ${state}`);
    return strategy;
  }
}
```

As estratégias não possuem estado, então a fábrica reutiliza uma instância de cada região. Isso evita alocações desnecessárias e mantém o comportamento determinístico.

### 6.3 Participantes

| Participante | Responsabilidade |
|---|---|
| `ShippingStrategyFactory` | Resolver UF → estratégia e validar UFs aceitas |
| Mapa `STRATEGY_BY_STATE` | Associação entre as 27 UFs e as 5 regiões |
| `shippingCentsFor` / `isValidState` | Consumidores da fábrica |
| Validação Zod (`ufSchema`) | Usa `isValidState` para rejeitar UFs não atendidas |

### 6.4 Relação com o Strategy

```mermaid
flowchart LR
    UF[UF informada] --> F[ShippingStrategyFactory]
    F -->|retorna| S[ShippingStrategy]
    S --> C[calculate itemCount]
    C --> V[Valor do frete em centavos]
```

O Strategy define **o que** calcular; a Factory decide **qual** estratégia usar. A separação permite testar a estratégia sem a fábrica e a fábrica sem o cálculo.

### 6.5 Justificativa e consequências

- **Benefício:** um único ponto de verdade para o mapeamento das 27 UFs.
- **Benefício:** o consumidor não instancia classes concretas, reduzindo o acoplamento.
- **Benefício:** UF inválida é rejeitada de forma consistente na validação e no cálculo.
- **Trade-off:** incluir uma nova UF exige editar a fábrica. Para um conjunto fechado de 27 UFs, isso é aceitável e até desejável, pois mantém a regra explícita e testável.

---

## 7. Rastreabilidade

| Requisito / problema | Decisão | Arquivo |
|---|---|---|
| Evitar múltiplos clientes de banco | Singleton | `api/src/prisma.ts` |
| Encapsular o caso de uso de compra | Facade | `api/src/services/orders.ts` (`createOrder`) |
| Isolar o cálculo de frete por região | Strategy | `api/src/services/shipping/ShippingStrategy.ts` |
| Centralizar UF → região | Factory | `api/src/services/shipping/ShippingStrategyFactory.ts` |
| Manter API pública do frete | Fachada de módulo | `api/src/services/shipping/index.ts` |
| Formatação monetária separada | Responsabilidade única | `api/src/services/money.ts` |

As rotas `POST /api/checkout/quote` e `POST /api/checkout/orders` usam `shippingCentsFor` e `isValidState`; o seed também reutiliza o cálculo, garantindo que dados de demonstração e produção sigam a mesma regra.

---

## 8. Verificação

### 8.1 Testes unitários

Foi adicionado um conjunto de testes com o test runner nativo do Node.js, sem novas dependências de runtime:

```bash
npm run test:unit
```

Cobertura atual:

- 27 UFs, verificando taxa-base e acréscimo por item;
- normalização de UF com espaços e minúsculas;
- rejeição de UF inexistente;
- reutilização da mesma estratégia para UFs da mesma região;
- distinção entre regiões diferentes.

Resultado: **31 testes aprovados, 0 falhas**.

### 8.2 Build

```bash
npm run build -w api
npm run build -w web
```

Ambos concluíram sem erros de TypeScript ou de bundle.

### 8.3 Preservação de comportamento

A refatoração manteve os valores anteriores para todas as 27 UFs. O cálculo continua sendo `taxa-base + 250 * quantidade de itens`, agora delegado à estratégia correspondente. Nenhuma rota, contrato JSON ou tela foi alterada.

---

## 9. Limitações e decisões conscientes

1. **Singleton por processo.** Em uma futura implantação com múltiplos processos, cada réplica terá sua própria instância do Prisma. Isso é adequado ao modelo atual (SQLite e execução local) e não impede uma migração posterior para um banco cliente-servidor.
2. **Fachada extensa.** `createOrder` é naturalmente longa porque o caso de uso é longo. A legibilidade é mantida pela delegação a serviços e pela ordem explícita das etapas; uma decomposição adicional pode ser avaliada na Fase 3.
3. **Fábrica com mapa estático.** O conjunto de UFs é fechado, então um mapa explícito é preferível a descoberta dinâmica. A inclusão de uma UF é uma mudança pequena e localizada.
4. **Strategy orientada à região.** A variação atual é regional. Se surgirem critérios combinados (região + peso + transportadora), o contrato pode evoluir para receber um contexto de cálculo, preservando o princípio de substituição.

---

## 10. Conclusão

A Fase 2 entrega um sistema funcional com decisões de projeto explícitas. O Singleton garante um único ponto de acesso ao banco; a Facade organiza o caso de uso de compra e protege a rota dos detalhes de domínio; o Strategy isola as regras de frete por região; e a Factory concentra a escolha da estratégia. Os quatro padrões se complementam e cobrem as categorias criacional, estrutural e comportamental.

A refatoração foi incremental e verificável: o comportamento foi preservado, os testes unitários cobrem todas as UFs e os builds de API e web permanecem estáveis.

---

## Referências

- GAMMA, Erich; HELM, Richard; JOHNSON, Ralph; VLISSIDES, John. *Design Patterns: Elements of Reusable Object-Oriented Software*. Addison-Wesley, 1994.
- FOWLER, Martin. *Patterns of Enterprise Application Architecture*. Addison-Wesley, 2002.
- Documentação do Prisma ORM: <https://www.prisma.io/docs>
- Documentação do Node.js Test Runner: <https://nodejs.org/api/test.html>
