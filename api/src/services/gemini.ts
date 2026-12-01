import { env } from '../env';
import { ApiError } from '../errors';

export type ChatTurn = { role: 'user' | 'model'; text: string };

const FALLBACK_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.6-flash',
  'gemini-3.7-flash',
  'gemini-3.8-flash',
  'gemini-flash-latest',
];

// Uma mensagem pode passar por vários modelos reserva quando o principal está
// instável. Os limites abaixo evitam que o cliente espere indefinidamente:
// cada tentativa tem no máximo 10s e a cadeia inteira no máximo 45s.
const MODEL_TIMEOUT_MS = 10_000;
const REQUEST_BUDGET_MS = 45_000;
const MODEL_COOLDOWN_MS = 5 * 60_000;

// Modelo que acabou de falhar fica em espera por alguns minutos, para não
// custar 10s de espera em toda mensagem durante uma instabilidade do provedor.
// O último modelo que respondeu também passa a ser tentado primeiro, então uma
// instabilidade do modelo principal não atrasa as mensagens seguintes.
// O estado é por processo, como o restante da API.
const modelCooldownUntil = new Map<string, number>();
let preferredModel: string | null = null;

function modelCandidates(): string[] {
  return [...new Set([env.geminiModel, ...FALLBACK_MODELS].filter(Boolean))];
}

function orderedCandidates(): string[] {
  const now = Date.now();
  const all = modelCandidates();
  const preferred =
    preferredModel && (modelCooldownUntil.get(preferredModel) ?? 0) <= now ? [preferredModel] : [];
  const others = all.filter((model) => !preferred.includes(model));
  const ready = others.filter((model) => (modelCooldownUntil.get(model) ?? 0) <= now);
  const cooling = others.filter((model) => (modelCooldownUntil.get(model) ?? 0) > now);
  return [...preferred, ...ready, ...cooling];
}

type GeminiPayload = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  promptFeedback?: { blockReason?: string };
  error?: { code?: number; message?: string; status?: string };
};

export async function generateText(system: string, turns: ChatTurn[]): Promise<{ text: string; model: string }> {
  if (!env.geminiApiKey) {
    throw new ApiError(
      503,
      'O chat com IA ainda não está configurado. Defina GEMINI_API_KEY em api/.env e reinicie a API.',
    );
  }

  const deadline = Date.now() + REQUEST_BUDGET_MS;
  let lastError: ApiError | null = null;

  for (const model of orderedCandidates()) {
    const remaining = deadline - Date.now();
    if (remaining < 2_000) break;

    let response: Response;
    try {
      response = await fetch(`${env.geminiBaseUrl}/models/${model}:generateContent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.geminiApiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: turns.map((turn) => ({ role: turn.role, parts: [{ text: turn.text }] })),
          generationConfig: { temperature: 0.7, topP: 0.9, maxOutputTokens: 2048 },
        }),
        signal: AbortSignal.timeout(Math.min(MODEL_TIMEOUT_MS, remaining)),
      });
    } catch {
      // Falha de rede ou tempo esgotado em um modelo não deve abortar a cadeia:
      // registra, coloca o modelo em espera e tenta o próximo candidato.
      modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
      lastError = new ApiError(502, `Não foi possível contatar o serviço de IA (${model}).`);
      console.warn(
        `[ia] ${model} não respondeu em ${Math.round(Math.min(MODEL_TIMEOUT_MS, remaining) / 1000)}s; tentando o próximo modelo.`,
      );
      continue;
    }

    const payload = (await response.json().catch(() => null)) as GeminiPayload | null;

    if (response.ok) {
      const text = payload?.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? '')
        .join('')
        .trim();
      if (text) {
        modelCooldownUntil.delete(model);
        preferredModel = model;
        return { text, model };
      }
      if (payload?.promptFeedback?.blockReason) {
        throw new ApiError(422, 'O conteúdo da mensagem foi bloqueado pelo filtro de segurança do provedor.');
      }
      modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
      lastError = new ApiError(502, `A IA não retornou uma resposta válida (${model}).`);
      continue;
    }

    const message = payload?.error?.message ?? '';

    if (response.status === 429) {
      throw new ApiError(429, 'Limite de uso gratuito da IA atingido. Aguarde um instante e tente novamente.');
    }
    if (response.status === 400 && /api key not valid|api_key_invalid/i.test(message)) {
      throw new ApiError(503, 'A chave GEMINI_API_KEY configurada é inválida.');
    }
    if (
      response.status === 404 ||
      response.status === 500 ||
      response.status === 503 ||
      /not found|not supported|high demand|unavailable/i.test(message)
    ) {
      modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
      lastError = new ApiError(502, `Modelo de IA indisponível (${model}).`);
      continue;
    }
    if (response.status === 401 || response.status === 403) {
      throw new ApiError(503, 'A chave de IA não tem permissão para usar este modelo.');
    }

    throw new ApiError(502, 'O serviço de IA retornou um erro. Tente novamente em instantes.');
  }

  throw lastError ?? new ApiError(502, 'O serviço de IA está lento neste momento. Tente novamente em instantes.');
}
