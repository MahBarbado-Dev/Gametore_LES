import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { ApiError } from '../errors';
import { CART_EXPIRED_MESSAGE, loadCart } from '../services/cart';
import { planCoupons } from '../services/coupons';
import { isValidState, shippingCentsFor } from '../services/shipping';
import { createOrder } from '../services/orders';
import { addressBaseSchema, cardBaseSchema, ufSchema } from '../validation';

export const checkoutRouter = Router();

const quoteSchema = z.object({
  addressId: z.string().optional(),
  state: z.string().optional(),
  couponIds: z.array(z.string()).optional().default([]),
});

checkoutRouter.post('/quote', async (req, res) => {
  const userId = req.user!.id;
  const body = quoteSchema.parse(req.body);
  const cart = await loadCart(userId);
  if (cart.expired) throw new ApiError(409, CART_EXPIRED_MESSAGE);
  if (cart.items.length === 0) throw new ApiError(400, 'Carrinho vazio.');
  if (cart.hasIssues) {
    throw new ApiError(409, 'Há itens com estoque insuficiente. Ajuste o carrinho antes de finalizar.');
  }

  let state: string | null = null;
  if (body.addressId) {
    const address = await prisma.address.findUnique({ where: { id: body.addressId } });
    if (!address || address.userId !== userId) throw new ApiError(404, 'Endereço não encontrado.');
    if (address.type !== 'ENTREGA') {
      throw new ApiError(400, 'Selecione um endereço de entrega para calcular o frete.');
    }
    state = address.state;
  } else if (body.state) {
    const parsed = ufSchema.safeParse(body.state);
    if (!parsed.success) throw new ApiError(400, 'UF inválida para entrega.');
    state = parsed.data;
  }

  const shippingCents = state ? shippingCentsFor(state, cart.itemCount) : 0;
  const totalCents = cart.subtotalCents + shippingCents;

  let couponAppliedCents = 0;
  let exchangeCouponCents = 0;
  let couponIssue: string | null = null;
  if (body.couponIds.length > 0) {
    try {
      const plan = await planCoupons(prisma, userId, body.couponIds, totalCents);
      couponAppliedCents = plan.appliedCents;
      exchangeCouponCents = plan.exchangeCents;
    } catch (error) {
      if (error instanceof ApiError) couponIssue = error.message;
      else throw error;
    }
  }

  res.json({
    subtotalCents: cart.subtotalCents,
    shippingCents,
    totalCents,
    itemCount: cart.itemCount,
    couponAppliedCents,
    exchangeCouponCents,
    remainingCents: totalCents - couponAppliedCents,
    couponIssue,
    requiresAddress: !state,
    state,
  });
});

const newAddressSchema = addressBaseSchema.extend({
  label: z.string().trim().max(40).optional().or(z.literal('')),
});

const newCardSchema = cardBaseSchema.extend({
  label: z.string().trim().max(40).optional().or(z.literal('')),
  saveToProfile: z.boolean().optional().default(false),
});

const cardLineSchema = z
  .object({
    cardId: z.string().optional(),
    newCard: newCardSchema.optional(),
    amountCents: z.number().int().positive('O valor do cartão deve ser positivo.'),
  })
  .refine((line) => Boolean(line.cardId) !== Boolean(line.newCard), {
    message: 'Informe um cartão existente ou um novo cartão.',
  });

const orderSchema = z
  .object({
    addressId: z.string().optional(),
    newAddress: newAddressSchema.optional(),
    saveAddressToProfile: z.boolean().optional().default(false),
    couponIds: z.array(z.string()).optional().default([]),
    cards: z.array(cardLineSchema).optional().default([]),
  })
  .refine((body) => Boolean(body.addressId) !== Boolean(body.newAddress), {
    message: 'Selecione um endereço existente ou informe um novo endereço.',
  });

checkoutRouter.post('/orders', async (req, res) => {
  const userId = req.user!.id;
  const body = orderSchema.parse(req.body);
  if (body.newAddress && !isValidState(body.newAddress.state)) {
    throw new ApiError(400, 'UF inválida para entrega.');
  }
  const order = await createOrder(userId, body);
  res.status(201).json({ order });
});
