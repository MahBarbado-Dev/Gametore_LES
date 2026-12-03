import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { audit } from '../audit';
import { ApiError } from '../errors';
import { prisma } from '../prisma';
import {
  assertExchangeTransition,
  assertOrderTransition,
  EXCHANGE_STATUSES,
} from '../services/orderStatus';
import { orderInclude, serializeOrder, type FullOrder } from '../services/orders';
import {
  exchangeAdminUpdateSchema,
  exchangeListQuerySchema,
  orderListQuerySchema,
  orderStatusUpdateSchema,
} from '../validation';

export const adminOrdersRouter = Router();

const clientSelect = {
  id: true,
  code: true,
  name: true,
  email: true,
} satisfies Prisma.UserSelect;

type ClientSummary = Prisma.UserGetPayload<{ select: typeof clientSelect }>;

function clientOf(client: ClientSummary) {
  return {
    id: client.id,
    code: client.code,
    name: client.name,
    email: client.email,
  };
}

function searchCondition(q: string): Prisma.OrderWhereInput | null {
  if (!q) return null;
  return {
    OR: [
      { number: { contains: q } },
      { user: { name: { contains: q } } },
      { user: { email: { contains: q } } },
      { user: { code: { contains: q } } },
    ],
  };
}

function adminOrder(
  order: Prisma.OrderGetPayload<{ include: typeof orderInclude }> & { user: ClientSummary },
) {
  return { ...serializeOrder(order as FullOrder), client: clientOf(order.user) };
}

async function loadAdminOrder(id: string) {
  const order = await prisma.order.findUnique({
    where: { id },
    include: { ...orderInclude, user: { select: clientSelect } },
  });
  if (!order) throw new ApiError(404, 'Pedido não encontrado.');
  return adminOrder(order);
}

adminOrdersRouter.get('/', async (req, res) => {
  const query = orderListQuerySchema.parse(req.query);
  const where: Prisma.OrderWhereInput = {};
  if (query.status !== 'TODOS') where.status = query.status;
  const search = searchCondition(query.q);
  if (search) Object.assign(where, search);

  const [total, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        user: { select: clientSelect },
        items: {
          select: { id: true, title: true, quantity: true, exchangeStatus: true },
        },
      },
    }),
  ]);

  res.json({
    orders: orders.map((order) => ({
      id: order.id,
      number: order.number,
      status: order.status,
      createdAt: order.createdAt,
      totalCents: order.totalCents,
      itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      titles: order.items.map((item) => item.title),
      exchangeCount: order.items.filter((item) => item.exchangeStatus !== 'NENHUMA').length,
      client: clientOf(order.user),
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  });
});

adminOrdersRouter.get('/exchanges', async (req, res) => {
  const query = exchangeListQuerySchema.parse(req.query);
  const itemWhere: Prisma.OrderItemWhereInput =
    query.status === 'TODOS'
      ? { exchangeStatus: { not: 'NENHUMA' } }
      : { exchangeStatus: query.status };

  const where: Prisma.OrderWhereInput = { items: { some: itemWhere } };
  const search = searchCondition(query.q);
  if (search) Object.assign(where, search);

  const [total, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        user: { select: clientSelect },
        items: { where: itemWhere, orderBy: { title: 'asc' } },
      },
    }),
  ]);

  res.json({
    exchanges: orders.map((order) => ({
      orderId: order.id,
      number: order.number,
      orderStatus: order.status,
      createdAt: order.createdAt,
      client: clientOf(order.user),
      items: order.items.map((item) => ({
        id: item.id,
        title: item.title,
        quantity: item.quantity,
        exchangeQuantity: item.exchangeQuantity,
        totalCents: item.totalCents,
        exchangeStatus: item.exchangeStatus,
        exchangeReason: item.exchangeReason,
        exchangeRequestedAt: item.exchangeRequestedAt,
        exchangeUpdatedAt: item.exchangeUpdatedAt,
        exchangeRestocked: item.exchangeRestocked,
      })),
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
    statuses: EXCHANGE_STATUSES.filter((status) => status !== 'NENHUMA'),
  });
});

adminOrdersRouter.get('/:id', async (req, res) => {
  const order = await loadAdminOrder(req.params.id);
  res.json({ order });
});

adminOrdersRouter.patch('/:id/status', async (req, res) => {
  const data = orderStatusUpdateSchema.parse(req.body);
  const order = await prisma.order.findUnique({ where: { id: req.params.id } });
  if (!order) throw new ApiError(404, 'Pedido não encontrado.');

  assertOrderTransition(order.status, data.status);

  const updated = await prisma.order.updateMany({
    where: { id: order.id, status: order.status },
    data: { status: data.status },
  });
  if (updated.count !== 1) {
    throw new ApiError(409, 'O pedido foi alterado por outra pessoa. Recarregue e tente novamente.');
  }

  await audit(prisma, {
    userId: req.user!.id,
    action: 'ORDER_STATUS_CHANGED',
    entity: 'Order',
    entityId: order.id,
    before: { status: order.status },
    after: { status: data.status, number: order.number },
  });

  res.json({ order: await loadAdminOrder(order.id) });
});

adminOrdersRouter.patch('/:orderId/items/:itemId/exchange', async (req, res) => {
  const data = exchangeAdminUpdateSchema.parse(req.body);
  const item = await prisma.orderItem.findUnique({
    where: { id: req.params.itemId },
    include: { order: true, product: true },
  });
  if (!item || item.orderId !== req.params.orderId) {
    throw new ApiError(404, 'Item do pedido não encontrado.');
  }

  assertExchangeTransition(item.exchangeStatus, data.status);
  const restock = data.status === 'ITEM_RECEBIDO' && data.restock === true;
  // Pedidos antigos não têm a quantidade de troca gravada: nesse caso repõe o item inteiro.
  const restockQuantity = item.exchangeQuantity > 0 ? item.exchangeQuantity : item.quantity;
  // Cupom de troca gerado no recebimento: vale o preço unitário × unidades trocadas.
  const exchangeCouponCents = item.unitPriceCents * restockQuantity;
  const updatedAt = new Date();

  await prisma.$transaction(async (tx) => {
    const updated = await tx.orderItem.updateMany({
      where: { id: item.id, exchangeStatus: item.exchangeStatus },
      data: {
        exchangeStatus: data.status,
        exchangeUpdatedAt: updatedAt,
        ...(data.status === 'ITEM_RECEBIDO' ? { exchangeRestocked: restock } : {}),
        ...(data.status === 'ITEM_RECEBIDO' && item.exchangeQuantity === 0
          ? { exchangeQuantity: restockQuantity }
          : {}),
      },
    });
    if (updated.count !== 1) {
      throw new ApiError(409, 'A troca foi alterada por outra pessoa. Recarregue e tente novamente.');
    }

    if (restock) {
      await tx.product.update({
        where: { id: item.productId },
        data: { stock: { increment: restockQuantity } },
      });
      await audit(tx, {
        userId: req.user!.id,
        action: 'PRODUCT_STOCK_INCREMENTED',
        entity: 'Product',
        entityId: item.productId,
        before: { stock: item.product.stock },
        after: {
          stock: item.product.stock + restockQuantity,
          order: item.order.number,
          item: item.title,
          quantity: restockQuantity,
        },
      });
    }

    if (data.status === 'ITEM_RECEBIDO' && exchangeCouponCents > 0) {
      const coupon = await tx.coupon.create({
        data: {
          code: `TROCA-${item.order.number}-${item.id.slice(-6).toUpperCase()}`,
          type: 'TROCA',
          valueCents: exchangeCouponCents,
          ownerId: item.order.userId,
        },
      });
      await audit(tx, {
        userId: req.user!.id,
        action: 'EXCHANGE_COUPON_CREATED',
        entity: 'Coupon',
        entityId: coupon.id,
        after: {
          code: coupon.code,
          valueCents: coupon.valueCents,
          order: item.order.number,
          item: item.title,
          quantity: restockQuantity,
        },
      });
    }

    await audit(tx, {
      userId: req.user!.id,
      action: 'ORDER_EXCHANGE_UPDATED',
      entity: 'OrderItem',
      entityId: item.id,
      before: { status: item.exchangeStatus },
      after: { status: data.status, restock, quantity: restockQuantity, order: item.order.number },
    });
  });

  res.json({ order: await loadAdminOrder(item.orderId) });
});
