# Instalação e publicação — GameStore LES

Este guia é para quem **nunca instalou um projeto assim**: ele vai do download das ferramentas até a aplicação aberta no navegador e publicada na internet. Siga na ordem, sem pular etapas.

**O que você vai ter no final**

| Ambiente | Endereço | Como roda |
| -------- | -------- | --------- |
| Desenvolvimento | `http://localhost:5173` (site) e `http://localhost:4000` (API) | `npm run dev` |
| Produção local | `http://localhost:4000` (site e API juntos) | `npm run start:prod` |
| Internet | endereço do serviço criado no Render | publicação pelo GitHub |

**Tempo estimado:** 30 a 40 minutos na primeira vez (a maior parte é download).
**Espaço em disco:** cerca de 600 MB (dependências do Node).
**Sistemas testados:** Windows 10/11 (passo a passo principal), macOS e Linux (diferenças anotadas).

O projeto tem três partes que trabalham juntas:

- **web/** — a tela do site (React + Vite), que no dia a dia roda em `localhost:5173`.
- **api/** — o servidor que guarda regras de negócio e conversa com o banco (Node + Express).
- **api/prisma/dev.db** — o banco de dados SQLite, um único arquivo criado automaticamente no passo 5.

---

## Parte 1 — Instalar as ferramentas

Você precisa de apenas duas ferramentas obrigatórias: **Git** e **Node.js**. O editor de código é opcional.

### 1.1 Git (obrigatório)

O Git baixa o projeto do GitHub.

**Windows**

1. Acesse <https://git-scm.com/download/win> e baixe o instalador (64-bit).
2. Execute o instalador e clique em **Next** em todas as telas (os padrões servem).
3. Ao final, abra o menu Iniciar e procure por **Git Bash**. Ele será usado como terminal.

Alternativa pelo terminal (se tiver o `winget`): `winget install Git.Git`.

**macOS**

1. Abra o Terminal e rode `git --version`. Se aparecer um aviso para instalar as ferramentas de linha de comando, aceite.
2. Ou instale pelo site <https://git-scm.com/download/mac>.

**Linux (Ubuntu/Debian)**

```bash
sudo apt update && sudo apt install git
```

**Conferir:** em um terminal novo, digite `git --version`. Deve aparecer algo como `git version 2.4x`.

### 1.2 Node.js (obrigatório)

O Node executa o servidor e instala as bibliotecas do projeto. **Precisa ser 20.19 ou superior; recomendamos o Node 24** (o projeto inclui o arquivo `.nvmrc` com `24`).

**Windows e macOS**

1. Acesse <https://nodejs.org> e baixe a versão **LTS** (24.x).
2. Execute o instalador e clique em **Next** até o fim. No Windows, mantenha marcada a opção **Add to PATH**.
3. Feche e abra o terminal de novo (importante para o comando ser reconhecido).

**Linux**

Use o gerenciador de versões oficial ou o pacote da distribuição; confira que a versão seja 20.19+.

**Conferir:** no terminal, digite os dois comandos:

```bash
node -v
npm -v
```

Devem aparecer, por exemplo, `v24.19.0` e `11.x`. Se aparecer `v18` ou uma mensagem de comando não encontrado, reinstale a versão LTS.

### 1.3 Editor de código (opcional)

Recomendado o **Visual Studio Code**: <https://code.visualstudio.com>. Ele tem um terminal embutido (`Terminal → New Terminal`), o que evita trocar de janela.

### 1.4 Qual terminal usar no Windows

- **Prompt de Comando (cmd)** ou **Git Bash** funcionam.
- No **PowerShell**, o npm pode ser bloqueado com o erro *"npm.ps1 cannot be loaded because running scripts is disabled"*. Se isso acontecer, use o Prompt de Comando ou rode uma vez:
  `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` e confirme com `S`.

---

## Parte 2 — Baixar o projeto

### Opção A — pelo Git (recomendada)

No terminal, escolha uma pasta e clone o repositório público:

```bash
cd C:\Users\SEU-USUARIO\Documents
git clone https://github.com/MahBarbado-Dev/Gametore_LES.git
cd Gametore_LES
```

A branch `main` já contém a entrega completa. Evite pastas com acentos ou espaços no caminho.

### Opção B — pelo ZIP

1. Abra <https://github.com/MahBarbado-Dev/Gametore_LES>.
2. Clique em **Code → Download ZIP**.
3. Extraia o arquivo (botão direito → **Extrair tudo**) e abra a pasta extraída no terminal.

### Estrutura que você deve ver

```text
Gametore_LES/
├── api/            servidor, banco e seed
│   ├── prisma/     schema, migrations e dev.db (criado no passo 5)
│   └── src/
├── web/            telas do site
├── docs/           documentação da entrega
├── tests/          testes automatizados (Playwright)
├── package.json    comandos principais
└── README.md
```

Para abrir o terminal já na pasta correta no Windows: abra a pasta raiz no Explorador de Arquivos, clique na barra de endereço, digite `cmd` e pressione Enter.

---

## Parte 3 — Configurar as variáveis de ambiente

As configurações ficam em **`api/.env`**, um arquivo que **não vai para o GitHub** (ele está no `.gitignore`). O projeto traz um modelo, `api/.env.example`.

### 3.1 Criar o arquivo

No **Prompt de Comando** (dentro da pasta do projeto):

```bat
copy api\.env.example api\.env
```

No **PowerShell**:

```powershell
Copy-Item api\.env.example api\.env
```

No **Git Bash, macOS ou Linux**:

```bash
cp api/.env.example api/.env
```

Abra para editar com o Bloco de Notas ou VS Code:

```bat
notepad api\.env
```

### 3.2 Preencher os valores

O arquivo tem este formato:

```env
DATABASE_URL="file:./dev.db"
JWT_SECRET="dev-secret-change-me-please"
PORT=4000
GEMINI_API_KEY="sua-chave-aqui"
GEMINI_MODEL="gemini-3-flash-preview"
```

| Variável | Para que serve | O que fazer |
| -------- | -------------- | ----------- |
| `DATABASE_URL` | Caminho do banco SQLite | Deixe como está no uso local (`file:./dev.db`) |
| `JWT_SECRET` | Assinatura do cookie de login | Troque por um valor aleatório seu (veja abaixo) |
| `PORT` | Porta da API | Deixe `4000`, a menos que ela esteja ocupada |
| `GEMINI_API_KEY` | Chave do chat com IA | Opcional; veja o passo 3.3 |
| `GEMINI_MODEL` | Modelo do Gemini | Opcional; o padrão já funciona |

**Gerar um `JWT_SECRET` forte** (rode no terminal e copie o resultado para o arquivo, entre as aspas):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Salve o arquivo e feche.

### 3.3 Chave do Gemini (somente para o chat com IA)

Todo o sistema funciona sem essa chave; apenas a tela **Assistente com IA** avisa que o chat não está configurado. Para ativar:

1. Acesse <https://aistudio.google.com/apikey> com uma conta Google.
2. Clique em **Create API key** (criar chave) e copie o valor.
3. Cole entre as aspas: `GEMINI_API_KEY="AIza..."`.

Regras importantes:

- A chave é **pessoal e gratuita** (há limite de uso por minuto/dia; o sistema tenta outros modelos automaticamente quando um está sobrecarregado).
- **Nunca** envie o arquivo `.env` por WhatsApp/e-mail nem faça commit dele. Se a chave vazar, apague-a no AI Studio e crie outra.
- O repositório público contém apenas o texto `sua-chave-aqui`.

---

## Parte 4 — Instalar as dependências

Na **raiz do projeto** (onde está o `package.json` principal), rode:

```bash
npm install
```

- É executado **uma única vez**; o projeto usa *workspaces*, então esse comando instala a API, o site e os testes de uma vez.
- A primeira execução baixa cerca de 400–500 MB e pode levar de 3 a 10 minutos.
- Avisos amarelos de `npm warn` e de versões antigas são normais; só interrompa se aparecer `npm error`.

Se aparecer erro de rede/registro, confira a internet e rode novamente. Em redes com proxy, configure `npm config set proxy ...` antes.

---

## Parte 5 — Criar e popular o banco de dados

Ainda na raiz do projeto:

```bash
npm run db:reset
```

O comando faz três coisas:

1. aplica as migrations (estrutura das tabelas) em `api/prisma/migrations`;
2. apaga os dados existentes do banco local (por isso o nome *reset*);
3. executa o **seed**, que cria o catálogo e os dados de demonstração em `api/prisma/dev.db`.

A mensagem final deve ser parecida com:

```text
Seed concluído: 30 jogos, 3 plataformas, 8 cupons e 234 pedidos históricos ...
Cliente: cliente@demo.com / Senha@123
Admin: admin@demo.com / Admin@123
```

**Atenção:** rode esse comando **apenas quando quiser recriar o banco**. Ele apaga pedidos e cadastros feitos por você. Se estiver com o site aberto, pare o `npm run dev` antes (no Windows o arquivo do banco fica bloqueado).

### Contas de demonstração criadas pelo seed

| Código | Perfil | E-mail | Senha | Situação |
| ------ | ------ | ------ | ----- | -------- |
| CLI-0001 | Cliente demo | `cliente@demo.com` | `Senha@123` | Ativo |
| CLI-0002 | Ana Souza | `ana.souza@demo.com` | `Senha@123` | Ativo |
| CLI-0003 | Bruno Lima | `bruno.lima@demo.com` | `Senha@123` | Inativo (login bloqueado) |
| CLI-0004 | Carla Mendes | `carla.mendes@demo.com` | `Senha@123` | Ativo |
| ADM-0001 | Administrador | `admin@demo.com` | `Admin@123` | Ativo |

O seed também cria 30 jogos, endereços, cartões, cupons, 234 pedidos históricos, dois pedidos em aberto, três trocas em andamento e 16 conversas com o assistente de IA.

---

## Parte 6 — Rodar e verificar

```bash
npm run dev
```

Espere aparecer as duas mensagens:

```text
[api] API GameStore rodando em http://localhost:4000
[web] VITE v7 ... Local: http://localhost:5173/
```

Abra o navegador em **<http://localhost:5173>**.

**Teste rápido (2 minutos):**

1. Faça login com `cliente@demo.com` / `Senha@123`.
2. Adicione um jogo ao carrinho e finalize uma compra.
3. Saia e entre como `admin@demo.com` / `Admin@123`; o pedido aparece em **Pedidos**.
4. Abra o assistente (cliente) e envie “Quais jogos você recomenda para mim?” — responde se a chave do Gemini estiver configurada.

Para parar os servidores, pressione **Ctrl+C** no terminal. Para checar só a API: <http://localhost:4000/api/health> deve mostrar `{"status":"ok"}`.

---

## Parte 7 — Testes automatizados (opcional)

Na primeira vez, baixe os navegadores usados pelos testes:

```bash
npx playwright install chromium firefox
```

Depois escolha um roteiro:

```bash
npm run test:ui          # painel interativo (Chromium)
npm run test:ui:demo     # painel em Firefox tela cheia (apresentação)
npm run test:venda       # roteiro completo de venda, em tela cheia
npm run test:cliente     # cadastro de cliente pelo admin
npm run test:venda-troca # fluxo completo de venda e troca (3 cartões e cupom)
npm run test:troca       # somente o fluxo de troca de itens
npm run test:grafico     # gráfico de vendas: período e filtro por plataforma
npm run test:assistente  # assistente com IA: sugestão e recusa fora do escopo
```

**Atenção:** todos esses comandos executam `db:reset` antes; eles apagam os dados atuais e recriam o banco de demonstração.

---

## Parte 8 — Publicar a aplicação

### 8.1 Gerar a versão de produção

```bash
npm run build
```

Isso compila a API em `api/dist` e o site em `web/dist` (leva 1–2 minutos). O comando não altera o banco.

### 8.2 Rodar produção na própria máquina

```bash
npm run start:prod
```

Esse comando:

1. aplica migrations pendentes (`prisma migrate deploy`);
2. executa o seed **somente se o banco estiver vazio** (assim os dados não duplicam a cada reinício);
3. sobe a API, que também entrega o site compilado.

Abra **<http://localhost:4000>** (não use a 5173 nesse modo). Tudo fica no mesmo endereço, então o cookie de login funciona sem proxy.

### 8.3 Publicar na internet com o Render (gratuito)

O Render hospeda o projeto direto do GitHub. Como a API também serve o site, **basta um serviço**.

1. Crie uma conta em <https://render.com> entrando com o GitHub.
2. No painel, clique em **New → Web Service** e conecte o repositório `Gametore_LES` (autorize o Render a acessar seus repositórios).
3. Preencha:

| Campo | Valor |
| ----- | ----- |
| Name | `gamestore-les` (ou outro nome livre) |
| Branch | `main` |
| Region | a mais próxima (ex.: Ohio) |
| Runtime | **Node** |
| Build Command | `npm install --include=dev && npm run prisma:generate -w api && npm run build` |
| Start Command | `npm run start:prod` |
| Instance Type | **Free** |
| Health Check Path | `/api/health` |

4. Em **Environment Variables**, adicione:

| Chave | Valor |
| ----- | ----- |
| `JWT_SECRET` | o valor aleatório gerado no passo 3.2 (nunca reutilize o de exemplo) |
| `GEMINI_API_KEY` | sua chave do AI Studio (opcional) |
| `GEMINI_MODEL` | `gemini-3-flash-preview` (opcional) |
| `NODE_VERSION` | `24` |

5. Clique em **Create Web Service** e acompanhe os **Logs** até aparecer `API GameStore rodando` e o status **Live**.
6. Abra o endereço `https://gamestore-les.onrender.com` (ou o nome escolhido). No primeiro acesso, os dados de demonstração já são criados pelo seed.

Observações honestas sobre o plano gratuito:

- O serviço **dorme após alguns minutos sem acesso**; a primeira visita depois disso pode levar ~1 minuto.
- O disco do plano gratuito é **temporário**: se o serviço for reiniciado ou receber um novo deploy, o banco volta ao estado do seed (os dados criados na demonstração se perdem). Para manter os dados, é preciso um **disco persistente** (recurso pago): adicione um Disk montado em `/var/data` e defina `DATABASE_URL=file:/var/data/dev.db`.
- Cada novo `git push` na `main` gera um deploy automático.

Atualizar depois de mudanças no código:

```bash
git add .
git commit -m "descrição da mudança"
git push origin main
```

O Render refaz o deploy sozinho.

### 8.4 Publicar na rede local (apresentação sem internet)

Para mostrar o sistema em outro computador/celular na mesma rede:

1. Rode `npm run build` e depois `npm run start:prod` no computador principal.
2. Descubra o IP dele: no Windows, `ipconfig` (campo **Endereço IPv4**, algo como `192.168.0.10`).
3. No outro aparelho, abra `http://192.168.0.10:4000`.
4. Se o Windows perguntar sobre o firewall, permita o acesso em rede privada.

---

## Parte 9 — Problemas comuns

| Sintoma | Causa provável | Solução |
| ------- | -------------- | ------- |
| `'git' não é reconhecido` | Git não instalado ou terminal antigo | Reinstale o Git e abra um terminal novo |
| `'node' não é reconhecido` | Node fora do PATH | Reinstale marcando “Add to PATH” e reabra o terminal |
| `npm.ps1 cannot be loaded` | Política do PowerShell | Use o Prompt de Comando ou `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| `npm error code EPERM` / `EBUSY` no `db:reset` | Site/API aberto segurando o banco | Pare o `npm run dev` (Ctrl+C) e rode de novo |
| `EADDRINUSE` (porta em uso) | Outra aplicação nas portas 4000/5173 | Feche o outro app ou troque `PORT` no `api/.env` e o proxy em `web/vite.config.ts` |
| `npm install` falha ao baixar Prisma | Rede/proxy bloqueando | Tente novamente; em empresa, configure o proxy do npm |
| Login funciona e cai sozinho | Cookie bloqueado por misturar endereços | Use sempre a mesma origem: 5173 em dev; 4000 em produção |
| Chat responde “limite de uso” ou 502 | Cota do Gemini esgotada ou instabilidade | Aguarde alguns minutos; o sistema troca de modelo sozinho |
| Tela em branco em produção | Site não compilado ou build antigo | Rode `npm run build` de novo e reinicie `npm run start:prod` |
| `db:reset` apaga meus dados | Comportamento esperado | Use apenas para voltar ao estado de demonstração |

---

## Parte 10 — Checklist de aceitação (validação por outra pessoa)

Em uma máquina limpa, seguindo apenas este documento:

1. `git clone https://github.com/MahBarbado-Dev/Gametore_LES.git` e `cd Gametore_LES`.
2. Criar `api/.env`, trocar `JWT_SECRET` e (opcional) colar `GEMINI_API_KEY`.
3. `npm install` termina sem `npm error`.
4. `npm run db:reset` termina com “Seed concluído”.
5. `npm run dev` mostra as duas URLs.
6. `http://localhost:5173` abre; login `cliente@demo.com` / `Senha@123` funciona.
7. Compra de teste conclui e aparece para `admin@demo.com`.
8. Chat responde (se houver chave) ou mostra o aviso de configuração (sem chave).
9. `npm run build` e `npm run start:prod` deixam o sistema acessível em `http://localhost:4000`.
10. Publicação no Render chega a **Live** e o endereço público abre com os dados de demonstração.

Se os dez passos funcionarem, o ambiente está montado e a aplicação publicada.
