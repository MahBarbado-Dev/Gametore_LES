import { z } from 'zod';
import { isValidCpf, normalizeCpf } from './services/clients';
import { isValidState } from './services/shipping';

export const ufSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{2}$/, 'UF deve ter 2 letras.')
  .transform((value) => value.toUpperCase())
  .refine(isValidState, 'UF não aceita para entrega.');

export const addressBaseSchema = z.object({
  residenceType: z.string().trim().min(1, 'Tipo de residência é obrigatório.'),
  streetType: z.string().trim().min(1, 'Tipo de logradouro é obrigatório.'),
  street: z.string().trim().min(1, 'Logradouro é obrigatório.'),
  number: z.string().trim().min(1, 'Número é obrigatório.'),
  neighborhood: z.string().trim().min(1, 'Bairro é obrigatório.'),
  zipCode: z.string().trim().min(8, 'CEP é obrigatório.'),
  city: z.string().trim().min(1, 'Cidade é obrigatória.'),
  state: ufSchema,
  country: z.string().trim().min(1, 'País é obrigatório.'),
  notes: z.string().trim().max(200).optional().or(z.literal('')),
});

export const cardBaseSchema = z.object({
  brandId: z.string().min(1, 'Bandeira é obrigatória.'),
  number: z.string().trim().min(13, 'Número do cartão é obrigatório.'),
  printedName: z.string().trim().min(3, 'Nome impresso é obrigatório.'),
  securityCode: z.string().trim().min(3, 'Código de segurança é obrigatório.'),
});

export const cpfSchema = z
  .string()
  .trim()
  .transform(normalizeCpf)
  .refine((value) => value.length === 11, 'CPF deve ter 11 dígitos.')
  .refine(isValidCpf, 'CPF inválido.');

export const strongPasswordSchema = z
  .string()
  .min(8, 'A senha deve ter pelo menos 8 caracteres.')
  .regex(/[A-Z]/, 'A senha deve ter pelo menos uma letra maiúscula.')
  .regex(/[a-z]/, 'A senha deve ter pelo menos uma letra minúscula.')
  .regex(/[^A-Za-z0-9]/, 'A senha deve ter pelo menos um símbolo.');

const birthDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data de nascimento no formato AAAA-MM-DD.')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value &&
      date < new Date()
    );
  }, 'Data de nascimento inválida.')
  .transform((value) => new Date(`${value}T00:00:00.000Z`));

export const clientBaseSchema = z.object({
  name: z.string().trim().min(3, 'Nome deve ter pelo menos 3 caracteres.').max(120),
  email: z.string().trim().toLowerCase().email('E-mail inválido.'),
  cpf: cpfSchema,
  gender: z.string().trim().min(1, 'Gênero é obrigatório.').max(40),
  birthDate: birthDateSchema,
  phoneType: z.string().trim().min(1, 'Tipo de telefone é obrigatório.').max(30),
  phoneArea: z.string().trim().regex(/^\d{2}$/, 'DDD deve ter 2 dígitos.'),
  phoneNumber: z
    .string()
    .trim()
    .regex(/^\d{8,9}$/, 'Telefone deve ter 8 ou 9 dígitos, sem formatação.'),
  ranking: z.coerce
    .number()
    .int('Ranking deve ser um número inteiro.')
    .min(0, 'Ranking não pode ser negativo.')
    .default(0),
});

const clientAddressInputSchema = addressBaseSchema.extend({
  label: z.string().trim().min(2, 'Informe um nome curto para o endereço.').max(40).optional(),
});

export const cardInputSchema = cardBaseSchema.extend({
  label: z.string().trim().max(40).optional().or(z.literal('')),
  preferred: z.boolean().optional(),
});

export const clientCreateSchema = clientBaseSchema
  .extend({
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirme a senha.'),
    residential: clientAddressInputSchema,
    billing: clientAddressInputSchema,
    delivery: clientAddressInputSchema,
    card: cardInputSchema.nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'A confirmação da senha não confere.',
      });
    }
  });

export const clientUpdateSchema = clientBaseSchema.omit({ ranking: true });

export const clientAddressSchema = addressBaseSchema.extend({
  label: z.string().trim().min(2, 'Informe um nome curto para o endereço.').max(40),
  type: z.enum(['RESIDENCIAL', 'COBRANCA', 'ENTREGA'], {
    errorMap: () => ({ message: 'Tipo de endereço inválido.' }),
  }),
});

export const cardUpdateSchema = z
  .object({
    label: z.string().trim().min(2, 'Informe um nome curto para o cartão.').max(40).optional(),
    preferred: z.boolean().optional(),
  })
  .refine((data) => data.label !== undefined || data.preferred !== undefined, {
    message: 'Informe o novo nome ou a preferência do cartão.',
  });

const passwordPairSchema = z.object({
  password: strongPasswordSchema,
  confirmPassword: z.string().min(1, 'Confirme a nova senha.'),
});

function refinePassword(
  data: { password: string; confirmPassword: string },
  ctx: z.RefinementCtx,
) {
  if (data.password !== data.confirmPassword) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['confirmPassword'],
      message: 'A confirmação da senha não confere.',
    });
  }
}

export const passwordResetSchema = passwordPairSchema.superRefine(refinePassword);

export const ownPasswordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, 'Informe a senha atual.'),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirme a nova senha.'),
  })
  .superRefine(refinePassword);

export const orderStatusUpdateSchema = z.object({
  status: z.enum(['PAGAMENTO_REALIZADO', 'EM_TRANSITO', 'ENTREGUE'], {
    errorMap: () => ({ message: 'Status de pedido inválido.' }),
  }),
});

export const exchangeRequestSchema = z.object({
  reason: z.string().trim().max(300).optional().or(z.literal('')),
  quantity: z
    .coerce.number()
    .int('A quantidade em troca deve ser um número inteiro.')
    .min(1, 'Escolha pelo menos uma unidade para trocar.')
    .max(99, 'Quantidade de troca inválida.')
    .optional(),
});

export const exchangeClientUpdateSchema = z.object({
  status: z.literal('ITEM_ENVIADO', {
    errorMap: () => ({ message: 'O cliente pode apenas marcar o item como enviado.' }),
  }),
});

export const exchangeAdminUpdateSchema = z
  .object({
    status: z.enum(
      ['TROCA_AUTORIZADA', 'TROCA_NEGADA', 'ITEM_RECEBIDO', 'TROCA_PROCESSADA'],
      { errorMap: () => ({ message: 'Status de troca inválido.' }) },
    ),
    restock: z.boolean().optional(),
  })
  .refine((data) => data.status !== 'ITEM_RECEBIDO' || data.restock !== undefined, {
    message: 'Informe se os itens devem retornar ao estoque.',
    path: ['restock'],
  });

export const orderListQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  status: z
    .enum(['TODOS', 'EM_ABERTO', 'PAGAMENTO_REALIZADO', 'EM_TRANSITO', 'ENTREGUE', 'CANCELADO'])
    .optional()
    .default('TODOS'),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).optional().default(10),
});

export const exchangeListQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  status: z
    .enum(['TODOS', 'TROCA_SOLICITADA', 'TROCA_AUTORIZADA', 'TROCA_NEGADA', 'ITEM_ENVIADO', 'ITEM_RECEBIDO', 'TROCA_PROCESSADA'])
    .optional()
    .default('TODOS'),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).optional().default(10),
});

export const aiChatSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Escreva uma mensagem para o assistente.')
    .max(800, 'A mensagem deve ter no máximo 800 caracteres.'),
  conversationId: z.string().trim().min(1).optional(),
});

export const aiFeedbackSchema = z.object({
  feedback: z.enum(['UTIL', 'NAO_UTIL'], {
    errorMap: () => ({ message: 'Avaliação inválida.' }),
  }),
});
