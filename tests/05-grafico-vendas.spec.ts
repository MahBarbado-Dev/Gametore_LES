import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Gráfico de vendas — roteiro de apresentação.
 *
 * O que o público acompanha:
 *   1. login do administrador;
 *   2. abertura de Análise de vendas com o período padrão (6 meses) e as três
 *      plataformas comparadas no gráfico e na legenda;
 *   3. mudança do período: mês final em outubro/2026 e mês inicial em
 *      março/2026 — os indicadores e o gráfico são refeitos a cada mudança;
 *   4. só PlayStation no filtro;
 *   5. só Xbox;
 *   6. só Nintendo Switch;
 *   7. as três plataformas de volta.
 *
 * O gráfico tem uma linha por plataforma, na cor da marca, e a legenda mostra
 * o total de cada uma no período. A consulta é refeita sozinha ao mudar o
 * período ou marcar/desmarcar uma plataforma (RF0055–RF0057). O seed tem
 * vendas de junho/2025 até hoje, então março a outubro de 2026 têm dados em
 * qualquer execução próxima da entrega.
 *
 * Ritmo: igual aos outros roteiros — janela visível com slowMo de 1,3 s, cada
 * campo trazido ao centro da tela, destaque rápido e digitação caractere por
 * caractere. Os tempos podem ser ajustados por variáveis de ambiente:
 *   DEMO_DIGITACAO=55   ms por caractere
 *   DEMO_LEITURA=1400   pausa de leitura após cada bloco
 *   DEMO_HUD=0          esconde a faixa com o nome do passo
 *
 * Dados fixos do seed: admin@demo.com / Admin@123
 * Para repetir com dados limpos: npm run test:grafico
 */

const ADMIN = { email: 'admin@demo.com', senha: 'Admin@123' };

const TOTAL_PASSOS = 7;

const RITMO = {
  digitacao: Number(process.env.DEMO_DIGITACAO ?? 55),
  leitura: Number(process.env.DEMO_LEITURA ?? 1400),
  hud: process.env.DEMO_HUD !== '0',
};

// Uma sessão só, mas com várias consultas ao gráfico.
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

async function escolher(page: Page, alvo: Locator, opcao: string) {
  await focar(page, alvo);
  await alvo.selectOption(opcao);
  await page.waitForTimeout(450);
}

async function entrar(page: Page, credenciais: { email: string; senha: string }) {
  await page.goto('/login');
  await pausa(page, 600);
  await digitar(page, page.getByTestId('login-email'), credenciais.email);
  await digitar(page, page.getByTestId('login-password'), credenciais.senha);
  await clicar(page, page.getByTestId('login-submit'));
  await expect(page.getByTestId('admin-nav-clients')).toBeVisible();
  await pausa(page, 800);
}

function legendaDoGrafico(page: Page) {
  return page.getByTestId('sales-chart-legend');
}

test('gráfico de vendas: período de março a outubro de 2026 e filtro por plataforma', async ({
  page,
}) => {
  await test.step('1. Login do administrador', async () => {
    await etapa(page, 1, 'Login com a conta administrativa');
    await entrar(page, ADMIN);
  });

  await test.step('2. Histórico de vendas com o período padrão', async () => {
    await etapa(page, 2, 'Gráfico com os últimos 6 meses e as três plataformas');

    await clicar(page, page.getByTestId('admin-nav-sales'));
    await expect(page.getByRole('heading', { name: 'Histórico de vendas' })).toBeVisible();
    await expect(page.getByTestId('sales-chart')).toBeVisible();

    // Período padrão: sempre os últimos 6 meses.
    await expect(page.getByTestId('sales-buckets')).toHaveText('6');
    const legendas = legendaDoGrafico(page).locator('li');
    await expect(legendas).toHaveCount(3);
    await expect(legendaDoGrafico(page)).toContainText('PlayStation');
    await expect(legendaDoGrafico(page)).toContainText('Xbox');
    await expect(legendaDoGrafico(page)).toContainText('Nintendo Switch');
    await expect(page.getByTestId('sales-total')).toContainText('R$');
    await pausa(page, 2200);
  });

  await test.step('3. Mudança do período', async () => {
    await etapa(page, 3, 'Mês final em outubro/2026 e inicial em março/2026');

    // Primeiro o mês final: o gráfico e os indicadores são refeitos na hora.
    await escolher(page, page.getByTestId('sales-end-year'), '2026');
    await escolher(page, page.getByTestId('sales-end-month'), '10');
    await expect(page.getByTestId('sales-buckets')).not.toHaveText('6');
    await pausa(page, 1800);

    // Depois o mês inicial: agora o período vai de março a outubro de 2026.
    await escolher(page, page.getByTestId('sales-start-year'), '2026');
    await escolher(page, page.getByTestId('sales-start-month'), '3');
    await expect(page.getByTestId('sales-buckets')).toHaveText('8');
    await expect(page.getByTestId('sales-error')).toHaveCount(0);
    await pausa(page, 2400);
  });

  await test.step('4. Somente PlayStation', async () => {
    await etapa(page, 4, 'Filtro só com PlayStation');

    await clicar(page, page.getByTestId('sales-category-xbox'));
    await clicar(page, page.getByTestId('sales-category-nintendo-switch'));

    const legendas = legendaDoGrafico(page).locator('li');
    await expect(legendas).toHaveCount(1);
    await expect(legendaDoGrafico(page)).toContainText('PlayStation');
    await expect(page.getByTestId('sales-category-xbox')).not.toBeChecked();
    await expect(page.getByTestId('sales-category-nintendo-switch')).not.toBeChecked();
    await pausa(page, 2200);
  });

  await test.step('5. Somente Xbox', async () => {
    await etapa(page, 5, 'Filtro só com Xbox');

    await clicar(page, page.getByTestId('sales-category-xbox'));
    await clicar(page, page.getByTestId('sales-category-playstation'));

    const legendas = legendaDoGrafico(page).locator('li');
    await expect(legendas).toHaveCount(1);
    await expect(legendaDoGrafico(page)).toContainText('Xbox');
    await expect(legendaDoGrafico(page)).not.toContainText('PlayStation');
    await pausa(page, 2200);
  });

  await test.step('6. Somente Nintendo Switch', async () => {
    await etapa(page, 6, 'Filtro só com Nintendo Switch');

    await clicar(page, page.getByTestId('sales-category-nintendo-switch'));
    await clicar(page, page.getByTestId('sales-category-xbox'));

    const legendas = legendaDoGrafico(page).locator('li');
    await expect(legendas).toHaveCount(1);
    await expect(legendaDoGrafico(page)).toContainText('Nintendo Switch');
    await pausa(page, 2200);
  });

  await test.step('7. As três plataformas de volta', async () => {
    await etapa(page, 7, 'As três plataformas comparadas de novo');

    await clicar(page, page.getByTestId('sales-category-xbox'));
    await clicar(page, page.getByTestId('sales-category-playstation'));

    const legendas = legendaDoGrafico(page).locator('li');
    await expect(legendas).toHaveCount(3);
    await focar(page, page.getByTestId('sales-chart'));
    await pausa(page, 3000);
  });
});
