import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Fluxo de troca de itens — roteiro de apresentação.
 *
 * Demonstra somente a troca: usa um pedido ENTREGUE que já existe no seed
 * (Ana Paula Souza) e não refaz a compra.
 *
 * O que o público acompanha:
 *   1. login da cliente Ana;
 *   2. abertura do pedido entregue com The Last of Us Part II;
 *   3. solicitação da troca de 1 unidade, com motivo;
 *   4. administrador autoriza a troca;
 *   5. cliente marca o item como enviado;
 *   6. administrador confirma o recebimento, devolve a unidade ao estoque e
 *      o sistema gera o cupom de troca de R$ 199,90 (1 × R$ 199,90);
 *   7. cliente vê o cupom gerado na tela do pedido e no perfil.
 *
 * O pedido não é fixado no roteiro: ele é localizado pela tela (primeiro
 * pedido ENTREGUE com esse jogo), então o roteiro continua válido mesmo que
 * a numeração do seed mude. O banco é recriado por `npm run test:troca`
 * antes de cada execução.
 *
 * Ritmo: igual aos outros roteiros — janela visível com slowMo de 1,3 s, cada
 * campo trazido ao centro da tela, destaque rápido e digitação caractere por
 * caractere. Os tempos podem ser ajustados por variáveis de ambiente:
 *   DEMO_DIGITACAO=55   ms por caractere
 *   DEMO_LEITURA=1400   pausa de leitura após cada bloco
 *   DEMO_HUD=0          esconde a faixa com o nome do passo
 *
 * Dados fixos do seed:
 *   admin:   admin@demo.com / Admin@123
 *   cliente: ana.souza@demo.com / Senha@123
 *
 * Para repetir com dados limpos: npm run test:troca
 */

const ADMIN = { email: 'admin@demo.com', senha: 'Admin@123' };
const CLIENTE = { email: 'ana.souza@demo.com', senha: 'Senha@123', nome: 'Ana Paula Souza' };

const JOGO = 'The Last of Us Part II';
const MOTIVO = 'Caixa danificada e disco arranhado';
const CUPOM = 'R$ 199,90'; // 1 unidade de R$ 199,90

const TOTAL_PASSOS = 7;

const RITMO = {
  digitacao: Number(process.env.DEMO_DIGITACAO ?? 55),
  leitura: Number(process.env.DEMO_LEITURA ?? 1400),
  hud: process.env.DEMO_HUD !== '0',
};

// Três sessões da cliente e duas do administrador. O tempo padrão das
// demonstrações (6 min) não cobre a ida e volta completa.
test.setTimeout(600_000);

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

async function preencher(page: Page, alvo: Locator, valor: string) {
  await focar(page, alvo);
  await alvo.fill(valor);
  await page.waitForTimeout(350);
}

function linkDoMenu(page: Page, nome: string) {
  return page.locator('.sidebar__nav a').filter({ hasText: nome });
}

async function entrar(page: Page, credenciais: { email: string; senha: string }, admin: boolean) {
  await page.goto('/login');
  await pausa(page, 600);
  await digitar(page, page.getByTestId('login-email'), credenciais.email);
  await digitar(page, page.getByTestId('login-password'), credenciais.senha);
  await clicar(page, page.getByTestId('login-submit'));

  if (admin) {
    await expect(page.getByTestId('admin-nav-clients')).toBeVisible();
  } else {
    await expect(page.getByTestId('catalog-title')).toBeVisible();
  }
  await pausa(page, 800);
}

async function sair(page: Page) {
  await clicar(page, page.getByRole('button', { name: 'Sair', exact: true }));
  await expect(page.getByTestId('login-email')).toBeVisible();
  await pausa(page, 600);
}

function itemDoPedido(page: Page) {
  return page.getByTestId('order-item').filter({ hasText: JOGO });
}

function itemDoPedidoNoAdmin(page: Page) {
  return page.getByTestId('admin-order-item').filter({ hasText: JOGO });
}

/** Abre o pedido pelo número na área da cliente. */
async function abrirPedidoDoCliente(page: Page, numero: string) {
  await clicar(page, linkDoMenu(page, 'Meus pedidos'));
  await expect(page.getByRole('heading', { name: 'Meus pedidos' })).toBeVisible();

  const linha = page.getByTestId('order-row').filter({ hasText: numero });
  await expect(linha).toHaveCount(1);
  await clicar(page, linha);
  await expect(page.getByTestId('order-number')).toHaveText(numero);
  await pausa(page, 700);
}

/** Abre o pedido pelo número na aba de pedidos do administrador. */
async function abrirPedidoNoAdmin(page: Page, numero: string) {
  await clicar(page, page.getByTestId('admin-nav-orders'));
  await expect(page.getByRole('heading', { name: 'Pedidos' })).toBeVisible();

  await preencher(page, page.getByTestId('admin-order-search'), numero);
  await expect(page.getByTestId('admin-orders-count')).toHaveText('1 pedido(s) encontrado(s)');

  const linha = page.getByTestId('admin-order-row').filter({ hasText: numero });
  await expect(linha).toHaveCount(1);
  await clicar(page, linha.getByTestId('admin-order-open'));
  await expect(page.getByTestId('admin-order-detail-number')).toHaveText(numero);
  await pausa(page, 700);
}

test('fluxo de troca de itens: solicitação, autorização, envio, recebimento e cupom gerado', async ({
  page,
}) => {
  let numeroDoPedido = '';

  await test.step('1. Login da cliente', async () => {
    await etapa(page, 1, 'Login com a cliente Ana Paula Souza');
    await entrar(page, CLIENTE, false);
    await expect(page.locator('.user-chip')).toContainText(CLIENTE.nome);
  });

  await test.step('2. Pedido entregue', async () => {
    await etapa(page, 2, 'Abrir o pedido entregue com o jogo');

    await clicar(page, linkDoMenu(page, 'Meus pedidos'));
    await expect(page.getByRole('heading', { name: 'Meus pedidos' })).toBeVisible();

    // Primeiro pedido (mais recente) entregue com o jogo — o número não fica
    // fixo no roteiro.
    const linha = page
      .getByTestId('order-row')
      .filter({ hasText: JOGO })
      .filter({ hasText: 'ENTREGUE' })
      .first();
    await expect(linha).toBeVisible();
    await clicar(page, linha);

    numeroDoPedido = (await page.getByTestId('order-number').innerText()).trim();
    expect(numeroDoPedido).toMatch(/^PED-\d{4}-\d{4}$/);
    await expect(page.getByText('ENTREGUE').first()).toBeVisible();
    await pausa(page, 1500);
  });

  await test.step('3. Cliente solicita a troca', async () => {
    await etapa(page, 3, 'Cliente pede a troca de 1 unidade');

    const item = itemDoPedido(page);
    await clicar(page, item.getByTestId('exchange-request'));
    await expect(item.getByTestId('exchange-reason')).toBeVisible();
    await digitar(page, item.getByTestId('exchange-reason'), MOTIVO);
    await pausa(page, 900);

    await clicar(page, item.getByTestId('exchange-request-confirm'));
    await expect(page.getByTestId('order-action-notice')).toContainText('Troca solicitada');
    await expect(item).toContainText('1 de 1 unidade(s)');
    await expect(item).toContainText('TROCA SOLICITADA');
    await pausa(page, 1800);

    await sair(page);
  });

  await test.step('4. Administrador autoriza', async () => {
    await etapa(page, 4, 'Administrador autoriza a troca');

    await entrar(page, ADMIN, true);
    await abrirPedidoNoAdmin(page, numeroDoPedido);

    const item = itemDoPedidoNoAdmin(page);
    await expect(item).toContainText('TROCA SOLICITADA');
    await clicar(page, item.getByTestId('admin-exchange-authorize'));
    await expect(page.getByTestId('admin-order-notice')).toContainText('Troca autorizada');
    await pausa(page, 1800);

    await sair(page);
  });

  await test.step('5. Cliente envia o item', async () => {
    await etapa(page, 5, 'Cliente marca o item como enviado');

    await entrar(page, CLIENTE, false);
    await abrirPedidoDoCliente(page, numeroDoPedido);

    const item = itemDoPedido(page);
    await clicar(page, item.getByTestId('exchange-send'));
    await expect(page.getByTestId('order-action-notice')).toContainText('marcado como enviado');
    await expect(item).toContainText('ITEM ENVIADO');
    await pausa(page, 1500);

    await sair(page);
  });

  await test.step('6. Recebimento e cupom gerado', async () => {
    await etapa(page, 6, 'Admin recebe, repõe o estoque e gera o cupom');

    await entrar(page, ADMIN, true);
    await abrirPedidoNoAdmin(page, numeroDoPedido);

    const item = itemDoPedidoNoAdmin(page);
    await clicar(page, item.getByTestId('admin-exchange-receive'));
    await expect(item.getByTestId('admin-exchange-restock')).toBeChecked();
    await pausa(page, 1000);

    await clicar(page, item.getByTestId('admin-exchange-confirm-receipt'));
    const aviso = page.getByTestId('admin-order-notice');
    await expect(aviso).toContainText('itens devolvidos ao estoque');
    await expect(aviso).toContainText(`Cupom de troca de ${CUPOM} gerado para o cliente`);
    await expect(item).toContainText('Estoque reposto');
    await focar(page, aviso);
    await pausa(page, 2800);

    await sair(page);
  });

  await test.step('7. Cupom de troca no pedido e no perfil', async () => {
    await etapa(page, 7, 'Cliente vê o cupom de troca gerado');

    await entrar(page, CLIENTE, false);
    await abrirPedidoDoCliente(page, numeroDoPedido);

    // A tela do pedido mostra o cupom recém-gerado no próprio item.
    const item = itemDoPedido(page);
    await expect(item).toContainText('ITEM RECEBIDO');
    const dica = item.getByTestId('exchange-coupon-hint');
    await expect(dica).toContainText(CUPOM);
    await focar(page, dica);
    await pausa(page, 2500);

    // E fica disponível na área de cupons do perfil, com o código gerado.
    await clicar(page, linkDoMenu(page, 'Perfil'));
    await expect(page.getByRole('heading', { name: 'Meu perfil' })).toBeVisible();

    const cupom = page
      .getByTestId('profile-coupon')
      .filter({ hasText: `TROCA-${numeroDoPedido}` });
    await expect(cupom).toHaveCount(1);
    await expect(cupom).toContainText(CUPOM);
    await focar(page, cupom);
    await pausa(page, 3500);
  });
});
