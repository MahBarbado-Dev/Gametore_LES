import { ApiError } from '../errors';

export const ORDER_STATUSES = [
  'EM_ABERTO',
  'PAGAMENTO_REALIZADO',
  'EM_TRANSITO',
  'ENTREGUE',
  'CANCELADO',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<string, string> = {
  EM_ABERTO: 'EM ABERTO',
  PAGAMENTO_REALIZADO: 'PAGAMENTO REALIZADO',
  EM_TRANSITO: 'EM TRÂNSITO',
  ENTREGUE: 'ENTREGUE',
  CANCELADO: 'CANCELADO',
};

const ORDER_TRANSITIONS: Record<string, string[]> = {
  EM_ABERTO: ['PAGAMENTO_REALIZADO'],
  PAGAMENTO_REALIZADO: ['EM_TRANSITO'],
  EM_TRANSITO: ['ENTREGUE'],
  ENTREGUE: [],
  CANCELADO: [],
};

export const EXCHANGE_STATUSES = [
  'NENHUMA',
  'TROCA_SOLICITADA',
  'TROCA_AUTORIZADA',
  'TROCA_NEGADA',
  'ITEM_ENVIADO',
  'ITEM_RECEBIDO',
  'TROCA_PROCESSADA',
] as const;

export type ExchangeStatus = (typeof EXCHANGE_STATUSES)[number];

export const EXCHANGE_STATUS_LABELS: Record<string, string> = {
  NENHUMA: 'SEM TROCA',
  TROCA_SOLICITADA: 'TROCA SOLICITADA',
  TROCA_AUTORIZADA: 'TROCA AUTORIZADA',
  TROCA_NEGADA: 'TROCA NEGADA',
  ITEM_ENVIADO: 'ITEM ENVIADO',
  ITEM_RECEBIDO: 'ITEM RECEBIDO',
  TROCA_PROCESSADA: 'TROCA PROCESSADA',
};

const EXCHANGE_TRANSITIONS: Record<string, string[]> = {
  NENHUMA: ['TROCA_SOLICITADA'],
  TROCA_SOLICITADA: ['TROCA_AUTORIZADA', 'TROCA_NEGADA'],
  TROCA_AUTORIZADA: ['ITEM_ENVIADO'],
  ITEM_ENVIADO: ['ITEM_RECEBIDO'],
  ITEM_RECEBIDO: ['TROCA_PROCESSADA'],
  TROCA_NEGADA: [],
  TROCA_PROCESSADA: [],
};

function describe(value: string, labels: Record<string, string>) {
  return labels[value] ?? value.replaceAll('_', ' ');
}

export function assertOrderTransition(current: string, next: string) {
  const allowed = ORDER_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) {
    throw new ApiError(
      409,
      `Transição inválida: ${describe(current, ORDER_STATUS_LABELS)} não pode ir para ${describe(next, ORDER_STATUS_LABELS)}.`,
    );
  }
}

export function assertExchangeTransition(current: string, next: string) {
  const allowed = EXCHANGE_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) {
    throw new ApiError(
      409,
      `Transição de troca inválida: ${describe(current, EXCHANGE_STATUS_LABELS)} não pode ir para ${describe(next, EXCHANGE_STATUS_LABELS)}.`,
    );
  }
}
