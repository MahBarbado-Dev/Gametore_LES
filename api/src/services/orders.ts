import { Prisma } from '@prisma/client';
import type { Brand } from '@prisma/client';
import { ApiError } from '../errors';
import { audit } from '../audit';
import { prisma } from '../prisma';
import { CART_EXPIRED_MESSAGE, prepareCart } from './cart';
import { planCoupons } from './coupons';
import { formatBRL } from './money';
import { shippingCentsFor } from './shipping';

const CARD_MIN_CENTS = 1000;

export interface NewAddressInput {
  residenceType: string;
  streetType: string;
  street: string;
  number: string;
  neighborhood: string;
  zipCode: string;
  city: string;
  state: string;
  country: string;
  notes?: string | null;
  label?: string | null;
}

export interface NewCardInput {
  brandId: string;
  number: string;
  printedName: string;
  securityCode: string;
  label?: string | null;
  saveToProfile?: boolean;
}

export interface CardLineInput {
  cardId?: string;
  newCard?: NewCardInput;
  amountCents: number;
}

export interface CreateOrderInput {
  addressId?: string;
  newAddress?: NewAddressInput;
  saveAddressToProfile?: boolean;
  couponIds: string[];
  cards: CardLineInput[];
}

export const orderInclude = {
  items: true,
  cardPayments: true,
  couponUsages: { include: { coupon: true } },
  generatedExchange: true,
} satisfies Prisma.OrderInclude;

export type FullOrder = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

export function normalizeCardNumber(raw: string): string {
  return raw.replace(/\D/g, '');
}

type CardValidatorDb = {
  brand: {
    findUnique(args: Prisma.BrandFindUniqueArgs): Promise<Brand | null>;
  };
};

export async function validateNewCard(db: CardValidatorDb, input: NewCardInput) {
  const number = normalizeCardNumber(input.number);
  if (number.length < 13 || number.length > 19) {
    throw new ApiError(400, 'Número do cartão inválido. Informe de 13 a 19 dígitos.');
  }
  if (!/^\d{3,4}$/.test(input.securityCode)) {
    throw new ApiError(400, 'Código de segurança inválido. Informe 3 ou 4 dígitos.');
  }
  if (input.printedName.trim().length < 3) {
    throw new ApiError(400, 'Nome impresso no cartão é obrigatório.');
  }
  const brand = await db.brand.findUnique({ where: { id: input.brandId } });
  if (!brand) {
    throw new ApiError(400, 'Bandeira de cartão não registrada no sistema (RN0025).');
  }
  return { brand, number, last4: number.slice(-4) };
}

export async function createOrder(userId: string, input: CreateOrderInput) {
  const prepared = await prepareCart(userId);
  if (prepared.expired) throw new ApiError(409, CART_EXPIRED_MESSAGE);

  return prisma.$transaction(async (tx) => {
    const cart = await tx.cart.findUnique({
      where: { userId },
      include: { items: { include: { product: { include: { platform: true } } } } },
    });

    if (!cart || cart.items.length === 0) {
      throw new ApiError(400, 'Carrinho vazio. Adicione um jogo antes de finalizar a compra.');
    }

    if (!cart.expiresAt || cart.expiresAt.getTime() <= Date.now()) {
      throw new ApiError(409, CART_EXPIRED_MESSAGE);
    }

    let addressSnapshot: NewAddressInput;
    if (input.addressId) {
      const address = await tx.address.findUnique({ where: { id: input.addressId } });
      if (!address || address.userId !== userId) {
        throw new ApiError(404, 'Endereço de entrega não encontrado.');
      }
      if (address.type !== 'ENTREGA') {
        throw new ApiError(400, 'Selecione um endereço de entrega para finalizar a compra.');
      }
      addressSnapshot = {
        residenceType: address.residenceType,
        streetType: address.streetType,
        street: address.street,
        number: address.number,
        neighborhood: address.neighborhood,
        zipCode: address.zipCode,
        city: address.city,
        state: address.state,
        country: address.country,
        notes: address.notes,
      };
    } else if (input.newAddress) {
      if (input.saveAddressToProfile && !input.newAddress.label?.trim()) {
        throw new ApiError(400, 'Informe um nome curto para salvar o novo endereço no perfil (RF0026).');
      }
      addressSnapshot = input.newAddress;
      if (input.saveAddressToProfile) {
        const created = await tx.address.create({
          data: {
            userId,
            label: input.newAddress.label!.trim(),
            type: 'ENTREGA',
            residenceType: input.newAddress.residenceType,
            streetType: input.newAddress.streetType,
            street: input.newAddress.street,
            number: input.newAddress.number,
            neighborhood: input.newAddress.neighborhood,
            zipCode: input.newAddress.zipCode,
            city: input.newAddress.city,
            state: input.newAddress.state.toUpperCase(),
            country: input.newAddress.country,
            notes: input.newAddress.notes ?? null,
          },
        });
        await audit(tx, {
          userId,
          action: 'ADDRESS_CREATED',
          entity: 'Address',
          entityId: created.id,
          after: created,
        });
      }
    } else {
      throw new ApiError(400, 'Selecione ou informe um endereço de entrega.');
    }

    let subtotalCents = 0;
    let itemCount = 0;
    const reservationNow = new Date();
    for (const item of cart.items) {
      const reservedByOthers = await tx.cartItem.aggregate({
        where: {
          productId: item.productId,
          cartId: { not: cart.id },
          cart: { expiresAt: { gt: reservationNow } },
        },
        _sum: { quantity: true },
      });
      const available = item.product.stock - (reservedByOthers._sum.quantity ?? 0);
      if (!item.product.active || available < item.quantity) {
        throw new ApiError(
          409,
          `Estoque insuficiente para "${item.product.title}". Ajuste a quantidade no carrinho.`,
        );
      }
      subtotalCents += item.product.priceCents * item.quantity;
      itemCount += item.quantity;
    }

    const shippingCents = shippingCentsFor(addressSnapshot.state.toUpperCase(), itemCount);
    const totalCents = subtotalCents + shippingCents;

    const plan = await planCoupons(tx, userId, input.couponIds, totalCents);
    const remainingCents = totalCents - plan.appliedCents;

    const cardIds = input.cards.map((line) => line.cardId).filter((id): id is string => Boolean(id));
    const savedCards = cardIds.length
      ? await tx.card.findMany({ where: { id: { in: cardIds } }, include: { brand: true } })
      : [];
    const savedCardMap = new Map(savedCards.map((card) => [card.id, card]));

    const cardSnapshots: { brandName: string; last4: string; printedName: string; amountCents: number }[] = [];

    for (const line of input.cards) {
      if (!Number.isInteger(line.amountCents) || line.amountCents <= 0) {
        throw new ApiError(400, 'O valor de cada cartão deve ser maior que zero.');
      }
      if (line.cardId && line.newCard) {
        throw new ApiError(400, 'Selecione um cartão existente ou cadastre um novo, não os dois.');
      }

      if (line.cardId) {
        const card = savedCardMap.get(line.cardId);
        if (!card || card.userId !== userId) {
          throw new ApiError(404, 'Cartão de crédito não encontrado no perfil do cliente.');
        }
        cardSnapshots.push({
          brandName: card.brand.name,
          last4: card.last4,
          printedName: card.printedName,
          amountCents: line.amountCents,
        });
      } else if (line.newCard) {
        const { brand, last4 } = await validateNewCard(tx, line.newCard);
        if (line.newCard.saveToProfile) {
          const created = await tx.card.create({
            data: {
              userId,
              label: line.newCard.label?.trim() || `${brand.name} final ${last4}`,
              brandId: brand.id,
              last4,
              printedName: line.newCard.printedName.trim().toUpperCase(),
            },
          });
          await audit(tx, {
            userId,
            action: 'CARD_CREATED',
            entity: 'Card',
            entityId: created.id,
            after: { brand: brand.name, last4: created.last4, label: created.label },
          });
        }
        cardSnapshots.push({
          brandName: brand.name,
          last4,
          printedName: line.newCard.printedName.trim().toUpperCase(),
          amountCents: line.amountCents,
        });
      } else {
        throw new ApiError(400, 'Forma de pagamento com cartão inválida.');
      }
    }

    if (remainingCents === 0 && cardSnapshots.length > 0) {
      throw new ApiError(400, 'Os cupons já cobrem todo o valor da compra; remova os cartões.');
    }
    if (remainingCents > 0 && cardSnapshots.length === 0) {
      throw new ApiError(
        400,
        `Faltam ${formatBRL(remainingCents)} a pagar. Selecione pelo menos um cartão de crédito.`,
      );
    }

    const cardsTotalCents = cardSnapshots.reduce((sum, card) => sum + card.amountCents, 0);
    if (cardsTotalCents !== remainingCents) {
      throw new ApiError(
        400,
        `A soma dos cartões (${formatBRL(cardsTotalCents)}) deve ser igual ao valor restante (${formatBRL(remainingCents)}).`,
      );
    }

    if (plan.appliedCents === 0) {
      const belowMinimum = cardSnapshots.find((card) => card.amountCents < CARD_MIN_CENTS);
      if (belowMinimum) {
        throw new ApiError(
          400,
          `Cada cartão deve ter no mínimo ${formatBRL(CARD_MIN_CENTS)} quando não há cupons (RN0034).`,
        );
      }
    }

    const orderCount = await tx.order.count();
    const number = `PED-${new Date().getFullYear()}-${String(orderCount + 1).padStart(4, '0')}`;

    const order = await tx.order.create({
      data: {
        number,
        userId,
        status: 'EM_ABERTO',
        subtotalCents,
        shippingCents,
        totalCents,
        couponAppliedCents: plan.appliedCents,
        cardsTotalCents,
        exchangeCouponCents: plan.exchangeCents,
        addressResidenceType: addressSnapshot.residenceType,
        addressStreetType: addressSnapshot.streetType,
        addressStreet: addressSnapshot.street,
        addressNumber: addressSnapshot.number,
        addressNeighborhood: addressSnapshot.neighborhood,
        addressZipCode: addressSnapshot.zipCode,
        addressCity: addressSnapshot.city,
        addressState: addressSnapshot.state.toUpperCase(),
        addressCountry: addressSnapshot.country,
        addressNotes: addressSnapshot.notes ?? null,
        items: {
          create: cart.items.map((item) => ({
            productId: item.productId,
            title: item.product.title,
            platformName: item.product.platform.name,
            unitPriceCents: item.product.priceCents,
            quantity: item.quantity,
            totalCents: item.product.priceCents * item.quantity,
          })),
        },
        cardPayments: { create: cardSnapshots },
      },
      include: orderInclude,
    });

    for (const line of plan.lines) {
      const coupon = line.coupon;
      const updated = await tx.coupon.updateMany({
        where: { id: coupon.id, status: 'DISPONIVEL' },
        data: { status: 'USADO', usedAt: new Date() },
      });
      if (updated.count !== 1) {
        throw new ApiError(409, `O cupom ${coupon.code} acabou de ser utilizado. Tente novamente.`);
      }
      await tx.couponUsage.create({
        data: { orderId: order.id, couponId: coupon.id, valueCents: line.valueCents },
      });
      await audit(tx, {
        userId,
        action: 'COUPON_USED',
        entity: 'Coupon',
        entityId: coupon.id,
        before: { status: coupon.status, code: coupon.code },
        after: { status: 'USADO', order: number, valueCents: line.valueCents },
      });
    }

    if (plan.exchangeCents > 0) {
      const exchangeCoupon = await tx.coupon.create({
        data: {
          code: `TROCA-${number}`,
          type: 'TROCA',
          valueCents: plan.exchangeCents,
          ownerId: userId,
          generatedByOrderId: order.id,
        },
      });
      await audit(tx, {
        userId,
        action: 'EXCHANGE_COUPON_CREATED',
        entity: 'Coupon',
        entityId: exchangeCoupon.id,
        after: { code: exchangeCoupon.code, valueCents: exchangeCoupon.valueCents },
      });
    }

    await audit(tx, {
      userId,
      action: 'ORDER_CREATED',
      entity: 'Order',
      entityId: order.id,
      after: {
        number: order.number,
        status: order.status,
        totalCents: order.totalCents,
        couponAppliedCents: order.couponAppliedCents,
        cardsTotalCents: order.cardsTotalCents,
      },
    });

    for (const item of cart.items) {
      const decremented = await tx.product.updateMany({
        where: { id: item.productId, stock: { gte: item.quantity } },
        data: { stock: { decrement: item.quantity } },
      });
      if (decremented.count !== 1) {
        throw new ApiError(
          409,
          `Estoque insuficiente para "${item.product.title}". Ajuste a quantidade no carrinho.`,
        );
      }
      await audit(tx, {
        userId,
        action: 'PRODUCT_STOCK_DECREMENTED',
        entity: 'Product',
        entityId: item.productId,
        before: { stock: item.product.stock },
        after: { stock: item.product.stock - item.quantity, order: number },
      });
    }

    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await tx.cart.update({ where: { id: cart.id }, data: { expiresAt: null } });

    const full = await tx.order.findUniqueOrThrow({ where: { id: order.id }, include: orderInclude });
    return serializeOrder(full);
  });
}

export function serializeOrder(order: FullOrder) {
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    createdAt: order.createdAt,
    subtotalCents: order.subtotalCents,
    shippingCents: order.shippingCents,
    totalCents: order.totalCents,
    couponAppliedCents: order.couponAppliedCents,
    cardsTotalCents: order.cardsTotalCents,
    exchangeCouponCents: order.exchangeCouponCents,
    address: {
      residenceType: order.addressResidenceType,
      streetType: order.addressStreetType,
      street: order.addressStreet,
      number: order.addressNumber,
      neighborhood: order.addressNeighborhood,
      zipCode: order.addressZipCode,
      city: order.addressCity,
      state: order.addressState,
      country: order.addressCountry,
      notes: order.addressNotes,
    },
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      title: item.title,
      platformName: item.platformName,
      unitPriceCents: item.unitPriceCents,
      quantity: item.quantity,
      totalCents: item.totalCents,
      exchangeStatus: item.exchangeStatus,
      exchangeQuantity: item.exchangeQuantity,
      exchangeReason: item.exchangeReason,
      exchangeRequestedAt: item.exchangeRequestedAt,
      exchangeUpdatedAt: item.exchangeUpdatedAt,
      exchangeRestocked: item.exchangeRestocked,
    })),
    cardPayments: order.cardPayments.map((card) => ({
      id: card.id,
      brandName: card.brandName,
      last4: card.last4,
      printedName: card.printedName,
      amountCents: card.amountCents,
    })),
    coupons: order.couponUsages.map((usage) => ({
      id: usage.id,
      code: usage.coupon.code,
      type: usage.coupon.type,
      valueType: usage.coupon.valueType,
      percent: usage.coupon.percent,
      valueCents: usage.valueCents,
    })),
    generatedCoupon: order.generatedExchange
      ? {
          id: order.generatedExchange.id,
          code: order.generatedExchange.code,
          valueCents: order.generatedExchange.valueCents,
          type: order.generatedExchange.type,
        }
      : null,
  };
}
