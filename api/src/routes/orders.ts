import { Router } from 'express';
import { audit } from '../audit';
import { prisma } from '../prisma';
import { ApiError } from '../errors';
import { assertExchangeTransition } from '../services/orderStatus';
import { serializeOrder, type FullOrder } from '../services/orders';
import { exchangeClientUpdateSchema, exchangeRequestSchema } from '../validation';

export const ordersRouter = Router();

const orderInclude = {
  items: true,
  cardPayments: true,
  couponUsages: { include: { coupon: true } },
  generatedExchange: true,
} as const;

ordersRouter.get('/', async (req, res) => {
  const orders = await prisma.order.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
    include: {
      items: { select: { id: true, title: true, quantity: true, exchangeStatus: true } },
    },
  });

  res.json({
    orders: orders.map((order) => ({
      id: order.id,
      number: order.number,
      status: order.status,
      createdAt: order.createdAt,
      totalCents: order.totalCents,
      couponAppliedCents: order.couponAppliedCents,
      itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      titles: order.items.map((item) => item.title),
      exchangeCount: order.items.filter((item) => item.exchangeStatus !== 'NENHUMA').length,
    })),
  });
});

async function loadOwnOrder(orderId: string, userId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: orderInclude,
  });
  if (!order || order.userId !== userId) {
    throw new ApiError(404, 'Pedido não encontrado.');
  }
  return order;
}

ordersRouter.get('/:id', async (req, res) => {
  const order = await loadOwnOrder(req.params.id, req.user!.id);
  res.json({ order: serializeOrder(order as FullOrder) });
});

ordersRouter.post('/:orderId/items/:itemId/exchange', async (req, res) => {
  const data = exchangeRequestSchema.parse(req.body);
  const item = await prisma.orderItem.findUnique({
    where: { id: req.params.itemId },
    include: { order: true },
  });
  if (!item || item.orderId !== req.params.orderId || item.order.userId !== req.user!.id) {
    throw new ApiError(404, 'Item do pedido não encontrado.');
  }
  if (item.order.status !== 'ENTREGUE') {
    throw new ApiError(409, 'Só é possível solicitar troca de itens de pedidos entregues.');
  }
  assertExchangeTransition(item.exchangeStatus, 'TROCA_SOLICITADA');

  const exchangeQuantity = data.quantity ?? item.quantity;
  if (exchangeQuantity > item.quantity) {
    throw new ApiError(
      400,
      `Este item tem apenas ${item.quantity} unidade(s) no pedido. Escolha uma quantidade menor para trocar.`,
    );
  }

  const now = new Date();
  const updated = await prisma.orderItem.updateMany({
    where: { id: item.id, exchangeStatus: item.exchangeStatus },
    data: {
      exchangeStatus: 'TROCA_SOLICITADA',
      exchangeQuantity,
      exchangeReason: data.reason?.trim() ? data.reason.trim() : null,
      exchangeRequestedAt: now,
      exchangeUpdatedAt: now,
    },
  });
  if (updated.count !== 1) {
    throw new ApiError(409, 'A troca foi alterada por outra pessoa. Recarregue e tente novamente.');
  }

  await audit(prisma, {
    userId: req.user!.id,
    action: 'ORDER_EXCHANGE_REQUESTED',
    entity: 'OrderItem',
    entityId: item.id,
    after: {
      status: 'TROCA_SOLICITADA',
      order: item.order.number,
      item: item.title,
      quantity: exchangeQuantity,
      itemQuantity: item.quantity,
      reason: data.reason?.trim() || null,
    },
  });

  res.json({ order: serializeOrder((await loadOwnOrder(item.orderId, req.user!.id)) as FullOrder) });
});

ordersRouter.patch('/:orderId/items/:itemId/exchange', async (req, res) => {
  exchangeClientUpdateSchema.parse(req.body);
  const item = await prisma.orderItem.findUnique({
    where: { id: req.params.itemId },
    include: { order: true },
  });
  if (!item || item.orderId !== req.params.orderId || item.order.userId !== req.user!.id) {
    throw new ApiError(404, 'Item do pedido não encontrado.');
  }
  assertExchangeTransition(item.exchangeStatus, 'ITEM_ENVIADO');

  const updated = await prisma.orderItem.updateMany({
    where: { id: item.id, exchangeStatus: item.exchangeStatus },
    data: { exchangeStatus: 'ITEM_ENVIADO', exchangeUpdatedAt: new Date() },
  });
  if (updated.count !== 1) {
    throw new ApiError(409, 'A troca foi alterada por outra pessoa. Recarregue e tente novamente.');
  }

  await audit(prisma, {
    userId: req.user!.id,
    action: 'ORDER_EXCHANGE_UPDATED',
    entity: 'OrderItem',
    entityId: item.id,
    before: { status: item.exchangeStatus },
    after: { status: 'ITEM_ENVIADO', order: item.order.number },
  });

  res.json({ order: serializeOrder((await loadOwnOrder(item.orderId, req.user!.id)) as FullOrder) });
});
