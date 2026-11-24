import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Cadastro de um novo cliente pelo administrador — roteiro de apresentação.
 *
 * O que o público acompanha:
 *   1. login do administrador;
 *   2. abertura da área de clientes;
 *   3. preenchimento dos dados pessoais;
 *   4. contato e ranking;
 *   5. senha de acesso do novo cliente;
 *   6. endereço residencial (cobrança e entrega reaproveitam o mesmo endereço);
 *   7. cadastro concluído, com o código gerado pelo sistema;
 *   8. saída do administrador;
 *   9. login com o e-mail e a senha do cliente recém-criado;
 *  10. conferência dos dados na conta do novo cliente.
 *
 * Ritmo: igual ao roteiro de vendas — janela visível com slowMo de 1,3 s, cada
 * campo trazido ao centro da tela, destaque rápido e digitação caractere por
 * caractere. Os tempos podem ser ajustados por variáveis de ambiente:
 *   DEMO_DIGITACAO=55   ms por caractere
 *   DEMO_LEITURA=1400   pausa de leitura após cada bloco
 *   DEMO_HUD=0          esconde a faixa com o nome do passo
 *
 * Dados fixos (o banco é recriado por `npm run test:cliente`):
 *   admin:  admin@demo.com / Admin@123
 *   cliente: marina.costa@demo.com / Marina@123
 *   CPF válido de teste: 714.258.369-09 (não usado no seed)
 *
 * Para repetir com dados limpos: npm run test:cliente
 */

const ADMIN = { email: 'admin@demo.com', senha: 'Admin@123' };

const NOVO_CLIENTE = {
  nome: 'Marina Costa',
  email: 'marina.costa@demo.com',
  cpf: '714.258.369-09',
  genero: 'Feminino',
  nascimento: '1995-04-12',
  ddd: '11',
  telefone: '988887777',
  ranking: '15',
  senha: 'Marina@123',
  residencia: 'Apartamento',
  logradouroTipo: 'Avenida',
  logradouro: 'Paulista',
  numero: '1000',
  bairro: 'Bela Vista',
  cep: '01310-100',
  cidade: 'São Paulo',
  estado: 'SP',
  observacoes: 'Apartamento 1001',
};

const TOTAL_PASSOS = 10;

const RITMO = {
  digitacao: Number(process.env.DEMO_DIGITACAO ?? 55),
  leitura: Number(process.env.DEMO_LEITURA ?? 1400),
  hud: process.env.DEMO_HUD !== '0',
};

// O tamanho da janela vem da configuração de execução. `npm run test:cliente`
// abre o Firefox em tela cheia; o roteiro não fixa largura para não cortar a
// tela em monitores menores.
test.setTimeout(360_000);

async function pausa(page: Page, ms = RITMO.leitura) {
  await page.waitForTimeout(ms);
}

/** Faixa fixa na parte de baixo da tela com o nome do passo em execução. */
async function hud(page: Page, mensagem: string) {
  if (!RITMO.hud) return;
  await page.evaluate((texto) => {
    let faixa = document.getElementById('__demo_hud');
    if (!faixa) {
      faixa = document.createElement('div');
      faixa.id = '__demo_hud';
      faixa.setAttribute(
        'style',
        [
          'position:fixed',
          'left:50%',
          'bottom:16px',
          'transform:translateX(-50%)',
          'z-index:2147483647',
          'padding:10px 18px',
          'border-radius:999px',
          'background:rgba(15,23,42,0.94)',
          'color:#e2e8f0',
          'border:1px solid rgba(96,165,250,0.55)',
          'box-shadow:0 12px 30px rgba(2,6,23,0.45)',
          'font:600 14px/1.25 Calibri,system-ui,sans-serif',
          'letter-spacing:0.2px',
          'pointer-events:none',
          'max-width:82vw',
          'text-align:center',
        ].join(';'),
      );
      document.body.appendChild(faixa);
    }
    faixa.textContent = texto;
  }, mensagem);
}

async function etapa(page: Page, passo: number, titulo: string) {
  await hud(page, `Passo ${passo} de ${TOTAL_PASSOS} · ${titulo}`);
}

/** Traz o elemento ao centro da tela com rolagem suave e pulsa um destaque. */
async function focar(page: Page, alvo: Locator) {
  await alvo.waitFor({ state: 'visible' });
  await alvo.evaluate((node) => {
    node.scrollIntoView({ block: 'center', behavior: 'smooth' });
    node.animate(
      [
        { boxShadow: '0 0 0 0 rgba(96,165,250,0)' },
        { boxShadow: '0 0 0 8px rgba(96,165,250,0.35)' },
        { boxShadow: '0 0 0 0 rgba(96,165,250,0)' },
      ],
      { duration: 900, easing: 'ease-out' },
    );
  });
  // Deixa a rolagem suave terminar antes da próxima ação.
  await page.waitForTimeout(380);
}

async function clicar(page: Page, alvo: Locator, pausaDepois = 350) {
  await focar(page, alvo);
  await alvo.click();
  await page.waitForTimeout(pausaDepois);
}

async function digitar(page: Page, alvo: Locator, texto: string) {
  await focar(page, alvo);
  await alvo.click();
  await alvo.pressSequentially(texto, { delay: RITMO.digitacao });
  await page.waitForTimeout(250);
}

/** Campos de data e de número são preenchidos de uma vez; digitar não funciona bem neles. */
async function preencher(page: Page, alvo: Locator, valor: string) {
  await focar(page, alvo);
  await alvo.fill(valor);
  await page.waitForTimeout(350);
}

async function escolher(page: Page, alvo: Locator, opcao: string | { label: string }) {
  await focar(page, alvo);
  await alvo.selectOption(opcao);
  await page.waitForTimeout(450);
}

function linkDoMenu(page: Page, nome: string) {
  return page.locator('.sidebar__nav a').filter({ hasText: nome });
}

function tituloDaLoja(page: Page) {
  return page.getByTestId('catalog-title');
}

test('cadastro de cliente no admin: novo usuário, endereço e login com a conta criada', async ({
  page,
}) => {
  await test.step('1. Login do administrador', async () => {
    await page.goto('/login');
    await etapa(page, 1, 'Login com a conta administrativa');
    await pausa(page, 700);

    await digitar(page, page.getByTestId('login-email'), ADMIN.email);
    await digitar(page, page.getByTestId('login-password'), ADMIN.senha);
    await clicar(page, page.getByTestId('login-submit'));

    await expect(page.getByTestId('admin-nav-clients')).toBeVisible();
    await pausa(page, 900);
  });

  await test.step('2. Área de clientes', async () => {
    await etapa(page, 2, 'Abertura da área de clientes');

    await clicar(page, page.getByTestId('admin-nav-clients'));
    await expect(page.getByRole('heading', { name: 'Clientes', exact: true })).toBeVisible();
    await expect(page.getByTestId('new-client-link')).toBeVisible();
    await pausa(page, 1000);

    await clicar(page, page.getByTestId('new-client-link'));
    await expect(page.getByRole('heading', { name: 'Novo cliente' })).toBeVisible();
    await pausa(page, 700);
  });

  await test.step('3. Dados pessoais', async () => {
    await etapa(page, 3, 'Dados pessoais do novo cliente');

    await digitar(page, page.getByTestId('client-name'), NOVO_CLIENTE.nome);
    await digitar(page, page.getByTestId('client-email'), NOVO_CLIENTE.email);
    await digitar(page, page.getByTestId('client-cpf'), NOVO_CLIENTE.cpf);
    await escolher(page, page.getByTestId('client-gender'), NOVO_CLIENTE.genero);
    await preencher(page, page.getByTestId('client-birthdate'), NOVO_CLIENTE.nascimento);
    await pausa(page, 900);
  });

  await test.step('4. Contato e ranking', async () => {
    await etapa(page, 4, 'Telefone e ranking');

    await digitar(page, page.getByTestId('client-phonearea'), NOVO_CLIENTE.ddd);
    await digitar(page, page.getByTestId('client-phonenumber'), NOVO_CLIENTE.telefone);
    await preencher(page, page.getByTestId('client-ranking'), NOVO_CLIENTE.ranking);
    await pausa(page, 800);
  });

  await test.step('5. Senha de acesso', async () => {
    await etapa(page, 5, 'Senha de acesso do cliente');

    await digitar(page, page.getByTestId('client-password'), NOVO_CLIENTE.senha);
    await digitar(page, page.getByTestId('client-password-confirm'), NOVO_CLIENTE.senha);
    await pausa(page, 900);
  });

  await test.step('6. Endereço residencial', async () => {
    await etapa(page, 6, 'Endereço residencial do cliente');

    await escolher(page, page.locator('#residential-residence'), NOVO_CLIENTE.residencia);
    await escolher(page, page.locator('#residential-streettype'), NOVO_CLIENTE.logradouroTipo);
    await digitar(page, page.locator('#residential-street'), NOVO_CLIENTE.logradouro);
    await digitar(page, page.locator('#residential-number'), NOVO_CLIENTE.numero);
    await digitar(page, page.locator('#residential-neighborhood'), NOVO_CLIENTE.bairro);
    await digitar(page, page.locator('#residential-zip'), NOVO_CLIENTE.cep);
    await digitar(page, page.locator('#residential-city'), NOVO_CLIENTE.cidade);
    await escolher(page, page.locator('#residential-state'), NOVO_CLIENTE.estado);
    await digitar(page, page.locator('#residential-notes'), NOVO_CLIENTE.observacoes);

    // Cobrança e entrega reaproveitam o endereço residencial (opções já marcadas).
    await expect(page.getByTestId('billing-same')).toBeChecked();
    await expect(page.getByTestId('delivery-same')).toBeChecked();
    await expect(
      page.getByText('Usando o endereço residencial informado acima.'),
    ).toHaveCount(2);
    await pausa(page, 1200);
  });

  await test.step('7. Cadastro concluído', async () => {
    await etapa(page, 7, 'Cadastro concluído');

    await clicar(page, page.getByTestId('client-submit'));

    const aviso = page.getByTestId('client-notice');
    await expect(aviso).toContainText('cadastrado com sucesso');
    await expect(page.getByTestId('client-detail-name')).toContainText(NOVO_CLIENTE.nome);

    const codigo = (await aviso.innerText()).match(/CLI-\d{4}/)?.[0];
    expect(codigo, 'código do cliente gerado pelo sistema').toMatch(/^CLI-\d{4}$/);

    await focar(page, aviso);
    await pausa(page, 2500);
  });

  await test.step('8. Saída do administrador', async () => {
    await etapa(page, 8, 'Saída da conta administrativa');

    await clicar(page, page.getByRole('button', { name: 'Sair', exact: true }));
    await expect(page.getByTestId('login-email')).toBeVisible();
    await pausa(page, 900);
  });

  await test.step('9. Login com o novo cliente', async () => {
    await etapa(page, 9, 'Login com o cliente recém-cadastrado');

    await digitar(page, page.getByTestId('login-email'), NOVO_CLIENTE.email);
    await digitar(page, page.getByTestId('login-password'), NOVO_CLIENTE.senha);
    await clicar(page, page.getByTestId('login-submit'));

    await expect(tituloDaLoja(page)).toBeVisible();
    await expect(page.locator('.user-chip')).toContainText(NOVO_CLIENTE.nome);
    await expect(page.getByTestId('admin-nav-clients')).toHaveCount(0);
    await pausa(page, 1300);
  });

  await test.step('10. Conta criada', async () => {
    await etapa(page, 10, 'Dados da conta do novo cliente');

    await clicar(page, linkDoMenu(page, 'Perfil'));
    await expect(page.getByRole('heading', { name: 'Meu perfil' })).toBeVisible();

    const dados = page.locator('.admin-definition-list');
    await expect(dados).toContainText(NOVO_CLIENTE.nome);
    await expect(dados).toContainText(NOVO_CLIENTE.email);
    await expect(dados).toContainText('714.258.369-09');
    await expect(dados).toContainText(NOVO_CLIENTE.genero);

    const enderecos = page.getByTestId('profile-address');
    await expect(enderecos).toHaveCount(3);
    await expect(enderecos.filter({ hasText: 'Avenida Paulista, 1000' })).toHaveCount(3);

    await focar(page, dados);
    await pausa(page, 3000);
  });
});
