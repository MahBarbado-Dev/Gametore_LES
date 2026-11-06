import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EXCHANGE_STATUSES,
  ORDER_STATUSES,
  assertExchangeTransition,
  assertOrderTransition,
} from '../src/services/orderStatus';

describe('transições de status do pedido', () => {
  it('aceita a sequência EM_ABERTO → PAGAMENTO_REALIZADO → EM_TRANSITO → ENTREGUE', () => {
    assert.doesNotThrow(() => assertOrderTransition('EM_ABERTO', 'PAGAMENTO_REALIZADO'));
    assert.doesNotThrow(() => assertOrderTransition('PAGAMENTO_REALIZADO', 'EM_TRANSITO'));
    assert.doesNotThrow(() => assertOrderTransition('EM_TRANSITO', 'ENTREGUE'));
  });

  it('bloqueia salto de EM_ABERTO direto para ENTREGUE', () => {
    assert.throws(
      () => assertOrderTransition('EM_ABERTO', 'ENTREGUE'),
      /Transição inválida: EM ABERTO não pode ir para ENTREGUE/,
    );
  });

  it('bloqueia alteração de pedido já ENTREGUE ou CANCELADO', () => {
    assert.throws(() => assertOrderTransition('ENTREGUE', 'EM_TRANSITO'));
    assert.throws(() => assertOrderTransition('CANCELADO', 'PAGAMENTO_REALIZADO'));
  });

  it('rejeita status desconhecido como origem', () => {
    assert.throws(() => assertOrderTransition('EM_PROCESSAMENTO', 'PAGAMENTO_REALIZADO'));
  });

  it('mantém todos os status esperados no domínio', () => {
    assert.deepEqual(ORDER_STATUSES, [
      'EM_ABERTO',
      'PAGAMENTO_REALIZADO',
      'EM_TRANSITO',
      'ENTREGUE',
      'CANCELADO',
    ]);
  });
});

describe('transições de troca', () => {
  it('aceita o fluxo NENHUMA → SOLICITADA → AUTORIZADA → ENVIADO → RECEBIDO → PROCESSADA', () => {
    const sequence = [
      'NENHUMA',
      'TROCA_SOLICITADA',
      'TROCA_AUTORIZADA',
      'ITEM_ENVIADO',
      'ITEM_RECEBIDO',
      'TROCA_PROCESSADA',
    ];
    for (let index = 0; index < sequence.length - 1; index += 1) {
      assert.doesNotThrow(() => assertExchangeTransition(sequence[index], sequence[index + 1]));
    }
  });

  it('permite negar uma solicitação', () => {
    assert.doesNotThrow(() => assertExchangeTransition('TROCA_SOLICITADA', 'TROCA_NEGADA'));
  });

  it('bloqueia pular da autorização direto para o recebimento', () => {
    assert.throws(
      () => assertExchangeTransition('TROCA_AUTORIZADA', 'ITEM_RECEBIDO'),
      /Transição de troca inválida/,
    );
  });

  it('bloqueia reabrir uma troca encerrada', () => {
    assert.throws(() => assertExchangeTransition('TROCA_PROCESSADA', 'TROCA_SOLICITADA'));
    assert.throws(() => assertExchangeTransition('TROCA_NEGADA', 'TROCA_AUTORIZADA'));
  });

  it('mantém todos os status de troca esperados', () => {
    assert.deepEqual(EXCHANGE_STATUSES, [
      'NENHUMA',
      'TROCA_SOLICITADA',
      'TROCA_AUTORIZADA',
      'TROCA_NEGADA',
      'ITEM_ENVIADO',
      'ITEM_RECEBIDO',
      'TROCA_PROCESSADA',
    ]);
  });
});
