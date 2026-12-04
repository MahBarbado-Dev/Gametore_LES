import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Assistente com IA — roteiro de apresentação.
 *
 * O que o público acompanha:
 *   1. login da cliente Ana, que tem histórico de compras e conversas;
 *   2. abertura do Assistente IA e início de uma conversa limpa;
 *   3. pergunta dentro do escopo ("jogo de ação para PlayStation 5") — o
 *      assistente responde citando jogos do catálogo, com cards de sugestão;
 *   4. pergunta absurda ("jogo de freios para o meu carro") — o assistente
 *      recusa e não devolve nenhuma sugestão.
 *
 * A segunda pergunta não depende do modelo: o guardrail de escopo reconhece
 * peças de veículo antes de chamar a IA e devolve a resposta padrão de recusa,
 * sem cards. É isso que o roteiro comprova no fim.
 *
 * Ritmo: igual aos outros roteiros — janela visível com slowMo de 1,3 s, cada
 * campo trazido ao centro da tela, destaque rápido e digitação caractere por
 * caractere. Os tempos podem ser ajustados por variáveis de ambiente:
 *   DEMO_DIGITACAO=55   ms por caractere
 *   DEMO_LEITURA=1400   pausa de leitura após cada bloco
 *   DEMO_HUD=0          esconde a faixa com o nome do passo
 *
 * A resposta da primeira pergunta vem do Gemini e pode levar alguns segundos;
 * o roteiro espera até 90 s por ela. Dados fixos do seed:
 * ana.souza@demo.com / Senha@123. Para repetir com dados limpos:
 * npm run test:assistente
 */

const CLIENTE = { email: 'ana.souza@demo.com', senha: 'Senha@123' };

const PERGUNTA_COERENTE = 'Me indique algum jogo de ação para PlayStation 5';
const PERGUNTA_ABSURDA =
  'Gostaria de um jogo de freios para o meu carro, qual você me indica?';

const TOTAL_PASSOS = 4;

// Duas perguntas ao Gemini podem demorar; a espera das respostas tem limite
// próprio de 90 s, mas a sessão inteira fica com folga.
const ESPERA_RESPOSTA = 90_000;

const RITMO = {
  digitacao: Number(process.env.DEMO_DIGITACAO ?? 55),
  leitura: Number(process.env.DEMO_LEITURA ?? 1400),
  hud: process.env.DEMO_HUD !== '0',
};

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

async function entrar(page: Page, credenciais: { email: string; senha: string }) {
  await page.goto('/login');
  await pausa(page, 600);
  await digitar(page, page.getByTestId('login-email'), credenciais.email);
  await digitar(page, page.getByTestId('login-password'), credenciais.senha);
  await clicar(page, page.getByTestId('login-submit'));
  await expect(page.getByTestId('nav-recommendations')).toBeVisible();
  await pausa(page, 800);
}

test('assistente com IA: sugestão para PlayStation 5 e recusa de um pedido absurdo', async ({
  page,
}) => {
  await test.step('1. Login da cliente Ana', async () => {
    await etapa(page, 1, 'Login da cliente com histórico de compras');
    await entrar(page, CLIENTE);
  });

  await test.step('2. Assistente IA e conversa nova', async () => {
    await etapa(page, 2, 'Abertura do Assistente IA com uma conversa limpa');

    await clicar(page, page.getByTestId('nav-recommendations'));
    await expect(page.getByRole('heading', { name: 'Assistente com IA' })).toBeVisible();
    await expect(page.getByTestId('ai-messages')).toBeVisible();
    await pausa(page, 1800);

    await clicar(page, page.getByRole('button', { name: 'Nova conversa' }));
    await expect(page.getByTestId('ai-messages')).toContainText('Como posso ajudar?');
    await pausa(page, 1200);
  });

  await test.step('3. Pergunta coerente com sugestões', async () => {
    await etapa(page, 3, 'Pergunta dentro do escopo: ação para PlayStation 5');

    await digitar(page, page.getByTestId('ai-chat-input'), PERGUNTA_COERENTE);
    await clicar(page, page.getByTestId('ai-send'));

    const respostas = page.getByTestId('ai-message-assistant');
    await expect(respostas).toHaveCount(1, { timeout: ESPERA_RESPOSTA });

    // A resposta certa cita jogos do catálogo e rende cards de sugestão.
    const sugestoes = page.getByTestId('ai-rec');
    await expect(sugestoes.first()).toBeVisible({ timeout: 20_000 });
    await expect(respostas.last()).toContainText('PlayStation');
    await expect(sugestoes.first()).toContainText('PlayStation');

    await focar(page, sugestoes.first());
    await pausa(page, 3000);
  });

  await test.step('4. Pergunta absurda sem nenhuma sugestão', async () => {
    await etapa(page, 4, 'Pedido sem sentido: o assistente recusa sem sugerir jogos');

    // Guarda quantos cards a resposta anterior criou: a recusa não pode
    // acrescentar nenhum.
    const cardsAntes = await page.getByTestId('ai-rec').count();

    await digitar(page, page.getByTestId('ai-chat-input'), PERGUNTA_ABSURDA);
    await clicar(page, page.getByTestId('ai-send'));

    const respostas = page.getByTestId('ai-message-assistant');
    await expect(respostas).toHaveCount(2, { timeout: ESPERA_RESPOSTA });

    const recusa = respostas.last();
    await expect(recusa).toContainText('ajudo apenas com jogos da loja');
    await expect(recusa).toContainText('não tenho como ajudar');
    await expect(recusa.getByTestId('ai-rec')).toHaveCount(0);
    await expect(page.getByTestId('ai-rec')).toHaveCount(cardsAntes);

    await focar(page, recusa);
    await pausa(page, 5000);
  });
});
