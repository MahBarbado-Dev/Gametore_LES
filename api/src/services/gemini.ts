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

function modelCandidates(): string[] {
  return [...new Set([env.geminiModel, ...FALLBACK_MODELS].filter(Boolean))];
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

  let lastError: ApiError | null = null;

  for (const model of modelCandidates()) {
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
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      // Falha de rede ou tempo esgotado em um modelo não deve abortar a cadeia:
      // registra e tenta o próximo candidato antes de desistir.
      lastError = new ApiError(502, `Não foi possível contatar o serviço de IA (${model}).`);
      continue;
    }

    const payload = (await response.json().catch(() => null)) as GeminiPayload | null;

    if (response.ok) {
      const text = payload?.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? '')
        .join('')
        .trim();
      if (text) return { text, model };
      if (payload?.promptFeedback?.blockReason) {
        throw new ApiError(422, 'O conteúdo da mensagem foi bloqueado pelo filtro de segurança do provedor.');
      }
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
      lastError = new ApiError(502, `Modelo de IA indisponível (${model}).`);
      continue;
    }
    if (response.status === 401 || response.status === 403) {
      throw new ApiError(503, 'A chave de IA não tem permissão para usar este modelo.');
    }

    throw new ApiError(502, 'O serviço de IA retornou um erro. Tente novamente em instantes.');
  }

  throw lastError ?? new ApiError(502, 'Nenhum modelo de IA disponível para a chave configurada.');
}
