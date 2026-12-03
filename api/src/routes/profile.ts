import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { audit } from '../audit';
import { prisma } from '../prisma';
import { ApiError } from '../errors';
import { clientSnapshot, ensureUniqueClientFields } from '../services/clients';
import { validateNewCard } from '../services/orders';
import {
  cardInputSchema,
  cardUpdateSchema,
  clientAddressSchema,
  clientUpdateSchema,
  ownPasswordChangeSchema,
} from '../validation';

export const profileRouter = Router();

const ADDRESS_TYPE_REQUIRED: Record<string, string> = {
  RESIDENCIAL: 'residencial',
  COBRANCA: 'de cobrança',
  ENTREGA: 'de entrega',
};

type AddressInput = {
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
};

function addressFields(input: AddressInput) {
  return {
    residenceType: input.residenceType,
    streetType: input.streetType,
    street: input.street,
    number: input.number,
    neighborhood: input.neighborhood,
    zipCode: input.zipCode,
    city: input.city,
    state: input.state,
    country: input.country,
    notes: input.notes?.trim() ? input.notes.trim() : null,
  };
}

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

profileRouter.get('/', async (req, res) => {
  const userId = req.user!.id;

  const [user, addresses, cards, coupons, brands] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId } }),
    prisma.address.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    prisma.card.findMany({
      where: { userId },
      include: { brand: true },
      orderBy: [{ preferred: 'desc' }, { createdAt: 'asc' }],
    }),
    prisma.coupon.findMany({
      where: {
        status: 'DISPONIVEL',
        OR: [{ ownerId: userId }, { type: 'PROMOCIONAL', ownerId: null }],
      },
      orderBy: { valueCents: 'desc' },
    }),
    prisma.brand.findMany({ orderBy: { name: 'asc' } }),
  ]);

  res.json({
    client: {
      code: user.code,
      name: user.name,
      email: user.email,
      cpf: user.cpf,
      gender: user.gender,
      birthDate: user.birthDate,
      phoneType: user.phoneType,
      phoneArea: user.phoneArea,
      phoneNumber: user.phoneNumber,
      ranking: user.ranking,
      createdAt: user.createdAt,
    },
    addresses,
    cards: cards.map((card) => ({
      id: card.id,
      label: card.label,
      brandId: card.brandId,
      brandName: card.brand.name,
      last4: card.last4,
      printedName: card.printedName,
      preferred: card.preferred,
    })),
    coupons: coupons.map((coupon) => ({
      id: coupon.id,
      code: coupon.code,
      type: coupon.type,
      valueType: coupon.valueType,
      percent: coupon.percent,
      valueCents: coupon.valueCents,
      expiresAt: coupon.expiresAt,
    })),
    brands: brands.map((brand) => ({ id: brand.id, name: brand.name })),
  });
});

profileRouter.put('/', async (req, res) => {
  const userId = req.user!.id;
  const data = clientUpdateSchema.parse(req.body);
  const current = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  await ensureUniqueClientFields(prisma, data.email, data.cpf, userId);

  try {
    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        name: data.name,
        email: data.email,
        cpf: data.cpf,
        gender: data.gender,
        birthDate: data.birthDate,
        phoneType: data.phoneType,
        phoneArea: data.phoneArea,
        phoneNumber: data.phoneNumber,
      },
    });

    await audit(prisma, {
      userId,
      action: 'CLIENT_UPDATED',
      entity: 'Client',
      entityId: userId,
      before: clientSnapshot(current),
      after: clientSnapshot(updated),
    });

    res.json({ client: clientSnapshot(updated) });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(409, 'E-mail ou CPF já cadastrado para outro usuário.');
    }
    throw error;
  }
});

profileRouter.post('/addresses', async (req, res) => {
  const userId = req.user!.id;
  const data = clientAddressSchema.parse(req.body);
  const created = await prisma.address.create({
    data: {
      userId,
      type: data.type,
      label: data.label,
      ...addressFields(data),
    },
  });
  await audit(prisma, {
    userId,
    action: 'ADDRESS_CREATED',
    entity: 'Address',
    entityId: created.id,
    after: created,
  });
  res.status(201).json({ address: created });
});

profileRouter.put('/addresses/:id', async (req, res) => {
  const userId = req.user!.id;
  const address = await prisma.address.findUnique({ where: { id: req.params.id } });
  if (!address || address.userId !== userId) throw new ApiError(404, 'Endereço não encontrado.');

  const data = clientAddressSchema.parse(req.body);

  if (address.type !== data.type) {
    const sameType = await prisma.address.count({ where: { userId, type: address.type } });
    if (sameType <= 1) {
      throw new ApiError(
        409,
        `Mantenha pelo menos um endereço ${ADDRESS_TYPE_REQUIRED[address.type] ?? 'de cada tipo'}.`,
      );
    }
  }

  const updated = await prisma.address.update({
    where: { id: address.id },
    data: { type: data.type, label: data.label, ...addressFields(data) },
  });

  await audit(prisma, {
    userId,
    action: 'ADDRESS_UPDATED',
    entity: 'Address',
    entityId: address.id,
    before: address,
    after: updated,
  });

  res.json({ address: updated });
});

profileRouter.post('/cards', async (req, res) => {
  const userId = req.user!.id;
  const data = cardInputSchema.parse(req.body);
  const { brand, last4 } = await validateNewCard(prisma, {
    brandId: data.brandId,
    number: data.number,
    printedName: data.printedName,
    securityCode: data.securityCode,
  });

  // O número completo e o CVV são validados e descartados; guardamos só a
  // bandeira, o nome impresso e os 4 últimos dígitos.
  const cardCount = await prisma.card.count({ where: { userId } });
  const preferred = data.preferred ?? cardCount === 0;
  const created = await prisma.$transaction(async (tx) => {
    if (preferred) {
      await tx.card.updateMany({ where: { userId }, data: { preferred: false } });
    }
    return tx.card.create({
      data: {
        userId,
        label: data.label?.trim() || `${brand.name} final ${last4}`,
        brandId: brand.id,
        last4,
        printedName: data.printedName.trim().toUpperCase(),
        preferred,
      },
    });
  });
  await audit(prisma, {
    userId,
    action: 'CARD_CREATED',
    entity: 'Card',
    entityId: created.id,
    after: { brand: brand.name, last4, label: created.label },
  });
  res.status(201).json({
    card: {
      id: created.id,
      label: created.label,
      brandId: created.brandId,
      brandName: brand.name,
      last4: created.last4,
      printedName: created.printedName,
      preferred: created.preferred,
    },
  });
});

profileRouter.patch('/cards/:id', async (req, res) => {
  const userId = req.user!.id;
  const card = await prisma.card.findUnique({
    where: { id: req.params.id },
    include: { brand: true },
  });
  if (!card || card.userId !== userId) throw new ApiError(404, 'Cartão não encontrado.');

  const data = cardUpdateSchema.parse(req.body);
  if (data.preferred === false && card.preferred) {
    throw new ApiError(400, 'Escolha outro cartão como preferencial.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (data.preferred) {
      await tx.card.updateMany({
        where: { userId, id: { not: card.id } },
        data: { preferred: false },
      });
    }
    return tx.card.update({
      where: { id: card.id },
      data: {
        ...(data.label !== undefined ? { label: data.label } : {}),
        ...(data.preferred !== undefined ? { preferred: data.preferred } : {}),
      },
    });
  });

  await audit(prisma, {
    userId,
    action: 'CARD_UPDATED',
    entity: 'Card',
    entityId: card.id,
    before: { label: card.label, preferred: card.preferred },
    after: { label: updated.label, preferred: updated.preferred },
  });

  res.json({
    card: {
      id: updated.id,
      label: updated.label,
      brandId: card.brand.id,
      brandName: card.brand.name,
      last4: updated.last4,
      printedName: updated.printedName,
      preferred: updated.preferred,
      createdAt: updated.createdAt,
    },
  });
});

profileRouter.get('/brands', async (_req, res) => {
  const brands = await prisma.brand.findMany({ orderBy: { name: 'asc' } });
  res.json({ brands: brands.map((brand) => ({ id: brand.id, name: brand.name })) });
});

profileRouter.post('/password', async (req, res) => {
  const userId = req.user!.id;
  const data = ownPasswordChangeSchema.parse(req.body);

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await bcrypt.compare(data.currentPassword, user.passwordHash))) {
    throw new ApiError(400, 'Senha atual incorreta.');
  }

  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: await bcrypt.hash(data.password, 10) },
  });

  await audit(prisma, {
    userId,
    action: 'PASSWORD_CHANGED',
    entity: 'User',
    entityId: userId,
    after: { passwordChanged: true, changedAt: new Date() },
  });

  res.status(204).end();
});

profileRouter.delete('/addresses/:id', async (req, res) => {
  const userId = req.user!.id;
  const address = await prisma.address.findUnique({ where: { id: req.params.id } });
  if (!address || address.userId !== userId) throw new ApiError(404, 'Endereço não encontrado.');

  const sameType = await prisma.address.count({ where: { userId, type: address.type } });
  if (sameType <= 1) {
    throw new ApiError(
      409,
      `Mantenha pelo menos um endereço ${ADDRESS_TYPE_REQUIRED[address.type] ?? 'de cada tipo'}.`,
    );
  }

  await prisma.address.delete({ where: { id: address.id } });
  await audit(prisma, {
    userId,
    action: 'ADDRESS_DELETED',
    entity: 'Address',
    entityId: address.id,
    before: address,
  });
  res.status(204).end();
});

profileRouter.delete('/cards/:id', async (req, res) => {
  const userId = req.user!.id;
  const card = await prisma.card.findUnique({ where: { id: req.params.id } });
  if (!card || card.userId !== userId) throw new ApiError(404, 'Cartão não encontrado.');

  await prisma.$transaction(async (tx) => {
    await tx.card.delete({ where: { id: card.id } });
    if (card.preferred) {
      const next = await tx.card.findFirst({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      });
      if (next) {
        await tx.card.update({ where: { id: next.id }, data: { preferred: true } });
      }
    }
  });

  await audit(prisma, {
    userId,
    action: 'CARD_DELETED',
    entity: 'Card',
    entityId: card.id,
    before: { last4: card.last4, label: card.label },
  });
  res.status(204).end();
});
