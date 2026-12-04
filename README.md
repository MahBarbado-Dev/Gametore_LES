# GameStore — E-commerce de jogos

Projeto da disciplina **Laboratório de Engenharia de Software — 2º semestre de 2026**.

Entregas implementadas:

- **Etapa 1 — Criação de Pedido:** carrinho, checkout, frete, cupons e registro do pedido com status `EM ABERTO`.
- **Etapa 2 — CRUD de Cliente:** administrador cadastra, consulta e ativa/inativa clientes; o próprio cliente edita dados, endereços e cartões em **Meu perfil**.
- **Etapa 3 — Análise de Vendas:** histórico por categoria em gráfico de linhas, com filtro por intervalo de meses, agrupamento mensal, categorias selecionáveis e apenas pedidos `ENTREGUE`.
- **Etapa 4 — Gestão de Pedidos e Trocas:** administrador avança o status do pedido e gerencia trocas item a item, com devolução opcional ao estoque; o cliente solicita a troca em **Meus pedidos**.
- **Etapa 5 — Chatbot com IA (RNF0044):** assistente em **/recommendations** conversa com o cliente via Gemini e recebe sugestões de um recomendador **treinado localmente** com histórico de compras e avaliações; cada resposta pode ser avaliada como útil ou não útil, o que alimenta o treinamento.
- **Reserva de estoque:** ao adicionar um jogo ao carrinho, a quantidade fica reservada por **20 minutos** e deixa de aparecer como disponível para os demais clientes; ao expirar, os itens voltam ao estoque.

O domínio foi adaptado da DRS de livraria para uma loja de jogos: livros → jogos, categorias → plataformas, grupo de precificação → preço já cadastrado no produto.

## Stack

- **API:** Node.js 24, TypeScript, Express 5, Prisma 6 + SQLite
- **Web:** React 19, Vite 7, React Router 7
- **Testes:** Playwright (roteiro de compra completa pela interface, em Firefox/Chromium)
- Valores monetários em **centavos** (`Int`) para evitar erros de arredondamento
- Autenticação com JWT em cookie `httpOnly`
- Senhas com bcrypt; cartão persistido apenas com bandeira, nome impresso e últimos 4 dígitos (número completo e CVV não são gravados)

## Instalação em outra máquina

> Para um passo a passo completo, pensado para quem nunca instalou um projeto (incluindo download das ferramentas, chave do Gemini e publicação na internet), veja **[docs/entrega-final/INSTALACAO_E_DEPLOY.md](docs/entrega-final/INSTALACAO_E_DEPLOY.md)**. O resumo está abaixo.

### Pré-requisitos

- **Git** instalado
- **Node.js 20.19 ou superior** (recomendado Node 24 — o projeto inclui `.nvmrc`; com nvm use `nvm install && nvm use`)
- **npm** (instalado junto com o Node)
- Internet na primeira instalação, para baixar dependências e engines do Prisma
- Portas **4000** (API) e **5173** (web) livres

### Passo a passo

Execute todos os comandos na **raiz do projeto**, onde fica o `package.json` principal.

**1. Clone o repositório e entre na pasta**

```bash
git clone https://github.com/MahBarbado-Dev/Gametore_LES.git
cd Gametore_LES
```

A branch **`main`** contém a entrega completa até a Etapa 5. Se quiser acompanhar o histórico específico da etapa, clone com `git clone --branch etapa-5-chatbot-ia https://github.com/MahBarbado-Dev/Gametore_LES.git`. Para baixar um `.zip`, use:

```text
https://github.com/MahBarbado-Dev/Gametore_LES/archive/refs/heads/main.zip
```

Se você recebeu o projeto em `.zip`, extraia e abra a pasta no terminal.

**2. Crie o arquivo de variáveis de ambiente**

```bash
# Git Bash, Linux ou macOS
cp api/.env.example api/.env
```

```powershell
# Windows PowerShell
Copy-Item api\.env.example api\.env
```

Opcionalmente, edite `api/.env` e troque `JWT_SECRET` por uma chave própria. O `.env` é ignorado pelo Git.

Para o assistente de IA da Etapa 5, preencha `GEMINI_API_KEY` em `api/.env` com uma chave gratuita criada no [Google AI Studio](https://aistudio.google.com/apikey). A chave **não** é versionada: o `api/.env.example` traz apenas o placeholder `sua-chave-aqui`, e o arquivo `.env` fica no `.gitignore`. Sem chave, o restante do site funciona normalmente; apenas o chat responde **503** com uma mensagem explicando a configuração. Opcionalmente, `GEMINI_MODEL` troca o modelo (padrão `gemini-3-flash-preview`, com fallback automático para outros modelos Flash 3.x).

**3. Instale as dependências**

```bash
npm install
```

O comando é executado uma única vez na raiz e instala API e web (npm workspaces).

**4. Crie e popule o banco SQLite**

```bash
npm run db:reset
```

Esse comando aplica as migrations em `api/prisma/migrations`, executa o seed e cria `api/prisma/dev.db`.

**5. Inicie a aplicação**

```bash
npm run dev
```

A API sobe em `http://localhost:4000` e o site em **http://localhost:5173**. Aguarde as duas mensagens de servidor pronto antes de abrir o navegador.

**6. Testes automatizados (opcional)**

```bash
npx playwright install chromium firefox   # navegadores, apenas na primeira vez
npm run test:ui                           # painel para escolher um roteiro (Chromium)
npm run test:ui:demo                      # painel com o mesmo roteiro em Firefox tela cheia
npm run test:venda                        # apresentação da venda, em tela cheia
npm run test:cliente                      # apresentação do cadastro de cliente
npm run test:venda-troca                  # apresentação do fluxo completo de venda e troca
npm run test:troca                        # apresentação do fluxo de troca de itens
npm run test:grafico                      # apresentação do gráfico de vendas
npm run test:assistente                   # apresentação do assistente com IA
```

Atenção: os comandos de teste **recriam o banco**, apagando pedidos e dados criados manualmente.

### Contas de demonstração

| Código   | Perfil                                      | E-mail                 | Senha       | Situação              |
| -------- | ------------------------------------------- | ---------------------- | ----------- | --------------------- |
| CLI-0001 | Cliente demo (4 endereços, 2 cartões)       | `cliente@demo.com`     | `Senha@123` | Ativo                 |
| CLI-0002 | Ana Souza                                   | `ana.souza@demo.com`   | `Senha@123` | Ativo                 |
| CLI-0003 | Bruno Lima                                  | `bruno.lima@demo.com`  | `Senha@123` | Inativo (login bloqueado) |
| CLI-0004 | Carla Mendes                                | `carla.mendes@demo.com` | `Senha@123` | Ativo                 |
| ADM-0001 | Administrador                               | `admin@demo.com`       | `Admin@123` | Ativo                 |

O seed cria 30 jogos (10 por plataforma, sendo 3 sem estoque e 6 novidades que não fazem parte do histórico de compras), cinco usuários, endereços residenciais/de cobrança/de entrega, cartões, oito cupons e 234 pedidos históricos (detalhados na Etapa 3), além de dois pedidos em aberto e três trocas em andamento para demonstração. Também são criadas 16 conversas de exemplo com o assistente (8 da Ana e 8 da Carla, com 12 avaliações úteis e 4 não úteis) para o recomendador já iniciar treinado. O Bruno serve para demonstrar o bloqueio de login de cliente inativo. Para demonstrar a consulta de transações (RF0025), finalize uma compra com qualquer cliente e abra o dossiê dele na área administrativa.

### Problemas comuns

- **Porta ocupada:** encerre o processo que usa 4000/5173 ou ajuste a porta no `api/.env` e o proxy em `web/vite.config.ts`.
- **Versão do Node:** confira com `node -v` (precisa ser 20.19 ou superior).
- **Prisma desatualizado após trocar de branch:** rode `npm run prisma:generate -w api`.
- **PowerShell bloqueia o npm:** use o Prompt de Comando ou rode `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
- **`db:reset` falha com `EBUSY`/`EPERM`:** pare o `npm run dev` antes; no Windows o arquivo do banco fica em uso.

### Publicar a aplicação (deploy)

O site compilado é servido pela própria API, então a aplicação inteira roda em um único endereço — o cookie de login continua válido e não é preciso configurar proxy nem CORS.

```bash
npm run build        # compila a API (api/dist) e o site (web/dist)
npm run start:prod   # aplica migrations, roda o seed se o banco estiver vazio e sobe em http://localhost:4000
```

Para publicar na internet, o caminho gratuito documentado é o **Render** (Web Service apontando para a branch `main`):

- **Build Command:** `npm install --include=dev && npm run prisma:generate -w api && npm run build`
- **Start Command:** `npm run start:prod`
- **Health Check Path:** `/api/health`
- **Variáveis:** `JWT_SECRET` (obrigatória), `GEMINI_API_KEY` (opcional), `NODE_VERSION=24`

No plano gratuito o disco é temporário: um novo deploy ou reinício restaura o banco de demonstração (o seed roda sozinho quando o banco está vazio). Para manter dados entre reinícios, use um disco persistente montado em `/var/data` com `DATABASE_URL=file:/var/data/dev.db`. O passo a passo completo, com os menus do Render e o checklist de aceitação, está em [docs/entrega-final/INSTALACAO_E_DEPLOY.md](docs/entrega-final/INSTALACAO_E_DEPLOY.md#parte-8--publicar-a-aplicação).

## Etapa 1 — Criação de Pedido

| Requisito | Implementação |
| --------- | ------------- |
| RF0031 / RF0032 | Carrinho com adicionar, alterar quantidade, remover e visualizar itens |
| RF0033 | Compra criada a partir do carrinho |
| RF0034 | Frete calculado por região + quantidade de itens |
| RF0035 / RN0023 | Endereço do perfil ou novo endereço, com opção de incorporar ao perfil |
| RF0036 / RF0037 | Cartões do perfil ou novo cartão, com opção de salvar; cupons de troca e promocionais |
| RF0038 | Pedido finalizado com status `EM ABERTO` |
| RN0031 | Estoque reservado ao adicionar ao carrinho, revalidado na finalização e baixado após o pedido |
| RN0033 | No máximo um cupom promocional por compra |
| RN0034 | Vários cartões por compra, mínimo de R$ 10,00 por cartão — com ou sem cupom |
| RN0035 | *(substituída)*: o cupom não reduz o mínimo por cartão; a regra dos R$ 10,00 vale sempre |
| RN0036 | Uso máximo dos cupons; excedente gera cupom de troca; cupom desnecessário é recusado |
| RN0024 / RN0025 | Campos obrigatórios do cartão e bandeira cadastrada no sistema |
| RNF0012 | Toda escrita gera `AuditLog` com data/hora, usuário, ação e dados alterados |

### Critério de frete (RF0034)

O frete é explicado na tela de checkout e calculado assim:

| Região | Estados | Valor base |
| ------ | ------- | ---------- |
| Sudeste | SP, RJ, MG, ES | R$ 9,90 |
| Sul | PR, SC, RS | R$ 12,90 |
| Centro-Oeste | DF, GO, MT, MS | R$ 15,90 |
| Nordeste | AL, BA, CE, MA, PB, PE, PI, RN, SE | R$ 18,90 |
| Norte | AC, AM, AP, PA, RO, RR, TO | R$ 22,90 |

Acrescenta-se **R$ 2,50 por item** (a soma das quantidades). Exemplo: 2 itens para SP → R$ 9,90 + 2 × R$ 2,50 = **R$ 14,90**.

### Cupons e pagamento

- Um cupom promocional por compra (**RN0033**).
- Vários cartões são aceitos; cada cartão precisa de no mínimo **R$ 10,00**, com ou sem cupom (**RN0034**). O cupom reduz o total, não o mínimo por cartão.
- Os cupons são aplicados do maior para o menor até cobrir o total. Cupons além do necessário são recusados como “desnecessários” (**RN0036**).
- Se os cupons superarem o total, a diferença vira um cupom de troca `TROCA-PED-...` disponível no perfil (**RN0036 / RF0045**).
- O administrador também pode **emitir cupons** no dossiê do cliente: escolhe troca ou desconto e informa o valor em reais ou o percentual. O percentual é calculado sobre o total do pedido (mercadorias + frete) no momento da compra; cupons de troca permanecem sempre em reais.
- Não é possível finalizar com valor faltando ou sobrando nos cartões.

### Reserva de estoque e validade do carrinho

- Ao adicionar o primeiro jogo, o carrinho ganha uma reserva de **20 minutos**; carrinho e checkout avisam que a compra precisa ser concluída nesse prazo.
- O estoque mostrado no catálogo é o **estoque físico menos as quantidades reservadas** em carrinhos ainda válidos. Assim, um jogo no carrinho de outra pessoa não pode ser comprado por engano.
- Acrescentar, aumentar ou remover quantidades revalida a reserva; o prazo **não é reiniciado** a cada alteração, para evitar que um carrinho bloqueie o estoque indefinidamente.
- Quando o prazo termina, os itens são liberados automaticamente na próxima consulta ao carrinho, o checkout responde **409** e a tela informa que a reserva expirou.
- Ao finalizar a compra, a quantidade é baixada definitivamente do estoque físico, a reserva é encerrada e o carrinho fica vazio. A baixa usa atualização condicional no banco (`stock >= quantidade`), impedindo venda acima do estoque em compras simultâneas.
- A expiração (`CART_RESERVATION_EXPIRED`) e a baixa de estoque (`PRODUCT_STOCK_DECREMENTED`) são registradas no `AuditLog`.

## Etapa 2 — CRUD de Cliente

A área administrativa fica em **http://localhost:5173/admin/clientes** e exige um usuário `ADMIN` (veja as contas de demonstração acima). As rotas `/api/admin/clients` são somente de **cadastro, consulta e ativação/inativação** e respondem **403** para clientes comuns e **401** para clientes inativos. A manutenção do cadastro fica em `/api/profile`, acessível apenas ao próprio cliente autenticado.

### Operações

O administrador **não altera** dados cadastrais, endereços, cartões ou senhas. Seu papel é apenas cadastrar, consultar e ativar/inativar. Qualquer manutenção do cadastro é feita pelo próprio cliente em **Meu perfil** (`/profile`).

| Operação | Quem faz | Como demonstrar | Requisitos |
| -------- | -------- | --------------- | ---------- |
| **Cadastrar** | Admin | Admin → Clientes → **Novo cliente**. Informe dados pessoais, senha e confirmação, endereços residencial/cobrança/entrega e, opcionalmente, um cartão. | RF0021, RN0021–RN0027, RNF0031–RNF0033, RNF0035 |
| **Consultar** | Admin | Busque por nome, e-mail, código, CPF ou telefone; filtre por situação e ordene por nome, cadastro recente ou ranking. Clique em um cliente para abrir o dossiê — a consulta é somente leitura. | RF0024, RF0025 |
| **Inativar** | Admin | No dossiê, clique em **Inativar** e informe o motivo (opcional). O histórico é preservado e o login é bloqueado imediatamente, inclusive para sessões já abertas. **Reativar** reverte a situação. | RF0023 |
| **Alterar dados cadastrais** | Cliente | Em `/profile`, aba **Meus dados**, edite nome, e-mail, CPF, gênero, nascimento e telefone. E-mail e CPF continuam únicos no sistema. | RF0022, RNF0034 |
| **Gerenciar endereços** | Cliente | Em `/profile`, aba **Endereços**, inclua, edite ou remova endereços residencial/cobrança/entrega de forma independente. | RF0026, RN0021–RN0023 |
| **Gerenciar cartões** | Cliente | Em `/profile`, aba **Cartões**, inclua, renomeie, defina o preferencial ou remova cartões. | RF0027, RN0024–RN0025 |
| **Alterar senha** | Cliente | Em `/profile`, aba **Segurança**, informe a senha atual e a nova senha. O administrador não redefine senhas. | RF0028, RNF0031–RNF0033 |

Não existe exclusão de clientes: a única forma de encerrar o acesso é a **inativação**, que preserva pedidos, cupons e o histórico de auditoria. O dossiê não oferece botão de exclusão e a API não expõe rota `DELETE` para clientes.

### Regras e validações

- **Código único:** cada cliente recebe `CLI-0001`, `CLI-0002`... (`RNF0035`); o administrador recebe `ADM-0001`.
- **Dados obrigatórios** (`RN0026`): gênero, nome, data de nascimento, CPF, telefone (tipo + DDD + número), e-mail, senha e endereço residencial.
- **CPF e e-mail únicos**, com validação dos dígitos verificadores do CPF.
- **Ranking** (`RN0027`): número inteiro maior ou igual a zero, mantido pelo sistema (novos clientes começam em 0); não é editável pelo cliente nem pelo administrador.
- **Endereços tipados** (`RN0021`, `RN0022`): todo cliente mantém pelo menos um endereço residencial, um de cobrança e um de entrega. Remover ou mudar o tipo do último endereço de um tipo é bloqueado.
- **Composição do endereço** (`RN0023`): tipo de residência, tipo de logradouro, logradouro, número, bairro, CEP, cidade, estado e país são obrigatórios; observações são opcionais.
- **Máscaras e CEP:** CPF, DDD/telefone, CEP e número de cartão são formatados durante a digitação — o cartão em blocos de 4 dígitos, sem validar bandeira ou dígito verificador. Ao completar os 8 dígitos do CEP, logradouro, bairro, cidade e UF são preenchidos automaticamente pelo [ViaCEP](https://viacep.com.br) — serviço público, gratuito e sem chave; se a consulta falhar, o preenchimento manual continua disponível.
- **Cartões** (`RN0024`, `RN0025`, `RF0027`): número, nome impresso, bandeira cadastrada e código de segurança são validados; apenas bandeira, nome impresso, últimos 4 dígitos e apelido são gravados. Sempre existe um cartão preferencial: ao remover o preferencial, o cartão mais antigo remanescente assume o posto.
- **Senha forte** (`RNF0031`): mínimo de 8 caracteres, com maiúscula, minúscula e símbolo; confirmação obrigatória (`RNF0032`) e hash bcrypt (`RNF0033`).
- **Auditoria** (`RNF0012`): criação, alteração de dados pelo cliente, troca de senha, inativação, reativação e mudanças de endereço/cartão geram `AuditLog` com autor, data/hora e valores anterior/novo. O dossiê exibe essa linha do tempo.
- **Entrega × cobrança:** o checkout lista apenas endereços do tipo **Entrega**; os demais continuam disponíveis em **Meu perfil**.

### Consulta de transações (RF0025)

O dossiê do cliente reúne os pedidos já realizados, com número, data, valor, status e detalhamento. Também mostra os totais de pedidos, valor gasto e cupons disponíveis. Para popular o histórico, finalize uma compra pela loja com o cliente; o pedido passa a aparecer no dossiê e na aba “Meus pedidos”.

### Observação sobre testes

Conforme orientação registrada para esta entrega, a Etapa 2 **não adiciona novos testes automatizados**. A suíte Playwright da Etapa 1 foi mantida como teste de regressão e continua com **7/7 cenários aprovados** após a restrição do administrador e a implementação do autoatendimento no perfil.

## Etapa 3 — Análise do histórico de vendas

A análise fica em **http://localhost:5173/admin/vendas** (Administração → **Análise de vendas**) e exige um usuário `ADMIN`. O endpoint `/api/admin/sales-history` aceita `start` e `end` (mês e ano, no formato `AAAA-MM`), além de `categories`, e responde **403** para clientes comuns e **401** para sessões inválidas ou de clientes inativos.

### Requisitos atendidos

| Requisito | Implementação |
| --------- | ------------- |
| RF0055 | Consulta do histórico por período (mês inicial e final), comparação entre categorias de produto e agrupamento mensal |
| RF0056 | O mês final é validado: não pode ser anterior ao inicial. A API responde **400** e a tela exibe a mensagem |
| RF0057 | Uma ou mais categorias podem ser selecionadas simultaneamente para comparação |
| RNF0043 | Gráfico de linhas: eixo X com mês/ano, eixo Y com o valor em reais, uma cor por categoria e legenda identificando cada linha |
| RNF0044 | Eixo Y no formato monetário brasileiro, com escala automática em passos arredondados conforme o maior valor do período |
| RNF0045 | Legenda na parte inferior com cor, nome e total da categoria no período |
| RNF0046 | Tooltip ao posicionar o cursor sobre um ponto, com categoria, mês/ano e valor exato |
| RNF0011 | O tempo de resposta é medido no servidor e devolvido em `durationMs`; com o seed atual a consulta fica entre **10 e 25 ms**, dentro do limite de 1 segundo (o indicador não é exibido na tela) |

### Critérios da atividade

- A comparação é feita entre **categorias de produto**. Na GameStore, cada **plataforma** (Xbox, PlayStation e Nintendo Switch) é a categoria de produto.
- Somente compras com status **`ENTREGUE`** entram no cálculo. Pedidos `EM_ABERTO`, `EM_TRANSITO`, `PAGAMENTO_REALIZADO` e `CANCELADO` são ignorados.
- O eixo horizontal agrupa as vendas por **mês/ano**, do mês inicial ao mês final selecionados. Meses sem venda aparecem zerados (a linha fica em R$ 0,00).
- A medida é o **valor total das vendas**: soma de preço × quantidade dos itens. O frete não é rateado entre categorias, pois não pertence a uma categoria específica.
- O acesso ao gráfico é restrito ao **administrador**, tanto na rota web (`AdminRoute`) quanto na API (`requireAdmin`).

### Como demonstrar

1. Entre com `admin@demo.com` / `Admin@123`.
2. Abra **Administração → Análise de vendas**.
3. O período padrão cobre os últimos seis meses e as três categorias já vêm marcadas; o seed tem vendas de junho/2025 até o mês atual.
4. Selecione o **mês** e o **ano** nos menus suspensos **Mês inicial** e **Mês final** (sem escolher o dia): a consulta é refeita automaticamente (RF0055/RF0056).
5. Desmarque uma categoria para comparar as demais; a última categoria selecionada não pode ser removida (RF0057).
6. Passe o cursor sobre um ponto da linha para ver a categoria, o mês/ano e o valor exato (RNF0046).

### Massa de dados da análise

O seed gera pedidos históricos de **junho/2025 até o mês atual** para Ana, Carla e Bruno. Na data desta entrega (novembro/2026, 18 meses), são **234 pedidos**:

- **162 pedidos `ENTREGUE`** — nove por mês (três de cada categoria), usados no gráfico;
- **72 pedidos em outros status** — um de cada `EM_ABERTO`, `EM_TRANSITO`, `PAGAMENTO_REALIZADO` e `CANCELADO` por mês (quatro por mês), para comprovar que o filtro de status funciona.

Como o seed acompanha o mês corrente, os totais crescem a cada mês; os valores acima são os da base usada na demonstração.

O cliente demo (`cliente@demo.com`) **permanece sem pedidos no seed** para que o roteiro automatizado de venda encontre a lista de pedidos limpa ao final.

### Observação sobre testes

Esta versão acompanha dois roteiros automatizados de apresentação: a compra completa pela interface (`tests/01-venda-fluxo-completo.spec.ts`) e o cadastro de cliente pelo admin com login na nova conta (`tests/02-novo-cliente.spec.ts`). As suítes das etapas anteriores foram arquivadas em `historico-testes/` e não fazem parte da execução padrão.

### Fora do escopo desta atividade

Comparação por produto individual, exportação dos dados do gráfico (RF0058), projeções, outros indicadores e recomendações com IA. A mudança de status do pedido não faz parte desta atividade; a gestão de status e trocas foi entregue na Etapa 4.

## Testes automatizados

### Painel interativo (escolher o teste com um clique)

```bash
npm run test:ui
```

Recria o banco e abre o **painel do Playwright** com os seis roteiros da versão:

- `fluxo completo de venda: login, novo endereço, cupom, dois cartões e mais duas compras`
- `cadastro de cliente no admin: novo usuário, endereço e login com a conta criada`
- `fluxo completo de venda e troca: cliente novo, três cartões, cupom de troca e devolução ao estoque`
- `fluxo de troca de itens: solicitação, autorização, envio, recebimento e cupom gerado`
- `gráfico de vendas: período de março a outubro de 2026 e filtro por plataforma`
- `assistente com IA: sugestão para PlayStation 5 e recusa de um pedido absurdo`

Clique no **▶** ao lado do teste desejado (ou em *Run all*). À esquerda aparecem as etapas com um check em cada uma que passou; clicando em uma etapa, o painel mostra a tela daquele momento (antes e depois). O Chromium abre durante a execução e pode ser parado pelo botão de *stop* do painel. Para a apresentação em tela cheia no Firefox, use `npm run test:ui:demo` (mesmo painel, mas o roteiro roda no Firefox em modo quiosque) ou os comandos das seções seguintes. No modo quiosque, o Firefox cobre o painel durante a execução: use Alt+Tab para voltar ao painel ou Alt+F4 para encerrar antes do fim. O modo quiosque abre no monitor principal do Windows; se for apresentar em outro monitor, espelhe a tela ou defina o monitor da apresentação como principal.

Ao reabrir o painel, o banco é recriado — necessário porque cada execução cria pedidos, endereço, cartão e cliente.

### Demonstração do fluxo de venda (apresentação)

```bash
npx playwright install firefox   # apenas na primeira máquina
npm run test:venda
```

Recria o banco e executa o roteiro completo de compra em **Firefox, em tela cheia** (modo quiosque, sem as barras do navegador), com ritmo de apresentação: login do cliente, escolha de um jogo, carrinho, cadastro de um novo endereço de entrega em Recife/PE, aplicação do cupom `PROMO10`, pagamento com o cartão Visa do perfil mais um cartão novo (valor dividido entre os dois), finalização da compra e mais duas compras usando apenas o endereço e o cartão já salvos. No fim, abre **Meus pedidos** e confere os três pedidos com status `EM ABERTO`. Durante a execução, o campo em uso é trazido ao centro da tela, recebe um destaque e é digitado caractere por caractere; uma faixa inferior mostra o passo atual. Para interromper antes do fim, use `Alt+F4`.

O ritmo pode ser ajustado sem alterar o teste: `DEMO_DIGITACAO` (ms por caractere, padrão 55), `DEMO_LEITURA` (pausa de leitura, padrão 1400 ms) e `DEMO_HUD=0` (esconde a faixa de passos). O comando `npm test` continua executando os roteiros da pasta `tests`.

### Demonstração do cadastro de cliente (apresentação)

```bash
npm run test:cliente
```

Recria o banco e abre o **Firefox em tela cheia** com o mesmo ritmo do roteiro de venda: login como administrador (`admin@demo.com`), abertura de **Clientes**, cadastro de **Marina Costa** com dados pessoais, telefone, ranking, senha, endereço residencial na Avenida Paulista (cobrança e entrega reaproveitam o mesmo endereço) e conclusão com o código gerado (`CLI-0005`). Em seguida, o administrador sai e o roteiro entra com o e-mail e a senha do cliente recém-criado, mostrando a página inicial com o nome dele no topo e os dados em **Meu perfil**. Para interromper antes do fim, use `Alt+F4`.

### Demonstração do fluxo completo de venda e troca (apresentação)

```bash
npm run test:venda-troca
```

Recria o banco e executa o roteiro em **Firefox tela cheia** com o mesmo ritmo dos outros: o administrador cadastra **Renata Alves** e emite um cupom de troca de R$ 150,00 para ela — é assim que o cupom usado na primeira compra passa a existir. O cliente entra, altera o endereço de entrega (e recarrega a página para comprovar que ficou gravado), cadastra três cartões, monta um carrinho com 9 itens (4/2/1/1/1) e vai ao checkout. A regra do mínimo por cartão vale **com ou sem cupom**: o roteiro tenta pagar R$ 5,00 em um cartão e o sistema recusa; aplica o cupom de R$ 150,00 e tenta de novo com R$ 5,00 — recusa outra vez; só então ajusta os três cartões e finaliza. O administrador confirma pagamento, despacha e entrega; o cliente pede a troca de 2 das 4 unidades de Sea of Thieves; o administrador autoriza, o cliente envia e o administrador recebe com devolução ao estoque, gerando o cupom de R$ 199,80. No fim, o cliente confere o cupom no perfil. Como há várias trocas de sessão, o roteiro tem 15 minutos de limite. Para interromper antes do fim, use `Alt+F4`.

### Demonstração do fluxo de troca de itens (apresentação)

```bash
npm run test:troca
```

Recria o banco e executa **somente a troca**, usando um pedido `ENTREGUE` que já existe no seed (cliente **Ana Paula Souza**): a cliente entra, abre o pedido entregue com *The Last of Us Part II* e pede a troca de 1 unidade, informando o motivo. O administrador autoriza a troca; a cliente marca o item como enviado; o administrador confirma o recebimento, devolve a unidade ao estoque e o sistema gera o cupom de troca de **R$ 199,90** (1 × R$ 199,90). O roteiro termina mostrando o cupom recém-gerado na tela do pedido e na área de cupons do perfil. O pedido é localizado pela própria tela (primeiro pedido entregue com esse jogo), então a numeração do seed pode mudar sem quebrar o roteiro. Para interromper antes do fim, use `Alt+F4`.

### Demonstração do gráfico de vendas (apresentação)

```bash
npm run test:grafico
```

Recria o banco e abre o **Firefox em tela cheia** direto em **Análise de vendas**: o administrador começa no período padrão (últimos 6 meses) com as três plataformas comparadas, muda o mês final para **outubro/2026** e o inicial para **março/2026** — os indicadores e o gráfico são refeitos a cada mudança — e depois usa o filtro de categorias para ver **só PlayStation**, **só Xbox** e **só Nintendo Switch**, voltando às três linhas no fim. Cada linha usa a cor da marca e a legenda mostra o total de cada plataforma no período. Para interromper antes do fim, use `Alt+F4`.

### Demonstração do assistente com IA (apresentação)

```bash
npm run test:assistente
```

Recria o banco e abre o **Firefox em tela cheia** no **Assistente IA** com a cliente **Ana Paula Souza** (`ana.souza@demo.com`), que tem histórico de compras e avaliações. O roteiro inicia uma conversa limpa e faz duas perguntas: primeiro **“Me indique algum jogo de ação para PlayStation 5”** — o assistente responde citando jogos do catálogo e a resposta traz os cards de sugestão, todos de PlayStation; depois **“Gostaria de um jogo de freios para o meu carro, qual você me indica?”** — o guardrail de escopo reconhece que freios não são videogame, recusa o pedido e **não devolve nenhuma sugestão**. A primeira resposta depende do Gemini e pode levar alguns segundos (o roteiro espera até 90 s); a recusa é determinística e aparece na hora. Para interromper antes do fim, use `Alt+F4`.

## Etapa 4 — Gestão de pedidos e trocas

A aba administrativa fica em **http://localhost:5173/admin/pedidos** (Administração → **Pedidos**) e exige um usuário `ADMIN`. A API correspondente é `/api/admin/orders` e responde **403** para clientes comuns e **401** para sessões inválidas ou de clientes inativos.

### Fluxo de status do pedido (RF0039, RF0040)

| De | Para | Quem executa | Ação |
| -- | ---- | ------------ | ---- |
| `EM_ABERTO` | `PAGAMENTO_REALIZADO` | Admin | Confirmar pagamento |
| `PAGAMENTO_REALIZADO` | `EM_TRANSITO` | Admin | Despachar pedido (RF0039; o requisito usa o nome “EM TRANSPORTE”) |
| `EM_TRANSITO` | `ENTREGUE` | Admin | Confirmar entrega (RF0040) |

O checkout cria o pedido em `EM_ABERTO`, que é o único estado de espera do fluxo. `EM_ABERTO` e `EM_PROCESSAMENTO` representavam o mesmo momento e foram unificados; a migration converte pedidos antigos de `EM_PROCESSAMENTO` para `EM_ABERTO`. `CANCELADO` permanece como status histórico do seed, sem transição administrativa nesta etapa.

As transições são validadas no servidor: pular etapas ou repetir uma transição responde **409**. A atualização usa comparação do status atual, evitando que dois administradores apliquem mudanças conflitantes.

### Fluxo de troca por item (RF0041–RF0044)

A troca é controlada **item a item**, permitindo troca parcial de um pedido. Se o item tem mais de uma unidade (ex.: 4 cópias do mesmo jogo), o cliente escolhe **quantas unidades** quer trocar — a solicitação registra, por exemplo, "2 de 4 unidades". O pedido continua `ENTREGUE`; o status da troca fica no item.

| De | Para | Quem executa | Ação |
| -- | ---- | ------------ | ---- |
| `NENHUMA` | `TROCA_SOLICITADA` | Cliente | Solicitar troca de um item de pedido entregue (RF0041) |
| `TROCA_SOLICITADA` | `TROCA_AUTORIZADA` | Admin | Autorizar a troca (RF0042) |
| `TROCA_SOLICITADA` | `TROCA_NEGADA` | Admin | Negar a troca |
| `TROCA_AUTORIZADA` | `ITEM_ENVIADO` | Cliente | Marcar que o item foi postado |
| `ITEM_ENVIADO` | `ITEM_RECEBIDO` | Admin | Confirmar o recebimento e informar se os itens voltam ao estoque (RF0044) |
| `ITEM_RECEBIDO` | `TROCA_PROCESSADA` | Admin | Concluir a troca |

- A aba **Trocas** lista somente pedidos com itens em processo de troca e permite filtrar por status, número do pedido ou cliente (RF0043).
- Ao confirmar o recebimento, o administrador marca **Devolver itens ao estoque**. Quando positivo, a quantidade **trocada** (não necessariamente a quantidade toda do item) é incrementada na mesma transação e o estado `exchangeRestocked` impede devolução duplicada.
- O recebimento também gera automaticamente um **cupom de troca** para o cliente, no valor do preço unitário × unidades trocadas, independentemente de o item voltar ou não ao estoque. O cupom fica disponível na área **Cupons** do cliente com código `TROCA-<número do pedido>-<sufixo do item>` e é criado na mesma transação da mudança de status, garantindo que seja emitido uma única vez.
- Ao negar a troca, o item vai para `TROCA_NEGADA`; a operação é encerrada sem alterar o estoque.
- O cliente acompanha o status no detalhe de **Meus pedidos**, em `/orders/:id`.

### Aba administrativa

- Filtros por número do pedido, nome, código ou e-mail do cliente, além de status do pedido ou da troca.
- Paginação de 10 em 10 pedidos, já que o seed possui mais de 200 pedidos históricos.
- Detalhe do pedido com cliente, itens, endereço, pagamento, resumo e ações de transição.
- Cada ação de status ou troca gera `AuditLog` (`ORDER_STATUS_CHANGED`, `ORDER_EXCHANGE_REQUESTED`, `ORDER_EXCHANGE_UPDATED`, `PRODUCT_STOCK_INCREMENTED`), visível no dossiê do cliente.

### Demonstração

O seed cria dois pedidos `EM_ABERTO` (Ana e Carla) e três trocas em andamento: `TROCA_SOLICITADA` (Ana), `TROCA_AUTORIZADA` (Carla) e `ITEM_ENVIADO` (Carla). Para percorrer o fluxo completo, entre como Carla em **Meus pedidos** e marque o item como enviado; depois, como admin, confirme o recebimento com devolução ao estoque e processe a troca.

### Observação sobre testes

A Etapa 4 **não adiciona novos testes automatizados**, conforme orientação da disciplina. A suíte existente (7 cenários da Etapa 1 + 7 da Etapa 3) é mantida como regressão.

## Etapa 5 — Chatbot com IA (RNF0044)

O assistente fica em **http://localhost:5173/recommendations** (menu **Assistente IA**, visível apenas para clientes). A API correspondente é `/api/ai` e exige sessão de cliente (`requireClient`); administradores recebem **403** e sessões inválidas ou de clientes inativos, **401**.

A solução tem duas partes com papéis separados:

1. **Recomendador treinado localmente** — aprende com o histórico de compras e com as avaliações das respostas do chat, gera o ranking de sugestões e as justificativas. Nenhum treinamento acontece na nuvem.
2. **Gemini (LLM)** — apenas conversa: interpreta a pergunta, usa o catálogo e as sugestões já ranqueadas como contexto e responde em português. Ele **não escolhe** os produtos, o que evita inventar jogos fora do catálogo.
3. **Guardrails de escopo antes do modelo** — a mensagem passa por filtros determinísticos (`chatScope` e `chatIntent`) antes de chegar ao Gemini. Pedidos de jogos em situações de risco, plataformas fora do catálogo (Game Boy, PC), gêneros que a loja não tem e objetos que usam a palavra “jogo” em outro sentido são recusados ou respondidos por um texto padrão, sem sugestões. É o caso de “jogo de freios para o meu carro”: a resposta apenas explica o escopo da loja e não indica nenhum título.

### Por que Gemini no plano gratuito

O plano gratuito do Google AI Studio não exige cartão de crédito e oferece cota diária suficiente para a demonstração e para o uso em aula. A integração usa a API REST oficial (`generateContent`) com `fetch` nativo do Node 24, sem SDK adicional. Quando a cota é atingida, a API responde **429** com uma mensagem clara; se a chave estiver ausente, responde **503**. A chave fica em `GEMINI_API_KEY`, no `api/.env`, que não é versionado.

> A chave não deve ser colocada no frontend nem enviada por chat. Cada máquina configura a sua própria chave.

### Como as preferências são obtidas

As preferências vêm **apenas do comportamento registrado no sistema** — itens de pedidos não cancelados, quantidades compradas, plataformas, gêneros, faixa de preço e avaliações (útil/não útil) das respostas do assistente. Não há questionário nem campo de “gostos” no perfil.

Essa escolha foi deliberada: o histórico já existe, é objetivo e não exige esforço extra do cliente; além disso, permite justificar cada sugestão com dados rastreáveis (por exemplo, “você compra bastante Xbox”). A avaliação do chat é a única entrada explícita e serve para corrigir o ranking ao longo do uso.

### Treinamento e fine-tuning do recomendador

O recomendador é uma **regressão logística implementada em TypeScript** (`api/src/services/recommendation.ts`), treinada sob demanda a partir do banco. O resultado fica persistido na tabela `RecommendationModel` (registro único com versão, métricas e pesos em JSON), e cada resposta do assistente grava a versão do modelo usada.

**Massa de treino.** São geradas amostras para cada par cliente × produto ativo do catálogo (3 clientes de demonstração × 30 jogos = **90 amostras**). O rótulo é implícito, derivado do histórico:

- **Positivo (gostou):** o cliente comprou o produto e a quantidade comprada é maior ou igual à mediana das quantidades que ele comprou. Recompra indica preferência.
- **Negativo:** comprou abaixo da mediana ou nunca comprou.

Esse critério foi adotado porque os clientes de demonstração já compraram todo o catálogo histórico; usar “comprou/não comprou” como rótulo treinava um modelo degenerado (todas as amostras positivas). A recompra diferencia o que o cliente realmente prefere.

**Atributos (features) por amostra:**

| Feature | O que mede |
| ------- | ---------- |
| `platformAffinity` | participação da plataforma do jogo nas compras do cliente |
| `genreAffinity` | participação do gênero nas compras do cliente |
| `priceFit` | proximidade do preço com o ticket médio pago pelo cliente |
| `titleSimilarity` | sobreposição de palavras entre o título e os jogos já comprados |
| `popularity` | volume de vendas do produto no histórico |
| `collaborative` | sinal de clientes com histórico de compras parecido |
| `feedbackAffinity` | avaliações úteis/não úteis do chat, combinadas com plataforma e gênero |
| `inStock` | disponibilidade para compra |
| `bias` | termo de ajuste global do modelo |

**Procedimento.** Descida de gradiente com entropia logística, 900 épocas, taxa de aprendizado 0,25, regularização L2 de 0,0005, ponderação de classes para compensar o desequilíbrio e embaralhamento determinístico (semente fixa), o que torna o treino reprodutível. A avaliação de feedback recebe um piso de peso **0,75** após cada época: como avaliação positiva é sempre um sinal favorável, o L2 não deve zerá-la. As métricas são **em amostra** e versionadas junto com os pesos.

Com o seed atual o modelo treina com **38 positivos em 90 amostras**, **acurácia ≈ 0,62** e **AUC ≈ 0,86**; a afinidade de plataforma é o peso dominante. Esses números servem para demonstrar o processo e a evolução entre versões, não para afirmar desempenho de produção.

**Aprendizado contínuo.** O modelo guarda quantos pedidos e avaliações usou. Sempre que há avaliação nova, o endpoint de feedback chama `ensureModel()`, que detecta a diferença e **retreina automaticamente**, incrementando a versão. O endpoint `POST /api/ai/model/retrain` força o treino para a demonstração. O percentual exibido ao cliente é normalizado entre **0,45 e 0,95** apenas para leitura; a ordenação continua sendo a do modelo.

### Avaliação das respostas (feedback)

Cada resposta do assistente tem os botões **Útil** e **Não útil** (`AiMessage.feedback`, com `feedbackAt`). A avaliação:

- é aceita apenas para mensagens do próprio cliente e apenas para respostas do assistente (**404** para mensagens de terceiros, **409** para mensagens do usuário);
- entra como atributo `feedbackAffinity` no treino e dispara o retreino;
- passa a influenciar as recomendações exibidas nas próximas respostas do chat.

O seed cria **16 conversas avaliadas** (8 da Ana, 8 da Carla; 12 úteis e 4 não úteis), então o modelo já nasce com feedback real para demonstrar.

### Endpoints

| Método | Rota | Função |
| ------ | ---- | ------ |
| `GET` | `/api/ai/status` | informa se a chave do Gemini está configurada e qual modelo é usado |
| `GET` | `/api/ai/profile` | resumo do perfil aprendido (plataformas, gêneros, faixa de preço, avaliações) |
| `GET` | `/api/ai/model` | versão, métricas, contagens e pesos do modelo |
| `POST` | `/api/ai/model/retrain` | força o retreino e devolve o modelo atualizado |
| `GET` | `/api/ai/recommendations?limit=5` | sugestões ranqueadas com justificativa |
| `GET` | `/api/ai/conversations` | conversas do cliente com título, prévia e contagem |
| `GET` | `/api/ai/conversations/:id` | mensagens e recomendações de uma conversa |
| `POST` | `/api/ai/chat` | envia mensagem (cria a conversa se necessário) e devolve a resposta |
| `POST` | `/api/ai/messages/:id/feedback` | registra útil/não útil e retreina |

### Demonstração

1. Entre como **Ana** (`ana.souza@demo.com` / `Senha@123`) e abra **Assistente IA**. A tela mostra apenas o chat; pergunte, por exemplo, “quais jogos você recomenda para mim?” — as novidades de Nintendo aparecem nas sugestões da resposta, com justificativas baseadas no histórico.
2. Pergunte algo de busca/conteúdo, como “qual jogo parece com Zelda?”. A resposta usa o catálogo e as sugestões do recomendador.
3. Avalie uma resposta como **Útil** ou **Não útil**. O aviso confirma o registro e a versão do modelo aumenta; o ranking das próximas sugestões no chat já reflete a avaliação.
4. Saia e entre como **Carla** (`carla.mendes@demo.com` / `Senha@123`). As sugestões mudam (novidades de Xbox/RPG e aventura), porque o recomendador usa o histórico de compras de cada cliente.
5. Teste o limite do escopo com uma pergunta absurda como “gostaria de um jogo de freios para o meu carro, qual você me indica?”. O assistente explica que só ajuda com jogos da loja, recusa o pedido e não mostra nenhum card de sugestão.
6. Aviso: sem `GEMINI_API_KEY`, o chat responde com erro de configuração, mas o feedback das respostas continua funcionando.

### Observação sobre testes

A Etapa 5 **não adiciona novos testes automatizados**, conforme orientação da disciplina. A suíte existente (7 cenários da Etapa 1 + 7 da Etapa 3) é mantida como regressão. A integração foi validada manualmente no navegador e com um servidor Gemini simulado, sem consumir cota real.

### Fora do escopo desta atividade

Recomendações fora do chat (e-mail, catálogo, outras telas), treinamento de um LLM próprio, ajuste fino na nuvem, múltiplos idiomas e comparação entre provedores de IA.

## Capas dos jogos

As capas ficam em `web/public/covers/` e são nomeadas pelo **código do jogo** (o mesmo exibido no catálogo e na área administrativa):

```
web/public/covers/
  XB001.jpg     # Halo Infinite
  PS001.png     # God of War Ragnarök
  NS001.webp    # Super Mario Odyssey
```

- Extensões aceitas: `.jpg`, `.jpeg`, `.png`, `.webp` e `.avif`. Basta copiar o arquivo com o nome do código; a API confere qual extensão existe e devolve o caminho correto, mesmo que o banco guarde `.jpg`.
- A migration `20261104120000_product_cover_image` já está aplicada e preenche `Product.coverImage` com `/covers/<código>.jpg`. **Não é preciso recriar o banco**: ao subir a API, as imagens encontradas passam a aparecer.
- Se o arquivo não existir, o catálogo e o carrinho continuam mostrando a capa colorida gerada com o título do jogo, sem imagem quebrada.
- A imagem também pode ser uma URL externa (`http`/`https`); nesse caso, se o link cair, a interface volta automaticamente para a capa colorida. Arquivos locais são a opção mais segura para a entrega.
- Formato recomendado: retrato **3:4** (por exemplo 600 × 800 px), pois os cards usam essa proporção; imagens de outras proporções são recortadas para preencher o espaço.
- Para um jogo novo criado pelo seed, o campo já é preenchido automaticamente; para cadastros manuais, basta informar `coverImage` no produto.

## Estrutura

```
api/
  prisma/            schema, migrations e seed
  src/routes/        auth, catálogo, perfil, carrinho, checkout, pedidos, adminClients, adminOrders, adminSales e ai
  src/services/      frete, cupons, carrinho, pedidos, clientes, orderStatus, recommendation, gemini, aiChat e covers
web/
  public/covers/     capas locais dos jogos, nomeadas pelo código do produto
  src/pages/         login, catálogo, carrinho, checkout, pedidos, perfil, recomendações e admin/ (clientes, pedidos e análise)
  src/components/    layout, capas, status, ícones, AdminRoute, AddressFields, SalesLineChart e ReservationNotice
tests/               cenários Playwright das Etapas 1 e 3 e helpers
```

## Publicar no Git

O `.gitignore` já exclui `node_modules/`, `dist/`, bancos SQLite (`*.db`), arquivos `.env`, relatórios do Playwright e resultados de teste. O `.env.example` é versionado e serve de modelo para cada máquina.

1. Crie um repositório **vazio** no GitHub/GitLab (sem README e sem `.gitignore` para evitar conflito).
2. Na raiz do projeto, execute:

```bash
git init
git add .
git status        # confirme que api/.env, api/prisma/dev.db e node_modules NÃO aparecem
git commit -m "Entrega das etapas de criação de pedido, CRUD de cliente, análise de vendas, gestão de pedidos/trocas e chatbot com IA"
git branch -M main
git remote add origin <URL_DO_REPOSITORIO>
git push -u origin main
```

Para conferir os arquivos ignorados antes do commit:

```bash
git check-ignore api/.env api/prisma/dev.db node_modules
```

Se o repositório remoto já tiver conteúdo, rode `git pull --rebase origin main` antes do `push` ou recrie o repositório vazio. Nunca faça commit do `api/.env` nem do `dev.db`: cada máquina gera esses arquivos nos passos de instalação.

## Fora do escopo desta etapa

Validação do pagamento pela operadora, demais CRUDs administrativos (catálogo e cupons) e exportação do gráfico (RF0058). Esses itens pertencem às próximas entregas da disciplina. Da Etapa 5, ficam fora do escopo recomendações fora do chat e treinamento de um LLM próprio.

Para migrar para PostgreSQL basta trocar o `provider` no `schema.prisma` e recriar as migrations; o código de negócio não depende do SQLite.
