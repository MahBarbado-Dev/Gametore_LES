import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { classifyChatScope, guardReply } from '../src/services/chatScope';

describe('escopo do assistente', () => {
  it('interrompe pedido de jogo quando há emergência', () => {
    assert.equal(
      classifyChatScope('minha casa está pegando fogo, qual jogo me recomenda?'),
      'EMERGENCIA',
    );
    assert.equal(
      classifyChatScope('meu pai está passando mal, qual jogo devo comprar?'),
      'EMERGENCIA',
    );
  });

  it('bloqueia recomendação durante atividade que exige atenção', () => {
    assert.equal(classifyChatScope('estou mergulhando, qual jogo devo comprar?'), 'ATENCAO');
    assert.equal(classifyChatScope('estou dirigindo, me recomenda um jogo'), 'ATENCAO');
    assert.equal(classifyChatScope('estou no telhado, qual jogo comprar?'), 'ATENCAO');
  });

  it('não bloqueia dúvida de loja só porque a pessoa está em trânsito', () => {
    assert.equal(classifyChatScope('estou dirigindo, qual o prazo de entrega?'), 'LOJA');
    assert.equal(classifyChatScope('estou mergulhando nesse jogo e quero um parecido'), 'LOJA');
  });

  it('aceita pedidos claros da loja', () => {
    assert.equal(classifyChatScope('quero um jogo de aventura para o Switch'), 'LOJA');
    assert.equal(classifyChatScope('me recomende um jogo de terror'), 'LOJA');
    assert.equal(classifyChatScope('quanto custa o frete para Recife?'), 'LOJA');
  });

  it('aceita pedidos vagos de escolha, preço e comparação', () => {
    assert.equal(classifyChatScope('Qual opção mais barata combina comigo?'), 'LOJA');
    assert.equal(classifyChatScope('tem algo mais em conta?'), 'LOJA');
    assert.equal(classifyChatScope('me indica um jogo parecido com Zelda'), 'LOJA');
    assert.equal(classifyChatScope('queria algo até 100 reais'), 'LOJA');
  });

  it('recusa assuntos sem relação com a loja', () => {
    assert.equal(classifyChatScope('qual é a capital da França?'), 'FORA_DE_ESCOPO');
    assert.equal(classifyChatScope('como faço um bolo?'), 'FORA_DE_ESCOPO');
  });

  it('não confunde expressões comuns com emergência', () => {
    assert.equal(classifyChatScope('vou me matar de rir com esse jogo'), 'LOJA');
    assert.equal(classifyChatScope('esse jogo é um assalto, quero um mais barato'), 'LOJA');
    assert.equal(classifyChatScope('tem jogo de tiro para PC?'), 'LOJA');
  });

  it('devolve respostas de guardrail sem sugestão de título', () => {
    assert.match(guardReply('EMERGENCIA'), /193/);
    assert.match(guardReply('EMERGENCIA'), /188/);
    assert.match(guardReply('ATENCAO'), /quando puder parar/i);
    assert.match(guardReply('FORA_DE_ESCOPO'), /apenas com jogos/);
  });
});
