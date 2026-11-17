import { expect, test } from '@playwright/test';

/**
 * Fluxo de venda básico (LES Etapa 3).
 *
 * Login -> catálogo -> adiciona Sea of Thieves -> carrinho -> checkout com o
 * endereço "Casa" (SP) e o cartão Visa 4242 -> pedido criado EM ABERTO.
 *
 * Valores esperados, conforme o seed:
 *   subtotal R$ 99,90 | frete R$ 12,40 | total R$ 112,30
 *
 * Para repetir com dados limpos: npm run db:reset
 */
test('venda básica: do login ao pedido EM ABERTO', async ({ page }) => {
  // 1. Login com a conta de demonstração.
  await page.goto('/login');
  await page.getByTestId('login-email').fill('cliente@demo.com');
  await page.getByTestId('login-password').fill('Senha@123');
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('catalog-title')).toBeVisible();

  // 2. Catálogo: adiciona o produto XB005 (Sea of Thieves, R$ 99,90).
  const card = page.getByTestId('product-XB005');
  await expect(card).toBeVisible();
  await card.getByTestId('add-to-cart').click();
  await expect(page.getByTestId('toast')).toContainText('adicionado ao carrinho');

  // 3. Carrinho: um item e o subtotal do produto.
  await page.goto('/cart');
  const item = page.getByTestId('cart-item').filter({ hasText: 'Sea of Thieves' });
  await expect(item).toHaveCount(1);
  await expect(page.getByTestId('cart-subtotal')).toHaveText('R$ 99,90');

  // 4. Checkout: abre a tela de finalização.
  await page.getByTestId('go-checkout').click();
  await expect(page.getByRole('heading', { name: 'Finalizar compra' })).toBeVisible();

  // 5. Endereço "Casa" (São Paulo/SP): frete de R$ 12,40 e total de R$ 112,30.
  await page.getByTestId('address-Casa').check();
  await expect(page.getByTestId('checkout-shipping')).toHaveText('R$ 12,40');
  await expect(page.getByTestId('checkout-remaining')).toHaveText('R$ 112,30');

  // 6. Cartão Visa 4242: o valor é preenchido automaticamente com o restante.
  await page.getByTestId('use-card-4242').click();
  await expect(page.getByTestId('card-amount')).toHaveValue('112,30');
  await expect(page.getByTestId('payment-missing')).toHaveText('Valor completo');

  // 7. Finaliza a compra e confere o pedido criado.
  await page.getByTestId('finalize-order').click();
  await expect(page.getByTestId('order-success')).toBeVisible();
  await expect(page.getByTestId('order-number')).toHaveText(/^PED-\d{4}-\d{4}$/);
  await expect(page.getByTestId('order-status').first()).toHaveText('EM ABERTO');

  // Pausa de leitura: mantém a tela de sucesso visível antes de fechar a janela.
  await page.waitForTimeout(3000);
});
