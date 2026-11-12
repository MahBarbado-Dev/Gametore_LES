# Como continuar o trabalho em outra máquina

Este guia assume que você vai retomar a entrega de **Engenharia de Software III** em outro computador.

O trabalho está na branch **`es3`**, que já contém as Fases 1, 2 e 3 commitadas e publicadas. A branch **`main`** permanece com a entrega de LES (Etapas 1 a 5) e **não deve ser alterada** por causa desta disciplina.

## 1. Pré-requisitos

- Git instalado
- Node.js **20.19 ou superior** (recomendado Node 24, conforme `.nvmrc`)
- npm (vem com o Node)
- Portas **4000** (API) e **5173** (web) livres
- Internet na primeira instalação, para baixar dependências e engines do Prisma

Confira as versões:

```bash
git --version
node -v
npm -v
```

## 2. Baixar a branch correta

O clone padrão baixa a `main`, que **não** tem os documentos da ES3. Clone já na `es3`:

```bash
git clone --branch es3 https://github.com/MahBarbado-Dev/GameStore-LES-V1.3.git
cd GameStore-LES-V1.3
```

Confirme que está no lugar certo:

```bash
git branch --show-current   # deve imprimir: es3
git log --oneline -3
```

O histórico esperado começa com:

```text
30a965a feat: entrega da fase 1 com visão, modelagem e arquitetura
3d555b4 feat: entrega da fase 3 com plano, evidências e refatoração
417a280 feat: entrega da fase 2 com padrões de projeto e relatório
```

Se o repositório já estiver clonado em outro branch:

```bash
git fetch origin
git switch --track origin/es3
git pull --ff-only
```

## 3. Criar o ambiente e o banco

Na raiz do projeto (onde fica o `package.json` principal):

```bash
# Git Bash, Linux ou macOS
cp api/.env.example api/.env
```

```powershell
# Windows PowerShell
Copy-Item api\.env.example api\.env
```

O `api/.env.example` já traz a chave de demonstração do Gemini, então o assistente funciona sem configuração extra. O `api/.env` é ignorado pelo Git. Como a chave está versionada para a entrega, **mantenha o repositório privado**.

Instale as dependências e recrie o banco:

```bash
npm install
npm run db:reset
```

`db:reset` aplica as migrations, executa o seed e cria `api/prisma/dev.db` com 30 jogos, usuários de demonstração e o histórico de pedidos.

## 4. Subir a aplicação

```bash
npm run dev
```

- Site: http://localhost:5173
- API: http://localhost:4000

Contas principais:

| Perfil | E-mail | Senha |
|---|---|---|
| Cliente demo | `cliente@demo.com` | `Senha@123` |
| Administrador | `admin@demo.com` | `Admin@123` |

As demais contas estão no `README.md`.

## 5. Conferir se a entrega está íntegra

```bash
npm run test:unit                # 57 testes de regras, sem tocar no banco
npx playwright install chromium  # apenas na primeira vez
npm run test:e2e                 # 17 cenários E2E, headless
npm run test:demo                # 7 cenários de vendas no UI mode (janela lateral com passos e checks)
npm run test:demo:browser        # 7 cenários de vendas no Chromium visível, em tela cheia e desacelerado
```

Resultado esperado: **57/57** testes unitários, **17/17** cenários E2E e **7/7** nos modos de demonstração.

No `test:demo` (UI mode), clique no **triângulo ▶ (Run all)** para iniciar; a lista à esquerda mostra o check de cada etapa e o painel central mostra a tela a cada passo. No `test:demo:browser`, o navegador abre sozinho **em tela cheia** (janela maximizada) e roda desacelerado, com o gráfico sempre na área visível.

Atenção: `npm run test:e2e`, `npm run test:demo` e `npm run test:demo:browser` **recriam o banco** e apagam pedidos criados manualmente. Rode os testes antes de fazer uma demonstração, não depois.

## 6. Onde está cada entrega

| Fase | Conteúdo | Arquivos |
|---|---|---|
| 1 | Visão, casos de uso, classes de domínio e arquitetura | `docs/es3/fase-1-visao-arquitetura.md` e `.pdf` |
| 2 | Singleton, Facade, Strategy e Factory | `docs/es3/fase-2-padroes-de-projeto.md` e `.pdf` |
| 3 | Plano de testes, evidências e refatoração | `docs/es3/fase-3-plano-de-testes.md` e `.pdf`, `docs/es3/evidencias/` |

Os PDFs são os artefatos de entrega e já estão versionados. O Markdown é a fonte do texto.

## 7. Fluxo para continuar editando

Sempre trabalhe na `es3`:

```bash
git switch es3
git pull --ff-only

# edite os arquivos necessários

npm run test:unit        # valide antes de commitar
git add arquivo1 arquivo2
git commit -m "docs: descreve a alteração"
git push origin es3
```

Evite `git add .` para não incluir banco, relatórios de teste ou arquivos locais por engano.

### Se precisar atualizar a partir da `main`

A `main` contém a entrega de LES e pode evoluir separadamente. Para trazer essas mudanças sem tocar na `main`:

```bash
git fetch origin
git merge origin/main
# resolva conflitos, rode os testes e envie apenas a es3:
git push origin es3
```

## 8. Regenerar os PDFs

A geração dos PDFs usa um pipeline local (Markdown → HTML → Mermaid → impressão em Chromium) que **não está versionado**, porque não faz parte do produto. Os PDFs atuais já estão no repositório e não precisam ser regerados para rodar o sistema ou os testes.

Se você alterar um documento e precisar de um novo PDF, peça ao Qoder para regerar com o mesmo padrão usado nas três fases: A4, capa, sumário visual, figuras com legenda e rodapé “Página X de Y”.

## 9. Cuidados

- **Não commite** `api/.env` nem `api/prisma/dev.db`; ambos já estão no `.gitignore`.
- **Não faça merge nem push na `main`** sem querer: a entrega da ES3 fica isolada na `es3`.
- O repositório deve continuar **privado** por causa da chave de demonstração.
- Se o Prisma reclamar após trocar de branch, rode `npm run prisma:generate -w api`.

## 10. Checklist rápido

```text
[ ] git clone --branch es3 ...
[ ] cp api/.env.example api/.env
[ ] npm install
[ ] npm run db:reset
[ ] npm run dev  → 5173 e 4000
[ ] npm run test:unit  → 57/57
[ ] npm run test:e2e          → 17/17
[ ] npm run test:demo         → 7/7 (UI mode, passos e checks)
[ ] npm run test:demo:browser → 7/7 (navegador visível, tela cheia)
```
