import { Router } from 'express';
import { env } from '../env';
import { ApiError } from '../errors';
import { prisma } from '../prisma';
import {
  buildChatRecommendations,
  buildSystemPrompt,
  historyTurns,
  loadOwnConversation,
  mentionedCatalogIds,
  serializeMessage,
  type CatalogProduct,
  type StoredRecommendation,
} from '../services/aiChat';
import {
  emptyMatchReply,
  extractChatRequest,
  isConstrained,
  matchesRequest,
  requestLabel,
  requestRefusal,
} from '../services/chatIntent';
import { classifyChatScope, guardReply } from '../services/chatScope';
import { generateText } from '../services/gemini';
import { formatBRL } from '../services/money';
import { ensureModel, getModelInfo, getProfile, recommendForUser } from '../services/recommendation';
import { aiChatSchema, aiFeedbackSchema } from '../validation';

export const aiRouter = Router();

const TITLE_LIMIT = 70;

// Resposta usada quando o modelo cita título fora da plataforma/gênero pedidos.
function constrainedListReply(items: CatalogProduct[], constraint: string): string {
  const picked = items.slice(0, 4);
  const list = picked
    .map(
      (item) =>
        `${item.title} (${item.platformName}, ${item.genre}) por ${formatBRL(item.priceCents)}`,
    )
    .join('; ');
  const extra =
    items.length > picked.length
      ? ` Há mais ${items.length - picked.length} títulos nesse mesmo filtro no catálogo.`
      : '';
  return `Para ${constraint}, o catálogo ativo tem: ${list}.${extra} Não vou sugerir títulos de outras plataformas ou gêneros.`;
}

function conversationTitle(messages: { role: string; content: string }[]): string {
  const first = messages.find((message) => message.role === 'USER');
  const title = first?.content ?? 'Nova conversa';
  return title.length > TITLE_LIMIT ? `${title.slice(0, TITLE_LIMIT)}…` : title;
}

async function storeAssistantMessage(
  conversationId: string,
  content: string,
  recommendations: StoredRecommendation[],
  modelVersion: number,
) {
  const assistantMessage = await prisma.aiMessage.create({
    data: {
      conversationId,
      role: 'ASSISTANT',
      content,
      recommendations: recommendations.length > 0 ? JSON.stringify(recommendations) : null,
      modelVersion,
    },
  });
  await prisma.aiConversation.update({
    where: { id: conversationId },
    data: { updatedAt: new Date() },
  });
  return assistantMessage;
}

aiRouter.get('/status', (_req, res) => {
  res.json({
    configured: Boolean(env.geminiApiKey),
    model: env.geminiModel,
  });
});

aiRouter.get('/profile', async (req, res) => {
  const { profile, model } = await getProfile(req.user!.id);
  res.json({ profile, modelVersion: model.version });
});

aiRouter.get('/model', async (_req, res) => {
  res.json({ model: await getModelInfo() });
});

aiRouter.post('/model/retrain', async (_req, res) => {
  await ensureModel(true);
  res.json({ model: await getModelInfo() });
});

aiRouter.get('/recommendations', async (req, res) => {
  const limit = Math.min(10, Math.max(1, Number(req.query.limit ?? 5) || 5));
  const { recommendations, profile, model } = await recommendForUser(req.user!.id, limit);
  res.json({ recommendations, profile, modelVersion: model.version });
});

aiRouter.get('/conversations', async (req, res) => {
  const conversations = await prisma.aiConversation.findMany({
    where: { userId: req.user!.id },
    orderBy: { updatedAt: 'desc' },
    take: 20,
    include: {
      _count: { select: { messages: true } },
      messages: {
        orderBy: { createdAt: 'asc' },
        select: { content: true, role: true },
      },
    },
  });

  res.json({
    conversations: conversations.map((conversation) => ({
      id: conversation.id,
      title: conversationTitle(conversation.messages),
      updatedAt: conversation.updatedAt,
      messageCount: conversation._count.messages,
      preview: conversation.messages.at(-1)?.content ?? '',
    })),
  });
});

aiRouter.get('/conversations/:id', async (req, res) => {
  const conversation = await loadOwnConversation(req.params.id, req.user!.id);
  res.json({
    conversation: {
      id: conversation.id,
      title: conversationTitle(conversation.messages),
      createdAt: conversation.createdAt,
      messages: conversation.messages.map(serializeMessage),
    },
  });
});

aiRouter.post('/chat', async (req, res) => {
  const data = aiChatSchema.parse(req.body);

  const existing = data.conversationId
    ? await loadOwnConversation(data.conversationId, req.user!.id)
    : null;

  const conversation =
    existing ??
    (await prisma.aiConversation.create({
      data: { userId: req.user!.id },
      include: { messages: true },
    }));

  const userMessage = await prisma.aiMessage.create({
    data: {
      conversationId: conversation.id,
      role: 'USER',
      content: data.message,
    },
  });

  try {
    const scope = classifyChatScope(data.message);
    if (scope !== 'LOJA') {
      const model = await ensureModel();
      const assistantMessage = await storeAssistantMessage(
        conversation.id,
        guardReply(scope),
        [],
        model.version,
      );
      res.status(201).json({
        conversation: {
          id: conversation.id,
          title: conversationTitle([...conversation.messages, userMessage]),
        },
        message: serializeMessage(assistantMessage),
        model: { version: model.version, name: 'guardrail' },
      });
      return;
    }

    // Plataforma ou gênero que a loja não vende: resposta pronta, sem cards e
    // sem deixar o modelo trocar o pedido por outra plataforma.
    const request = extractChatRequest(data.message);
    const refusal = requestRefusal(request);
    if (refusal) {
      const model = await ensureModel();
      const assistantMessage = await storeAssistantMessage(
        conversation.id,
        refusal,
        [],
        model.version,
      );
      res.status(201).json({
        conversation: {
          id: conversation.id,
          title: conversationTitle([...conversation.messages, userMessage]),
        },
        message: serializeMessage(assistantMessage),
        model: { version: model.version, name: 'filtro-pedido' },
      });
      return;
    }

    const constrained = isConstrained(request);
    const constraint = constrained ? requestLabel(request) : undefined;

    const { recommendations, profile, model } = await recommendForUser(req.user!.id, 10);
    const catalog = await prisma.product.findMany({
      where: { active: true, stock: { gt: 0 } },
      orderBy: { title: 'asc' },
      include: { platform: { select: { name: true, slug: true } } },
      take: 60,
    });

    const fullCatalog: CatalogProduct[] = catalog.map((product) => ({
      id: product.id,
      title: product.title,
      platformName: product.platform.name,
      platformSlug: product.platform.slug,
      genre: product.genre,
      priceCents: product.priceCents,
      coverColor: product.coverColor,
      stock: product.stock,
    }));

    // Só o que atende ao pedido chega ao modelo: catálogo e sugestões já saem
    // filtrados por plataforma e gênero.
    const catalogEntries = constrained
      ? fullCatalog.filter((item) => matchesRequest(item, request))
      : fullCatalog;
    const allowedRecommendations = constrained
      ? recommendations.filter((item) => matchesRequest(item, request))
      : recommendations;

    if (constrained && catalogEntries.length === 0) {
      const assistantMessage = await storeAssistantMessage(
        conversation.id,
        emptyMatchReply(request),
        [],
        model.version,
      );
      res.status(201).json({
        conversation: {
          id: conversation.id,
          title: conversationTitle([...conversation.messages, userMessage]),
        },
        message: serializeMessage(assistantMessage),
        model: { version: model.version, name: 'filtro-catalogo' },
      });
      return;
    }

    const system = buildSystemPrompt({
      userName: req.user!.name,
      profile,
      recommendations: allowedRecommendations,
      catalog: catalogEntries,
      constraint,
    });

    const turns = [
      ...historyTurns(
        conversation.messages.map((message) => ({ role: message.role, content: message.content })),
      ),
      { role: 'user' as const, text: data.message },
    ];

    const answer = await generateText(system, turns);

    // Conferência pós-modelo: se o texto citou algum título do catálogo que não
    // atende ao pedido, a resposta é substituída por uma lista determinística
    // apenas com os títulos permitidos.
    let answerText = answer.text;
    let modelName = answer.model;
    if (constrained) {
      const allowedIds = new Set(catalogEntries.map((item) => item.id));
      const offRequest = mentionedCatalogIds(answer.text, fullCatalog).some(
        (id) => !allowedIds.has(id),
      );
      if (offRequest) {
        answerText = constrainedListReply(catalogEntries, constraint!);
        modelName = 'filtro-catalogo';
      }
    }

    const stored = buildChatRecommendations({
      answer: answerText,
      catalog: catalogEntries,
      recommendations: allowedRecommendations,
    });

    const assistantMessage = await storeAssistantMessage(
      conversation.id,
      answerText,
      stored,
      model.version,
    );

    res.status(201).json({
      conversation: { id: conversation.id, title: conversationTitle([...conversation.messages, userMessage]) },
      message: serializeMessage(assistantMessage),
      model: { version: model.version, name: modelName },
    });
  } catch (error) {
    await prisma.aiMessage.delete({ where: { id: userMessage.id } }).catch(() => undefined);
    if (!existing) {
      const remaining = await prisma.aiMessage
        .count({ where: { conversationId: conversation.id } })
        .catch(() => 1);
      if (remaining === 0) {
        await prisma.aiConversation.delete({ where: { id: conversation.id } }).catch(() => undefined);
      }
    }
    throw error;
  }
});

aiRouter.post('/messages/:id/feedback', async (req, res) => {
  const data = aiFeedbackSchema.parse(req.body);

  const message = await prisma.aiMessage.findUnique({
    where: { id: req.params.id },
    include: { conversation: { select: { userId: true } } },
  });
  if (!message || message.conversation.userId !== req.user!.id) {
    throw new ApiError(404, 'Mensagem não encontrada.');
  }
  if (message.role !== 'ASSISTANT') {
    throw new ApiError(409, 'Só é possível avaliar as respostas do assistente.');
  }

  const updated = await prisma.aiMessage.update({
    where: { id: message.id },
    data: { feedback: data.feedback, feedbackAt: new Date() },
  });

  const model = await ensureModel();

  res.json({
    message: serializeMessage(updated),
    model: { version: model.version, feedbackUsed: model.feedbackUsed, accuracy: model.accuracy },
  });
});
