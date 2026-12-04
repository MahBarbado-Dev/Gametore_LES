import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  emptyMatchReply,
  extractChatRequest,
  isConstrained,
  matchesRequest,
  requestLabel,
  requestRefusal,
} from '../src/services/chatIntent';

describe('pedido do cliente no chat', () => {
  it('reconhece plataformas vendidas na loja', () => {
    const xbox = extractChatRequest('quero um jogo de corrida para Xbox');
    assert.deepEqual(xbox.platforms.map((item) => item.slug), ['xbox']);
    assert.equal(xbox.genre, 'Corrida');
    assert.equal(xbox.unsupportedPlatform, undefined);

    const play = extractChatRequest('tem jogo de ação para PS5?');
    assert.deepEqual(play.platforms.map((item) => item.slug), ['playstation']);
    assert.equal(play.genre, 'Ação');

    const switchRequest = extractChatRequest('me indica um jogo de aventura para o Switch');
    assert.deepEqual(switchRequest.platforms.map((item) => item.slug), ['nintendo-switch']);
    assert.equal(switchRequest.genre, 'Aventura');
  });

  it('recusa plataformas que a loja não vende', () => {
    assert.equal(extractChatRequest('quero um jogo de game boy').unsupportedPlatform, 'Game Boy');
    assert.equal(extractChatRequest('me vê um jogo de gameboy').unsupportedPlatform, 'Game Boy');
    assert.equal(extractChatRequest('tem jogo de corrida para PC?').unsupportedPlatform, 'PC');
    assert.equal(extractChatRequest('jogo de PS2').unsupportedPlatform, 'PlayStation 1, 2 ou 3');
    assert.equal(extractChatRequest('jogo para Xbox 360').unsupportedPlatform, 'Xbox 360');
    assert.equal(extractChatRequest('jogo de celular').unsupportedPlatform, 'celular ou tablet');
  });

  it('não confunde o pedido antigo com a plataforma pedida agora', () => {
    // Exatamente o caso reclamado: Game Boy não pode virar sugestão de Xbox,
    // mesmo que a mensagem cite Xbox ao descrever o erro.
    const request = extractChatRequest('pedi um jogo de game boy e ele me retornou sugestões de xbox');
    assert.equal(request.unsupportedPlatform, 'Game Boy');
    assert.deepEqual(request.platforms, []);
  });

  it('aceita a plataforma vendida quando a pessoa diz que não tem a antiga', () => {
    const request = extractChatRequest('não tenho Game Boy, tenho Xbox');
    assert.equal(request.unsupportedPlatform, undefined);
    assert.deepEqual(request.platforms.map((item) => item.slug), ['xbox']);
  });

  it('recusa gêneros que o catálogo não tem', () => {
    assert.equal(extractChatRequest('me recomende um jogo de terror').unknownGenre, 'terror');
    assert.equal(extractChatRequest('quero um jogo de esporte').unknownGenre, 'esporte');
    assert.equal(extractChatRequest('jogo de luta para Xbox').unknownGenre, 'luta');
    assert.equal(extractChatRequest('quero jogos de puzzle').unknownGenre, 'puzzle');
  });

  it('não trata dúvida de suporte como pedido de plataforma', () => {
    assert.equal(
      extractChatRequest('não consigo finalizar a compra no meu celular').unsupportedPlatform,
      undefined,
    );
    assert.equal(
      extractChatRequest('o site não abre no meu computador').unsupportedPlatform,
      undefined,
    );
  });

  it('filtra itens pela plataforma e pelo gênero pedidos', () => {
    const request = extractChatRequest('jogo de corrida para Xbox');
    assert.equal(matchesRequest({ platformSlug: 'xbox', genre: 'Corrida' }, request), true);
    assert.equal(matchesRequest({ platformSlug: 'playstation', genre: 'Corrida' }, request), false);
    assert.equal(matchesRequest({ platformSlug: 'xbox', genre: 'Aventura' }, request), false);

    const genreOnly = extractChatRequest('quero um jogo de aventura');
    assert.equal(matchesRequest({ platformSlug: 'playstation', genre: 'Aventura' }, genreOnly), true);
    assert.equal(matchesRequest({ platformSlug: 'playstation', genre: 'Tiro' }, genreOnly), false);

    const loose = extractChatRequest('me indica um jogo parecido com Zelda');
    assert.equal(isConstrained(loose), false);
    assert.equal(matchesRequest({ platformSlug: 'xbox', genre: 'Tiro' }, loose), true);
  });

  it('explica o pedido e recusa sem recomendar outra plataforma', () => {
    const request = extractChatRequest('quero um jogo de game boy');
    assert.equal(requestLabel(request), '');
    const refusal = requestRefusal(request);
    assert.ok(refusal);
    assert.match(refusal, /Game Boy/);
    assert.match(refusal, /Xbox, PlayStation e Nintendo Switch/);
    assert.match(refusal, /fora do que foi pedido/);
    assert.doesNotMatch(refusal, /R\$|por R\$/);

    assert.equal(requestRefusal(extractChatRequest('me indica um jogo parecido com Zelda')), null);

    const label = requestLabel(extractChatRequest('corrida para Xbox'));
    assert.match(label, /Xbox/);
    assert.match(label, /Corrida/);
  });

  it('responde sem títulos quando a combinação não existe no catálogo', () => {
    const reply = emptyMatchReply(extractChatRequest('corrida para Nintendo Switch'));
    assert.match(reply, /Não encontrei jogos/);
    assert.match(reply, /Nintendo Switch/);
    assert.match(reply, /outro gênero/);
    assert.match(reply, /em outra plataforma/);
  });
});
