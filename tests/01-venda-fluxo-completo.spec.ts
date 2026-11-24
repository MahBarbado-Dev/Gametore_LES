import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Fluxo completo de venda — roteiro de apresentação.
 *
 * O que o público acompanha:
 *   1. login do cliente de demonstração;
 *   2. escolha do jogo no catálogo;
 *   3. carrinho e abertura do checkout;
 *   4. cadastro de um novo endereço de entrega (Recife/PE);
 *   5. aplicação de um cupom promocional válido (PROMO10);
 *   6. pagamento com um cartão do perfil + um cartão novo (dividido em partes iguais);
 *   7. primeira compra finalizada;
 *   8. segunda compra usando apenas dados já salvos;
 *   9. terceira compra usando o endereço e o cartão cadastrados na primeira;
 *  10. conferência das três compras em "Meus pedidos".
 *
 * Ritmo: a configuração já roda em janela visível com slowMo de 1,3 s. Além
 * disso, cada campo é trazido ao centro da tela com rolagem suave, recebe um
 * destaque e é digitado caractere por caractere. Os tempos podem ser ajustados
 * por variáveis de ambiente:
 *   DEMO_DIGITACAO=55   ms por caractere
 *   DEMO_LEITURA=1400   pausa de leitura após cada bloco
 *   DEMO_HUD=0          esconde a faixa com o nome do passo
 *
 * Por que endereço e cupom vêm antes dos cartões: o checkout divide o valor
 * entre os cartões no momento em que cada um é adicionado. Escolhendo o
 * endereço e o cupom primeiro, a divisão já nasce com o frete e o desconto
 * corretos e o botão "Finalizar compra" fica liberado.
 *
 * Valores esperados com o seed:
 *   compra 1: Sea of Thieves 99,90 + frete PE 21,40 − cupom 10,00 = 111,30
 *   compra 2: Ori and the Will of the Wisps 79,90 + frete SP 12,40 = 92,30
 *   compra 3: Hollow Knight 34,90 + frete PE 21,40 = 56,30
 *
 * Para repetir com dados limpos: npm run test:venda
 */

const CLIENTE = { email: 'cliente@demo.com', senha: 'Senha@123' };
const TOTAL_PASSOS = 10;

const RITMO = {
  digitacao: Number(process.env.DEMO_DIGITACAO ?? 55),
  leitura: Number(process.env.DEMO_LEITURA ?? 1400),
  hud: process.env.DEMO_HUD !== '0',
};

type Compra = {
  codigo: string;
  titulo: string;
  subtotal: string;
  endereco: string;
  frete: string;
  cartao: string;
  total: string;
};

type PedidoCriado = { numero: string; titulo: string; total: string };

// O tamanho da janela vem da configuração de execução. `npm run test:venda`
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

async function escolher(page: Page, alvo: Locator, opcao: string | { label: string }) {
  await focar(page, alvo);
  await alvo.selectOption(opcao);
  await page.waitForTimeout(450);
}

/** Opção de endereço pelo nome exibido em negrito (Casa, Trabalho, Novo endereço...). */
function opcaoEndereco(page: Page, rotulo: string) {
  return page.getByTestId('address-option').filter({
    has: page.locator('strong', { hasText: new RegExp(`^${rotulo}$`) }),
  });
}

function linhaDeCheckbox(page: Page, texto: string) {
  return page.locator('label.check').filter({ hasText: texto });
}

function tituloDaLoja(page: Page) {
  return page.getByTestId('catalog-title');
}

function linkDoMenu(page: Page, nome: string) {
  return page.locator('.sidebar__nav a').filter({ hasText: nome });
}

async function adicionarAoCarrinho(page: Page, compra: Compra) {
  await expect(tituloDaLoja(page)).toBeVisible();
  const card = page.getByTestId(`product-${compra.codigo}`);
  await expect(card).toBeVisible();
  await focar(page, card);
  await pausa(page, 700);
  await clicar(page, card.getByTestId('add-to-cart'));
  await expect(page.getByTestId('toast')).toContainText('adicionado ao carrinho');
  await pausa(page, 900);
}

async function abrirCarrinho(page: Page, compra: Compra) {
  await clicar(page, page.getByTestId('cart-link'));
  await expect(page.getByTestId('cart-item').filter({ hasText: compra.titulo })).toHaveCount(1);
  await expect(page.getByTestId('cart-subtotal')).toHaveText(compra.subtotal);
  await pausa(page, 900);
}

async function irParaCheckout(page: Page) {
  await clicar(page, page.getByTestId('go-checkout'));
  await expect(page.getByRole('heading', { name: 'Finalizar compra' })).toBeVisible();
  await pausa(page, 700);
}

/** Finaliza e devolve o número do pedido criado. */
async function finalizar(page: Page, total: string): Promise<string> {
  await expect(page.getByTestId('payment-missing')).toHaveText('Valor completo');
  await expect(page.getByTestId('checkout-remaining')).toHaveText(total);
  await pausa(page, 900);

  await clicar(page, page.getByTestId('finalize-order'));
  await expect(page.getByTestId('order-success')).toBeVisible();
  await expect(page.getByTestId('order-total')).toHaveText(total);
  const numero = (await page.getByTestId('order-number').innerText()).trim();
  expect(numero).toMatch(/^PED-\d{4}-\d{4}$/);
  await pausa(page, RITMO.leitura + 800);
  return numero;
}

/** Compras 2 e 3: tudo que já está no perfil, sem cadastrar nada novo. */
async function comprarComDadosSalvos(
  page: Page,
  passo: number,
  tituloPasso: string,
  compra: Compra,
): Promise<string> {
  await etapa(page, passo, tituloPasso);

  await clicar(page, linkDoMenu(page, 'Página inicial'));
  await adicionarAoCarrinho(page, compra);
  await abrirCarrinho(page, compra);
  await irParaCheckout(page);

  await clicar(page, opcaoEndereco(page, compra.endereco));
  await expect(page.getByTestId('checkout-shipping')).toHaveText(compra.frete);
  await expect(page.getByTestId('checkout-remaining')).toHaveText(compra.total);

  await clicar(page, page.getByTestId(`use-card-${compra.cartao}`));
  await pausa(page, 600);

  return finalizar(page, compra.total);
}

test('fluxo completo de venda: login, novo endereço, cupom, dois cartões e mais duas compras', async ({
  page,
}) => {
  const pedidos: PedidoCriado[] = [];

  await test.step('1. Login do cliente', async () => {
    await page.goto('/login');
    await etapa(page, 1, 'Login com a conta de demonstração');
    await pausa(page, 700);

    await digitar(page, page.getByTestId('login-email'), CLIENTE.email);
    await digitar(page, page.getByTestId('login-password'), CLIENTE.senha);
    await clicar(page, page.getByTestId('login-submit'));

    await expect(tituloDaLoja(page)).toBeVisible();
    await pausa(page, 900);
  });

  await test.step('2. Escolha do jogo', async () => {
    await etapa(page, 2, 'Escolha do jogo no catálogo');
    const card = page.getByTestId('product-XB005');
    await expect(card).toBeVisible();
    await focar(page, card);
    await pausa(page, 900);

    await clicar(page, card.getByTestId('add-to-cart'));
    await expect(page.getByTestId('toast')).toContainText('adicionado ao carrinho');
    await pausa(page, 1200);
  });

  await test.step('3. Carrinho e checkout', async () => {
    await etapa(page, 3, 'Carrinho e início do checkout');
    await clicar(page, page.getByTestId('cart-link'));

    const item = page.getByTestId('cart-item').filter({ hasText: 'Sea of Thieves' });
    await expect(item).toHaveCount(1);
    await expect(page.getByTestId('cart-subtotal')).toHaveText('R$ 99,90');
    await focar(page, item);
    await pausa(page, 1200);

    await clicar(page, page.getByTestId('go-checkout'));
    await expect(page.getByRole('heading', { name: 'Finalizar compra' })).toBeVisible();
    await pausa(page, 700);
  });

  await test.step('4. Novo endereço de entrega', async () => {
    await etapa(page, 4, 'Cadastro de um novo endereço de entrega');

    await clicar(page, opcaoEndereco(page, 'Novo endereço'));
    await expect(page.getByTestId('address-street')).toBeVisible();

    await digitar(page, page.getByTestId('address-street'), 'Rua da Aurora');
    await digitar(page, page.getByTestId('address-number'), '325');
    await digitar(page, page.getByTestId('address-neighborhood'), 'Boa Vista');
    await digitar(page, page.getByTestId('address-zip'), '50030-230');
    await digitar(page, page.getByTestId('address-city'), 'Recife');
    await escolher(page, page.getByTestId('address-state'), 'PE');
    await digitar(page, page.getByTestId('address-notes'), 'Portão azul, falar com a portaria');

    // O frete é recalculado assim que o estado muda para Pernambuco.
    await expect(page.getByTestId('checkout-shipping')).toHaveText('R$ 21,40');
    await pausa(page, 700);

    await clicar(page, linhaDeCheckbox(page, 'Incorporar este endereço ao meu perfil'));
    await digitar(page, page.getByTestId('address-label'), 'Casa dos pais');
    await pausa(page, 900);
  });

  await test.step('5. Cupom de desconto', async () => {
    await etapa(page, 5, 'Aplicação de um cupom promocional válido');

    const cupom = page.locator('label.coupon').filter({ hasText: 'PROMO10' });
    await clicar(page, cupom);
    await expect(page.getByTestId('checkout-coupons')).toContainText('10,00');
    await expect(page.getByTestId('checkout-remaining')).toHaveText('R$ 111,30');
    await pausa(page, 1200);
  });

  await test.step('6. Cartão do perfil e cartão novo', async () => {
    await etapa(page, 6, 'Pagamento com cartão do perfil e cartão novo');

    await clicar(page, page.getByTestId('use-card-4242'));
    await expect(page.getByTestId('card-amount')).toHaveCount(1);
    await pausa(page, 900);

    await digitar(page, page.getByTestId('new-card-number'), '2223 0031 2200 3222');
    await digitar(page, page.getByTestId('new-card-name'), 'Cliente Demo');
    await escolher(page, page.getByTestId('new-card-brand'), { label: 'Mastercard' });
    await digitar(page, page.getByTestId('new-card-cvv'), '123');
    await digitar(page, page.getByLabel('Nome do cartão (opcional)'), 'Cartão virtual');
    await clicar(page, linhaDeCheckbox(page, 'Incorporar este cartão ao meu perfil'));
    await pausa(page, 500);

    await clicar(page, page.getByTestId('add-new-card'));

    // O checkout divide o valor restante igualmente entre os dois cartões.
    const valores = page.getByTestId('card-amount');
    await expect(valores).toHaveCount(2);
    await expect(valores.nth(0)).toHaveValue('55,65');
    await expect(valores.nth(1)).toHaveValue('55,65');
    await expect(page.getByTestId('payment-allocated')).toHaveText('R$ 111,30');

    await focar(page, page.getByTestId('payment-balance'));
    await pausa(page, 1500);
  });

  await test.step('7. Primeira compra finalizada', async () => {
    await etapa(page, 7, 'Primeira compra finalizada');
    const numero = await finalizar(page, 'R$ 111,30');
    pedidos.push({ numero, titulo: 'Sea of Thieves', total: 'R$ 111,30' });
    await pausa(page, 600);
  });

  await test.step('8. Segunda compra com dados salvos', async () => {
    const numero = await comprarComDadosSalvos(page, 8, 'Segunda compra com dados já salvos', {
      codigo: 'XB006',
      titulo: 'Ori and the Will of the Wisps',
      subtotal: 'R$ 79,90',
      endereco: 'Casa',
      frete: 'R$ 12,40',
      cartao: '4242',
      total: 'R$ 92,30',
    });
    pedidos.push({ numero, titulo: 'Ori and the Will of the Wisps', total: 'R$ 92,30' });
  });

  await test.step('9. Terceira compra com dados salvos', async () => {
    const numero = await comprarComDadosSalvos(page, 9, 'Terceira compra com dados já salvos', {
      codigo: 'NS008',
      titulo: 'Hollow Knight',
      subtotal: 'R$ 34,90',
      endereco: 'Casa dos pais',
      frete: 'R$ 21,40',
      cartao: '3222',
      total: 'R$ 56,30',
    });
    pedidos.push({ numero, titulo: 'Hollow Knight', total: 'R$ 56,30' });
  });

  await test.step('10. Pedidos na conta', async () => {
    await etapa(page, 10, 'Pedidos criados na conta');

    await clicar(page, linkDoMenu(page, 'Meus pedidos'));
    await expect(page.getByRole('heading', { name: 'Meus pedidos' })).toBeVisible();

    // A lista vem da compra mais recente para a mais antiga.
    const linhas = page.getByTestId('order-row');
    for (let indice = 0; indice < pedidos.length; indice += 1) {
      const pedido = pedidos[pedidos.length - 1 - indice];
      await expect(linhas.nth(indice)).toContainText(pedido.numero);
      await expect(linhas.nth(indice)).toContainText(pedido.titulo);
      await expect(linhas.nth(indice)).toContainText('EM ABERTO');
      await expect(linhas.nth(indice)).toContainText(pedido.total);
    }

    await focar(page, linhas.first());
    await pausa(page, 3000);
  });
});
