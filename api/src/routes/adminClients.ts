import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { Prisma, type Coupon } from '@prisma/client';
import { z } from 'zod';
import { audit } from '../audit';
import { ApiError } from '../errors';
import { prisma } from '../prisma';
import { clientSnapshot, ensureUniqueClientFields, nextClientCode } from '../services/clients';
import { validateNewCard } from '../services/orders';
import { clientCreateSchema } from '../validation';

export const adminClientsRouter = Router();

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

const listQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  status: z.enum(['TODOS', 'ATIVOS', 'INATIVOS']).optional().default('TODOS'),
  sort: z.enum(['nome', 'recentes', 'ranking']).optional().default('nome'),
});

const inactivateSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(200, 'O motivo deve ter no máximo 200 caracteres.')
    .optional()
    .or(z.literal('')),
});

const issueCouponSchema = z
  .object({
    type: z.enum(['TROCA', 'DESCONTO'], {
      errorMap: () => ({ message: 'Escolha o tipo de cupom: troca ou desconto.' }),
    }),
    valueType: z.enum(['VALOR', 'PORCENTAGEM']).optional().default('VALOR'),
    valueCents: z
      .number()
      .int('O valor do cupom deve ser informado em centavos.')
      .positive('O valor do cupom deve ser maior que zero.')
      .optional(),
    percent: z
      .number()
      .int('O percentual deve ser um número inteiro.')
      .min(1, 'O percentual deve ser de pelo menos 1%.')
      .max(100, 'O percentual não pode passar de 100%.')
      .optional(),
  })
  .superRefine((body, ctx) => {
    if (body.valueType === 'VALOR' && !body.valueCents) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['valueCents'],
        message: 'Informe o valor do cupom em reais.',
      });
    }
    if (body.valueType === 'PORCENTAGEM') {
      if (body.type !== 'DESCONTO') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['valueType'],
          message: 'Cupom de troca só pode ter valor em reais.',
        });
      }
      if (!body.percent) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['percent'],
          message: 'Informe o percentual de desconto.',
        });
      }
    }
  });

function randomCouponCode(prefix: string) {
  return `${prefix}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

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

function parseJson(value: string | null) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

async function findClient(id: string) {
  const client = await prisma.user.findUnique({ where: { id } });
  if (!client || client.role !== 'CLIENT') {
    throw new ApiError(404, 'Cliente não encontrado.');
  }
  return client;
}

adminClientsRouter.get('/options', async (_req, res) => {
  const brands = await prisma.brand.findMany({ orderBy: { name: 'asc' } });
  res.json({ brands: brands.map((brand) => ({ id: brand.id, name: brand.name })) });
});

adminClientsRouter.get('/', async (req, res) => {
  const query = listQuerySchema.parse(req.query);
  const digits = query.q.replace(/\D/g, '');
  const where: Prisma.UserWhereInput = { role: 'CLIENT' };

  if (query.status === 'ATIVOS') where.active = true;
  if (query.status === 'INATIVOS') where.active = false;

  if (query.q) {
    const or: Prisma.UserWhereInput[] = [
      { name: { contains: query.q } },
      { email: { contains: query.q } },
      { code: { contains: query.q } },
    ];
    if (digits.length > 0) {
      or.push({ cpf: { contains: digits } }, { phoneNumber: { contains: digits } });
      if (digits.length > 9) {
        or.push({
          phoneArea: digits.slice(0, 2),
          phoneNumber: { contains: digits.slice(-9) },
        });
      }
    }
    where.OR = or;
  }

  const orderBy: Prisma.UserOrderByWithRelationInput[] =
    query.sort === 'recentes'
      ? [{ createdAt: 'desc' }]
      : query.sort === 'ranking'
        ? [{ ranking: 'desc' }, { name: 'asc' }]
        : [{ name: 'asc' }];

  const clients = await prisma.user.findMany({
    where,
    orderBy,
    include: {
      addresses: { where: { type: 'ENTREGA' }, orderBy: { createdAt: 'asc' }, take: 1 },
      _count: { select: { orders: true } },
    },
  });

  res.json({
    total: clients.length,
    clients: clients.map((client) => ({
      id: client.id,
      code: client.code,
      name: client.name,
      email: client.email,
      cpf: client.cpf,
      phoneType: client.phoneType,
      phoneArea: client.phoneArea,
      phoneNumber: client.phoneNumber,
      ranking: client.ranking,
      active: client.active,
      inactivatedAt: client.inactivatedAt,
      inactivatedReason: client.inactivatedReason,
      createdAt: client.createdAt,
      city: client.addresses[0]?.city ?? null,
      state: client.addresses[0]?.state ?? null,
      orderCount: client._count.orders,
    })),
  });
});

adminClientsRouter.get('/:id', async (req, res) => {
  const client = await prisma.user.findUnique({
    where: { id: req.params.id },
    include: {
      addresses: { orderBy: { createdAt: 'asc' } },
      cards: {
        include: { brand: true },
        orderBy: [{ preferred: 'desc' }, { createdAt: 'asc' }],
      },
      coupons: { orderBy: { createdAt: 'asc' } },
      orders: {
        orderBy: { createdAt: 'desc' },
        include: { items: { select: { title: true, quantity: true } } },
      },
    },
  });

  if (!client || client.role !== 'CLIENT') {
    throw new ApiError(404, 'Cliente não encontrado.');
  }

  const logs = await prisma.auditLog.findMany({
    where: { entityId: client.id, entity: 'Client' },
    orderBy: { createdAt: 'desc' },
    take: 20,
    include: { user: { select: { name: true } } },
  });

  const orderCount = client.orders.length;
  const totalSpentCents = client.orders.reduce((sum, order) => sum + order.totalCents, 0);

  res.json({
    client: {
      id: client.id,
      code: client.code,
      name: client.name,
      email: client.email,
      cpf: client.cpf,
      gender: client.gender,
      birthDate: client.birthDate,
      phoneType: client.phoneType,
      phoneArea: client.phoneArea,
      phoneNumber: client.phoneNumber,
      ranking: client.ranking,
      active: client.active,
      inactivatedAt: client.inactivatedAt,
      inactivatedReason: client.inactivatedReason,
      createdAt: client.createdAt,
      addresses: client.addresses.map((address) => ({
        id: address.id,
        label: address.label,
        type: address.type,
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
        createdAt: address.createdAt,
      })),
      cards: client.cards.map((card) => ({
        id: card.id,
        label: card.label,
        brandId: card.brandId,
        brandName: card.brand.name,
        last4: card.last4,
        printedName: card.printedName,
        preferred: card.preferred,
        createdAt: card.createdAt,
      })),
      coupons: client.coupons.map((coupon) => ({
        id: coupon.id,
        code: coupon.code,
        type: coupon.type,
        valueType: coupon.valueType,
        percent: coupon.percent,
        valueCents: coupon.valueCents,
        status: coupon.status,
        expiresAt: coupon.expiresAt,
        createdAt: coupon.createdAt,
      })),
      orders: client.orders.map((order) => ({
        id: order.id,
        number: order.number,
        status: order.status,
        createdAt: order.createdAt,
        totalCents: order.totalCents,
        itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
        titles: order.items.map((item) => item.title),
      })),
      stats: {
        orderCount,
        totalSpentCents,
        availableCoupons: client.coupons.filter((coupon) => coupon.status === 'DISPONIVEL').length,
      },
      auditLogs: logs.map((log) => ({
        id: log.id,
        action: log.action,
        actorName: log.user?.name ?? 'Sistema',
        before: parseJson(log.before),
        after: parseJson(log.after),
        createdAt: log.createdAt,
      })),
    },
  });
});

adminClientsRouter.post('/', async (req, res) => {
  const data = clientCreateSchema.parse(req.body);
  await ensureUniqueClientFields(prisma, data.email, data.cpf);

  const passwordHash = await bcrypt.hash(data.password, 10);

  try {
    const user = await prisma.$transaction(async (tx) => {
      const code = await nextClientCode(tx);
      const created = await tx.user.create({
        data: {
          code,
          name: data.name,
          email: data.email,
          cpf: data.cpf,
          gender: data.gender,
          birthDate: data.birthDate,
          phoneType: data.phoneType,
          phoneArea: data.phoneArea,
          phoneNumber: data.phoneNumber,
          ranking: data.ranking,
          passwordHash,
          role: 'CLIENT',
        },
      });

      await tx.address.createMany({
        data: [
          {
            userId: created.id,
            type: 'RESIDENCIAL',
            label: data.residential.label ?? 'Residencial',
            ...addressFields(data.residential),
          },
          {
            userId: created.id,
            type: 'COBRANCA',
            label: data.billing.label ?? 'Cobrança',
            ...addressFields(data.billing),
          },
          {
            userId: created.id,
            type: 'ENTREGA',
            label: data.delivery.label ?? 'Entrega',
            ...addressFields(data.delivery),
          },
        ],
      });

      let cardInfo: { brand: string; last4: string; preferred: boolean } | null = null;
      if (data.card) {
        const { brand, last4 } = await validateNewCard(tx, data.card);
        const preferred = data.card.preferred ?? true;
        await tx.card.create({
          data: {
            userId: created.id,
            label: data.card.label?.trim() || `${brand.name} final ${last4}`,
            brandId: brand.id,
            last4,
            printedName: data.card.printedName.trim().toUpperCase(),
            preferred,
          },
        });
        cardInfo = { brand: brand.name, last4, preferred };
      }

      await audit(tx, {
        userId: req.user!.id,
        action: 'CLIENT_CREATED',
        entity: 'Client',
        entityId: created.id,
        after: { ...clientSnapshot(created), addressCount: 3, card: cardInfo },
      });

      return created;
    });

    res.status(201).json({ client: { id: user.id, code: user.code } });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(409, 'E-mail, CPF ou código de cliente já cadastrado.');
    }
    throw error;
  }
});

adminClientsRouter.patch('/:id/inactivate', async (req, res) => {
  const client = await findClient(req.params.id);
  if (!client.active) {
    throw new ApiError(409, 'Este cliente já está inativo.');
  }

  const body = inactivateSchema.parse(req.body ?? {});
  const reason = body.reason?.trim() || null;

  const updated = await prisma.user.update({
    where: { id: client.id },
    data: { active: false, inactivatedAt: new Date(), inactivatedReason: reason },
  });

  await audit(prisma, {
    userId: req.user!.id,
    action: 'CLIENT_INACTIVATED',
    entity: 'Client',
    entityId: client.id,
    before: { active: true },
    after: { active: false, reason },
  });

  res.json({ client: clientSnapshot(updated) });
});

adminClientsRouter.patch('/:id/reactivate', async (req, res) => {
  const client = await findClient(req.params.id);
  if (client.active) {
    throw new ApiError(409, 'Este cliente já está ativo.');
  }

  const updated = await prisma.user.update({
    where: { id: client.id },
    data: { active: true, inactivatedAt: null, inactivatedReason: null },
  });

  await audit(prisma, {
    userId: req.user!.id,
    action: 'CLIENT_REACTIVATED',
    entity: 'Client',
    entityId: client.id,
    before: { active: false, reason: client.inactivatedReason },
    after: { active: true },
  });

  res.json({ client: clientSnapshot(updated) });
});

adminClientsRouter.post('/:id/coupons', async (req, res) => {
  const client = await findClient(req.params.id);
  if (!client.active) {
    throw new ApiError(409, 'Reative o cliente antes de emitir cupons.');
  }

  const body = issueCouponSchema.parse(req.body);
  const codePrefix = body.type === 'TROCA' ? 'TROCA' : 'DESC';

  let created: Coupon | null = null;
  for (let attempt = 0; attempt < 5 && !created; attempt += 1) {
    try {
      created = await prisma.coupon.create({
        data: {
          code: randomCouponCode(codePrefix),
          type: body.type === 'TROCA' ? 'TROCA' : 'PROMOCIONAL',
          valueType: body.valueType,
          valueCents: body.valueType === 'VALOR' ? body.valueCents! : 0,
          percent: body.valueType === 'PORCENTAGEM' ? body.percent! : null,
          ownerId: client.id,
        },
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }
  if (!created) {
    throw new ApiError(500, 'Não foi possível gerar um código de cupom. Tente novamente.');
  }

  await audit(prisma, {
    userId: req.user!.id,
    action: 'COUPON_ISSUED',
    entity: 'Client',
    entityId: client.id,
    after: {
      couponId: created.id,
      code: created.code,
      type: created.type,
      valueType: created.valueType,
      valueCents: created.valueCents,
      percent: created.percent,
    },
  });

  res.status(201).json({
    coupon: {
      id: created.id,
      code: created.code,
      type: created.type,
      valueType: created.valueType,
      percent: created.percent,
      valueCents: created.valueCents,
      status: created.status,
      expiresAt: created.expiresAt,
      createdAt: created.createdAt,
    },
  });
});

