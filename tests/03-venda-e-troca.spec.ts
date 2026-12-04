import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Fluxo completo de venda e troca — roteiro de apresentação.
 *
 * O que o público acompanha:
 *   1. login do administrador;
 *   2. cadastro de um cliente novo (dados pessoais, contato, senha e endereço);
 *   3. emissão de um cupom de troca de R$ 150,00 para esse cliente
 *      (é assim que o cupom usado na primeira compra passa a existir);
 *   4. login com o cliente recém-criado;
 *   5. alteração do endereço de entrega e comprovação de que foi gravado;
 *   6. cadastro de três cartões de crédito no perfil;
 *   7. montagem do carrinho com 5 jogos diferentes (9 itens: 4/2/1/1/1);
 *   8. checkout com o endereço e o frete calculados;
 *   9. tentativa de pagar R$ 5,00 em um dos cartões — o sistema recusa;
 *  10. aplicação do cupom de troca e nova tentativa com R$ 5,00 — recusa de novo;
 *  11. ajuste dos três cartões e finalização;
 *  12. número do pedido apresentado ao cliente;
 *  13. administrador confirma pagamento, despacha e confirma a entrega;
 *  14. cliente solicita a troca parcial de 2 das 4 unidades do item A;
 *  15. administrador autoriza a troca;
 *  16. cliente marca o item como enviado;
 *  17. administrador recebe, devolve as 2 unidades ao estoque e o sistema
 *      gera o cupom de troca de R$ 199,80 (2 × R$ 99,90);
 *  18. administrador processa a troca;
 *  19. cliente confere o cupom novo no perfil.
 *
 * Sobre os passos 9 e 10: a regra (RN0034) é sempre a mesma — cada cartão
 * precisa de pelo menos R$ 10,00, com ou sem cupom. O roteiro mostra a recusa
 * duas vezes, antes e depois de aplicar o cupom de troca de R$ 150,00, para
 * deixar claro que o cupom não torna aceitável um cartão de R$ 5,00.
 *
 * Ritmo: igual aos outros roteiros — janela visível com slowMo de 1,3 s, cada
 * campo trazido ao centro da tela, destaque rápido e digitação caractere por
 * caractere. Os tempos podem ser ajustados por variáveis de ambiente:
 *   DEMO_DIGITACAO=55   ms por caractere
 *   DEMO_LEITURA=1400   pausa de leitura após cada bloco
 *   DEMO_HUD=0          esconde a faixa com o nome do passo
 *
 * Dados fixos (o banco é recriado por `npm run test:venda-troca`):
 *   admin:  admin@demo.com / Admin@123
 *   cliente: renata.alves@demo.com / Renata@123
 *   CPF válido de teste: 083.016.613-05 (não usado no seed)
 *
 * Para repetir com dados limpos: npm run test:venda-troca
 */

const ADMIN = { email: 'admin@demo.com', senha: 'Admin@123' };

const CLIENTE = {
  nome: 'Renata Alves',
  email: 'renata.alves@demo.com',
  cpf: '083.016.613-05',
  genero: 'Feminino',
  nascimento: '1992-08-20',
  ddd: '11',
  telefone: '988887777',
  senha: 'Renata@123',
  residencia: 'Apartamento',
  logradouroTipo: 'Avenida',
  logradouro: 'Paulista',
  numero: '1500',
  bairro: 'Bela Vista',
  cep: '01310-100',
  cidade: 'São Paulo',
  estado: 'SP',
  observacoes: 'Apto 302',
};

const TOTAL_PASSOS = 19;

// Valores esperados com o seed (produtos e frete Sudeste).
const CARRINHO = [
  { codigo: 'XB005', titulo: 'Sea of Thieves', quantidade: 4, unitario: 'R$ 99,90', total: 'R$ 399,60' },
  { codigo: 'XB006', titulo: 'Ori and the Will of the Wisps', quantidade: 2, unitario: 'R$ 79,90', total: 'R$ 159,80' },
  { codigo: 'NS008', titulo: 'Hollow Knight', quantidade: 1, unitario: 'R$ 34,90', total: 'R$ 34,90' },
  { codigo: 'XB007', titulo: 'Hi-Fi Rush', quantidade: 1, unitario: 'R$ 129,90', total: 'R$ 129,90' },
  { codigo: 'XB008', titulo: 'Grounded', quantidade: 1, unitario: 'R$ 89,90', total: 'R$ 89,90' },
];

const SUBTOTAL = 'R$ 814,10';
const FRETE = 'R$ 32,40'; // Sudeste: R$ 9,90 + R$ 2,50 por item × 9 itens
const TOTAL = 'R$ 846,50';
const CUPOM = 'R$ 150,00';
const RESTANTE = 'R$ 696,50';
// Cartão de R$ 5,00 com os outros fechando a conta: soma R$ 846,50 sem cupom e
// R$ 696,50 com o cupom de R$ 150,00 aplicado.
const CARTAO_ABAIXO_DO_MINIMO = ['5,00', '420,75', '420,75'];
const CARTAO_ABAIXO_DO_MINIMO_COM_CUPOM = ['5,00', '345,75', '345,75'];
const CUPOM_DA_TROCA = 'R$ 199,80'; // 2 unidades de Sea of Thieves × R$ 99,90

const RITMO = {
  digitacao: Number(process.env.DEMO_DIGITACAO ?? 55),
  leitura: Number(process.env.DEMO_LEITURA ?? 1400),
  hud: process.env.DEMO_HUD !== '0',
};

// Quatro sessões do administrador e quatro do cliente, todas pela interface. O
// tempo padrão das demonstrações (6 min) não cobre a ida e volta completa.
test.setTimeout(900_000);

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

/** Campos de data e de valor são preenchidos de uma vez; digitar não funciona bem neles. */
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

async function entrar(page: Page, credenciais: { email: string; senha: string }, admin: boolean) {
  await page.goto('/login');
  await pausa(page, 600);
  await digitar(page, page.getByTestId('login-email'), credenciais.email);
  await digitar(page, page.getByTestId('login-password'), credenciais.senha);
  await clicar(page, page.getByTestId('login-submit'));

  if (admin) {
    await expect(page.getByTestId('admin-nav-clients')).toBeVisible();
  } else {
    await expect(tituloDaLoja(page)).toBeVisible();
  }
  await pausa(page, 800);
}

async function sair(page: Page) {
  await clicar(page, page.getByRole('button', { name: 'Sair', exact: true }));
  await expect(page.getByTestId('login-email')).toBeVisible();
  await pausa(page, 600);
}

async function adicionarAoCarrinho(page: Page, item: (typeof CARRINHO)[number]) {
  await expect(tituloDaLoja(page)).toBeVisible();
  const card = page.getByTestId(`product-${item.codigo}`);
  await expect(card).toBeVisible();
  await focar(page, card);
  await pausa(page, 700);
  await clicar(page, card.getByTestId('add-to-cart'));
  await expect(page.getByTestId('toast')).toContainText('adicionado ao carrinho');
  await pausa(page, 900);
}

function linhaDoCarrinho(page: Page, titulo: string) {
  return page.getByTestId('cart-item').filter({ hasText: titulo });
}

async function ajustarQuantidade(page: Page, titulo: string, alvo: number) {
  const linha = linhaDoCarrinho(page, titulo);
  const quantidade = linha.getByTestId('cart-qty');

  let atual = Number((await quantidade.innerText()).trim());
  expect(atual, `quantidade inicial de ${titulo}`).toBe(1);
  while (atual < alvo) {
    await clicar(page, linha.getByTestId('cart-qty-plus'), 450);
    atual += 1;
    await expect(quantidade).toHaveText(String(atual));
  }
  await pausa(page, 500);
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

/** Abre o pedido na aba de pedidos do administrador. */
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

/** Abre o pedido na área do cliente. */
async function abrirPedidoDoCliente(page: Page, numero: string) {
  await clicar(page, linkDoMenu(page, 'Meus pedidos'));
  await expect(page.getByRole('heading', { name: 'Meus pedidos' })).toBeVisible();

  const linha = page.getByTestId('order-row').filter({ hasText: numero });
  await expect(linha).toHaveCount(1);
  await clicar(page, linha);
  await expect(page.getByTestId('order-number')).toHaveText(numero);
  await pausa(page, 700);
}

function itemDoPedido(page: Page, titulo: string) {
  return page.getByTestId('order-item').filter({ hasText: titulo });
}

function itemDoPedidoNoAdmin(page: Page, titulo: string) {
  return page.getByTestId('admin-order-item').filter({ hasText: titulo });
}

test('fluxo completo de venda e troca: cliente novo, três cartões, cupom de troca e devolução ao estoque', async ({
  page,
}) => {
  let cupomEmitido = '';
  let numeroDoPedido = '';

  await test.step('1. Login do administrador', async () => {
    await etapa(page, 1, 'Login com a conta administrativa');
    await entrar(page, ADMIN, true);
  });

  await test.step('2. Cadastro do cliente', async () => {
    await etapa(page, 2, 'Cadastro de um cliente novo');

    await clicar(page, page.getByTestId('admin-nav-clients'));
    await expect(page.getByRole('heading', { name: 'Clientes', exact: true })).toBeVisible();
    await clicar(page, page.getByTestId('new-client-link'));
    await expect(page.getByRole('heading', { name: 'Novo cliente' })).toBeVisible();

    await digitar(page, page.getByTestId('client-name'), CLIENTE.nome);
    await digitar(page, page.getByTestId('client-email'), CLIENTE.email);
    await digitar(page, page.getByTestId('client-cpf'), CLIENTE.cpf);
    await escolher(page, page.getByTestId('client-gender'), CLIENTE.genero);
    await preencher(page, page.getByTestId('client-birthdate'), CLIENTE.nascimento);

    await digitar(page, page.getByTestId('client-phonearea'), CLIENTE.ddd);
    await digitar(page, page.getByTestId('client-phonenumber'), CLIENTE.telefone);

    await digitar(page, page.getByTestId('client-password'), CLIENTE.senha);
    await digitar(page, page.getByTestId('client-password-confirm'), CLIENTE.senha);
    await pausa(page, 800);
  });

  await test.step('3. Endereço residencial', async () => {
    await etapa(page, 3, 'Endereço residencial do cliente');

    await escolher(page, page.locator('#residential-residence'), CLIENTE.residencia);
    await escolher(page, page.locator('#residential-streettype'), CLIENTE.logradouroTipo);
    await digitar(page, page.locator('#residential-street'), CLIENTE.logradouro);
    await digitar(page, page.locator('#residential-number'), CLIENTE.numero);
    await digitar(page, page.locator('#residential-neighborhood'), CLIENTE.bairro);
    await digitar(page, page.locator('#residential-zip'), CLIENTE.cep);
    await digitar(page, page.locator('#residential-city'), CLIENTE.cidade);
    await escolher(page, page.locator('#residential-state'), CLIENTE.estado);
    await digitar(page, page.locator('#residential-notes'), CLIENTE.observacoes);

    await expect(page.getByTestId('billing-same')).toBeChecked();
    await expect(page.getByTestId('delivery-same')).toBeChecked();
    await pausa(page, 900);

    await clicar(page, page.getByTestId('client-submit'));
    await expect(page.getByTestId('client-notice')).toContainText('cadastrado com sucesso');
    await expect(page.getByTestId('client-detail-name')).toContainText(CLIENTE.nome);
    await pausa(page, 1200);
  });

  await test.step('4. Cupom de troca emitido pelo admin', async () => {
    await etapa(page, 4, 'Cupom de troca de R$ 150,00 emitido pelo admin');

    await clicar(page, page.getByTestId('coupon-add'));
    await expect(page.getByTestId('coupon-form')).toBeVisible();
    await pausa(page, 600);

    // O cliente é novo: o cupom usado na primeira compra é emitido aqui, pelo
    // administrador, e fica vinculado ao cadastro dele.
    await digitar(page, page.getByTestId('coupon-value'), '150,00');
    await pausa(page, 700);
    await clicar(page, page.getByTestId('coupon-submit'));

    const aviso = page.getByTestId('client-notice');
    await expect(aviso).toContainText('emitido com sucesso');
    cupomEmitido = (await aviso.innerText()).match(/TROCA-[0-9A-F]{6}/)?.[0] ?? '';
    expect(cupomEmitido, 'código do cupom emitido').toMatch(/^TROCA-[0-9A-F]{6}$/);

    const lista = page.getByTestId('admin-coupon').filter({ hasText: cupomEmitido });
    await expect(lista).toContainText('R$ 150,00');
    await focar(page, lista);
    await pausa(page, 2200);

    await sair(page);
  });

  await test.step('5. Login do cliente', async () => {
    await etapa(page, 5, 'Login com o cliente recém-cadastrado');
    await entrar(page, { email: CLIENTE.email, senha: CLIENTE.senha }, false);
    await expect(page.locator('.user-chip')).toContainText(CLIENTE.nome);
  });

  await test.step('6. Alteração do endereço de entrega', async () => {
    await etapa(page, 6, 'Alteração do endereço de entrega');

    await clicar(page, linkDoMenu(page, 'Perfil'));
    await expect(page.getByRole('heading', { name: 'Meu perfil' })).toBeVisible();

    const entrega = page.getByTestId('profile-address').filter({ hasText: 'Entrega' });
    await expect(entrega).toHaveCount(1);
    await clicar(page, entrega.getByTestId('profile-address-edit'));
    await expect(page.getByTestId('profile-address-form')).toBeVisible();

    await preencher(page, page.locator('#profile-address-number'), '2000');
    await digitar(page, page.locator('#profile-address-notes'), 'Entrada pela portaria');
    await clicar(page, page.getByTestId('profile-address-save'));
    await expect(page.getByTestId('profile-notice')).toContainText('Endereço');
    await expect(entrega).toContainText('2000');
    await pausa(page, 1200);

    // Recarrega a página para comprovar que a alteração ficou gravada.
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Meu perfil' })).toBeVisible();
    await expect(
      page.getByTestId('profile-address').filter({ hasText: 'Entrega' }),
    ).toContainText('2000');
    await pausa(page, 1200);
  });

  await test.step('7. Três cartões no perfil', async () => {
    await etapa(page, 7, 'Cadastro de três cartões de crédito');

    const cartoes = [
      { bandeira: 'Visa', numero: '4111 1111 1111 1111', nome: 'RENATA ALVES', cvv: '123', rotulo: 'Cartão A' },
      { bandeira: 'Mastercard', numero: '5555 4444 3333 2222', nome: 'RENATA ALVES', cvv: '456', rotulo: 'Cartão B' },
      { bandeira: 'Elo', numero: '6362 9700 0000 9999', nome: 'RENATA ALVES', cvv: '789', rotulo: 'Cartão C' },
    ];

    for (const [indice, cartao] of cartoes.entries()) {
      await clicar(page, page.getByTestId('profile-card-add'));
      await expect(page.getByTestId('profile-card-form')).toBeVisible();

      await escolher(page, page.getByTestId('profile-card-brand'), { label: cartao.bandeira });
      await digitar(page, page.getByTestId('profile-card-number'), cartao.numero);
      await digitar(page, page.getByTestId('profile-card-printed-name'), cartao.nome);
      await digitar(page, page.getByTestId('profile-card-cvv'), cartao.cvv);
      await digitar(page, page.getByTestId('profile-card-label'), cartao.rotulo);
      await pausa(page, 500);

      await clicar(page, page.getByTestId('profile-card-save'));
      await expect(page.getByTestId('profile-card')).toHaveCount(indice + 1);
      await pausa(page, 700);
    }

    await expect(page.getByTestId('profile-card').first()).toContainText('Preferido');
    await pausa(page, 900);
  });

  await test.step('8. Montagem do carrinho', async () => {
    await etapa(page, 8, 'Cinco jogos diferentes no catálogo');

    await clicar(page, linkDoMenu(page, 'Página inicial'));
    await expect(tituloDaLoja(page)).toBeVisible();

    for (const item of CARRINHO) {
      await adicionarAoCarrinho(page, item);
    }
  });

  await test.step('9. Quantidades no carrinho', async () => {
    await etapa(page, 9, 'Nove itens no carrinho: 4/2/1/1/1');

    await clicar(page, page.getByTestId('cart-link'));
    await expect(page.getByRole('heading', { name: 'Carrinho' })).toBeVisible();

    for (const item of CARRINHO) {
      await ajustarQuantidade(page, item.titulo, item.quantidade);
    }

    for (const item of CARRINHO) {
      const linha = linhaDoCarrinho(page, item.titulo);
      await expect(linha.getByTestId('cart-qty')).toHaveText(String(item.quantidade));
      await expect(linha.getByTestId('cart-line-total')).toHaveText(item.total);
    }

    await expect(page.getByTestId('cart-subtotal')).toHaveText(SUBTOTAL);
    await pausa(page, 1500);
  });

  await test.step('10. Checkout com endereço e frete', async () => {
    await etapa(page, 10, 'Checkout: endereço de entrega e frete');

    await clicar(page, page.getByTestId('go-checkout'));
    await expect(page.getByRole('heading', { name: 'Finalizar compra' })).toBeVisible();
    await expect(page.getByTestId('checkout-shipping')).toHaveText(FRETE);
    await expect(page.getByTestId('checkout-total')).toHaveText(TOTAL);
    await pausa(page, 1000);
  });

  await test.step('11. Recusa do cartão abaixo de R$ 10,00', async () => {
    await etapa(page, 11, 'Recusa: cartão de R$ 5,00 sem cupom');

    await clicar(page, page.getByTestId('use-card-1111'));
    await clicar(page, page.getByTestId('use-card-2222'));
    await clicar(page, page.getByTestId('use-card-9999'));

    const valores = page.getByTestId('card-amount');
    await expect(valores).toHaveCount(3);

    // Sem cupom, a soma precisa fechar o pedido para o botão liberar; a recusa
    // do cartão de R$ 5,00 vem da API (RN0034).
    for (const [indice, valor] of CARTAO_ABAIXO_DO_MINIMO.entries()) {
      await preencher(page, valores.nth(indice), valor);
    }
    await expect(page.getByTestId('payment-allocated')).toHaveText(TOTAL);
    await expect(page.getByTestId('payment-missing')).toHaveText('Valor completo');
    await pausa(page, 900);

    await clicar(page, page.getByTestId('finalize-order'));
    await expect(page.getByTestId('checkout-error')).toContainText('no mínimo R$ 10,00');
    await pausa(page, 2200);
  });

  await test.step('12. Com cupom, a recusa continua', async () => {
    await etapa(page, 12, 'Com o cupom aplicado, R$ 5,00 continua recusado');

    await clicar(page, page.getByTestId(`coupon-${cupomEmitido}`));
    await expect(page.getByTestId('checkout-coupons')).toHaveText(`− ${CUPOM}`);
    await expect(page.getByTestId('checkout-remaining')).toHaveText(RESTANTE);
    await pausa(page, 1200);

    // O cupom reduz o valor, mas a regra do mínimo por cartão não muda.
    const valores = page.getByTestId('card-amount');
    for (const [indice, valor] of CARTAO_ABAIXO_DO_MINIMO_COM_CUPOM.entries()) {
      await preencher(page, valores.nth(indice), valor);
    }
    await expect(page.getByTestId('payment-allocated')).toHaveText(RESTANTE);
    await expect(page.getByTestId('payment-missing')).toHaveText('Valor completo');
    await pausa(page, 900);

    await clicar(page, page.getByTestId('finalize-order'));
    const erro = page.getByTestId('checkout-error');
    await expect(erro).toContainText('no mínimo R$ 10,00');
    await expect(erro).toContainText('com ou sem cupom');
    await pausa(page, 2500);
  });

  await test.step('13. Cartões ajustados e pedido finalizado', async () => {
    await etapa(page, 13, 'Três cartões acima de R$ 10,00 e pedido finalizado');

    const valores = page.getByTestId('card-amount');
    await preencher(page, valores.nth(0), '300,00');
    await preencher(page, valores.nth(1), '300,00');
    await preencher(page, valores.nth(2), '96,50');
    await expect(page.getByTestId('payment-allocated')).toHaveText(RESTANTE);
    await pausa(page, 900);

    numeroDoPedido = await finalizar(page, RESTANTE);
    await focar(page, page.getByTestId('order-number'));
    await pausa(page, 2500);

    await sair(page);
  });

  await test.step('14. Pagamento, despacho e entrega', async () => {
    await etapa(page, 14, 'Admin confirma pagamento, despacha e entrega');

    await entrar(page, ADMIN, true);
    await abrirPedidoNoAdmin(page, numeroDoPedido);

    const avancar = page.getByTestId('admin-order-advance');
    await expect(avancar).toHaveText('Confirmar pagamento');
    await clicar(page, avancar);
    await expect(page.getByTestId('admin-order-notice')).toContainText('Status do pedido atualizado');

    await expect(avancar).toHaveText('Despachar pedido');
    await clicar(page, avancar);
    await expect(page.getByTestId('admin-order-notice')).toContainText('Status do pedido atualizado');

    await expect(avancar).toHaveText('Confirmar entrega');
    await clicar(page, avancar);
    await expect(page.getByTestId('admin-order-notice')).toContainText('Status do pedido atualizado');
    await expect(avancar).toHaveCount(0);
    await expect(page.getByText('Pedido entregue. As trocas são tratadas item a item abaixo.')).toBeVisible();
    await pausa(page, 1800);

    await sair(page);
  });

  await test.step('15. Cliente solicita a troca parcial', async () => {
    await etapa(page, 15, 'Cliente solicita a troca de 2 das 4 unidades');

    await entrar(page, { email: CLIENTE.email, senha: CLIENTE.senha }, false);
    await abrirPedidoDoCliente(page, numeroDoPedido);

    const item = itemDoPedido(page, 'Sea of Thieves');
    await expect(item).toContainText('4×');
    await clicar(page, item.getByTestId('exchange-request'));

    await escolher(page, item.getByTestId('exchange-quantity'), '2');
    await digitar(page, item.getByTestId('exchange-reason'), 'Caixa amassada e disco com riscos');
    await pausa(page, 900);

    await clicar(page, item.getByTestId('exchange-request-confirm'));
    await expect(page.getByTestId('order-action-notice')).toContainText('Troca solicitada');
    await expect(item).toContainText('2 de 4 unidade(s)');
    await pausa(page, 1800);

    await sair(page);
  });

  await test.step('16. Administrador autoriza a troca', async () => {
    await etapa(page, 16, 'Administrador autoriza a troca');

    await entrar(page, ADMIN, true);
    await abrirPedidoNoAdmin(page, numeroDoPedido);

    const item = itemDoPedidoNoAdmin(page, 'Sea of Thieves');
    await clicar(page, item.getByTestId('admin-exchange-authorize'));
    await expect(page.getByTestId('admin-order-notice')).toContainText('Troca autorizada');
    await pausa(page, 1800);

    await sair(page);
  });

  await test.step('17. Cliente envia o item', async () => {
    await etapa(page, 17, 'Cliente marca o item como enviado');

    await entrar(page, { email: CLIENTE.email, senha: CLIENTE.senha }, false);
    await abrirPedidoDoCliente(page, numeroDoPedido);

    await clicar(page, itemDoPedido(page, 'Sea of Thieves').getByTestId('exchange-send'));
    await expect(page.getByTestId('order-action-notice')).toContainText('marcado como enviado');
    await pausa(page, 1500);

    await sair(page);
  });

  await test.step('18. Recebimento, estoque e cupom de troca', async () => {
    await etapa(page, 18, 'Recebimento com devolução ao estoque e cupom gerado');

    await entrar(page, ADMIN, true);
    await abrirPedidoNoAdmin(page, numeroDoPedido);

    const item = itemDoPedidoNoAdmin(page, 'Sea of Thieves');
    await clicar(page, item.getByTestId('admin-exchange-receive'));
    await expect(page.getByTestId('admin-exchange-restock')).toBeChecked();
    await pausa(page, 1000);

    await clicar(page, item.getByTestId('admin-exchange-confirm-receipt'));
    const aviso = page.getByTestId('admin-order-notice');
    await expect(aviso).toContainText('itens devolvidos ao estoque');
    await expect(aviso).toContainText(`Cupom de troca de ${CUPOM_DA_TROCA}`);
    await expect(item).toContainText('Estoque reposto');
    await expect(item).toContainText('2 de 4 unidade(s)');
    await pausa(page, 2200);

    await clicar(page, item.getByTestId('admin-exchange-process'));
    await expect(page.getByTestId('admin-order-notice')).toContainText('Troca processada');
    await pausa(page, 1500);

    await sair(page);
  });

  await test.step('19. Cupom novo no perfil do cliente', async () => {
    await etapa(page, 19, 'Cupom de troca de R$ 199,80 no perfil');

    await entrar(page, { email: CLIENTE.email, senha: CLIENTE.senha }, false);
    await abrirPedidoDoCliente(page, numeroDoPedido);

    const dica = itemDoPedido(page, 'Sea of Thieves').getByTestId('exchange-coupon-hint');
    await expect(dica).toContainText(CUPOM_DA_TROCA);
    await pausa(page, 1800);

    await clicar(page, linkDoMenu(page, 'Perfil'));
    await expect(page.getByRole('heading', { name: 'Meu perfil' })).toBeVisible();

    const cupom = page.getByTestId('profile-coupon').filter({ hasText: CUPOM_DA_TROCA });
    await expect(cupom).toHaveCount(1);
    await focar(page, cupom);
    await pausa(page, 3000);
  });
});
