import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiClientError, formatBRL, formatDate } from '../api';
import { useCart } from '../CartContext';
import { SparklesIcon } from '../components/Icons';
import type {
  AiConversation,
  AiConversationSummary,
  AiMessage,
  AiMessageRecommendation,
} from '../types';

const STARTER_PROMPTS = [
  'Quais jogos você recomenda para mim?',
  'Tem algo parecido com os jogos que eu costumo comprar?',
  'Quero um jogo para jogar com amigos.',
  'Qual opção mais barata combina comigo?',
];

function describeError(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) return error.message;
  return error instanceof Error ? error.message : fallback;
}

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function MessageRecommendationCard({
  item,
  adding,
  onAdd,
}: {
  item: AiMessageRecommendation;
  adding: boolean;
  onAdd: (item: AiMessageRecommendation) => void;
}) {
  const mentioned = item.source === 'MENTIONED';
  const unavailable = item.stock === 0;

  return (
    <div className={`ai-rec ${mentioned ? 'ai-rec--mentioned' : ''}`} data-testid="ai-rec">
      <div className="ai-rec__info">
        <span className="ai-rec__dot" style={{ background: item.coverColor ?? '#38bdf8' }} />
        <div>
          <strong>{item.title}</strong>
          <span className="muted small">
            {item.platformName} · {item.genre} · {formatBRL(item.priceCents)}
          </span>
          {!mentioned && item.reason && <span className="ai-rec__reason">{item.reason}</span>}
        </div>
      </div>
      <div className="ai-rec__actions">
        {!mentioned && <span className="ai-rec__score">{percent(item.score)}</span>}
        <button
          type="button"
          className="btn btn--primary btn--sm"
          disabled={adding || unavailable}
          onClick={() => onAdd(item)}
          data-testid="ai-rec-add"
        >
          {unavailable ? 'Sem estoque' : adding ? 'Adicionando…' : 'Adicionar'}
        </button>
      </div>
    </div>
  );
}

export function RecommendationsPage() {
  const { addItem } = useCart();
  const [status, setStatus] = useState<{ configured: boolean; model: string } | null>(null);
  const [conversation, setConversation] = useState<AiConversation | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [feedbackBusy, setFeedbackBusy] = useState<string | null>(null);
  const messagesRef = useRef<HTMLDivElement | null>(null);

  const loadConversation = useCallback(async (id: string) => {
    const data = await api<{ conversation: AiConversation }>(`/ai/conversations/${id}`);
    setConversation(data.conversation);
  }, []);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const [statusData, listData] = await Promise.all([
          api<{ configured: boolean; model: string }>('/ai/status'),
          api<{ conversations: AiConversationSummary[] }>('/ai/conversations'),
        ]);
        if (!active) return;
        setStatus(statusData);
        if (listData.conversations[0]) await loadConversation(listData.conversations[0].id);
      } catch (error) {
        if (active) setLoadError(describeError(error, 'Erro ao carregar o assistente.'));
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [loadConversation]);

  useEffect(() => {
    const node = messagesRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [conversation, sending]);

  async function submitMessage() {
    const text = message.trim();
    if (!text || sending) return;

    setSending(true);
    setChatError(null);
    setNotice(null);
    try {
      const data = await api<{ conversation: { id: string; title: string }; message: AiMessage }>(
        '/ai/chat',
        { method: 'POST', body: { message: text, conversationId: conversation?.id } },
      );
      setMessage('');
      await loadConversation(data.conversation.id);
    } catch (error) {
      setChatError(describeError(error, 'Não foi possível falar com o assistente.'));
    } finally {
      setSending(false);
    }
  }

  function handleSend(event: FormEvent) {
    event.preventDefault();
    void submitMessage();
  }

  async function handleAddRecommendation(item: { id: string; title: string }) {
    setAddingId(item.id);
    setChatError(null);
    setNotice(null);
    try {
      await addItem(item.id, 1);
      setNotice(`"${item.title}" adicionado ao carrinho.`);
    } catch (error) {
      setChatError(describeError(error, 'Não foi possível adicionar ao carrinho.'));
    } finally {
      setAddingId(null);
    }
  }

  async function handleFeedback(messageId: string, feedback: 'UTIL' | 'NAO_UTIL') {
    setFeedbackBusy(messageId);
    setChatError(null);
    try {
      const data = await api<{ message: AiMessage; model: { version: number } }>(
        `/ai/messages/${messageId}/feedback`,
        { method: 'POST', body: { feedback } },
      );
      setConversation((current) =>
        current
          ? {
              ...current,
              messages: current.messages.map((item) =>
                item.id === data.message.id ? data.message : item,
              ),
            }
          : current,
      );
      setNotice(`Avaliação registrada. Modelo retreinado para a versão ${data.model.version}.`);
    } catch (error) {
      setChatError(describeError(error, 'Não foi possível registrar a avaliação.'));
    } finally {
      setFeedbackBusy(null);
    }
  }

  async function handleNewConversation() {
    setConversation(null);
    setChatError(null);
    setMessage('');
  }

  const visibleMessages = conversation?.messages ?? [];

  return (
    <section>
      <div className="page-heading">
        <div>
          <h1>Assistente com IA</h1>
          <p className="muted">
            Recomendações personalizadas calculadas pelo modelo treinado com o seu histórico de compras
            e com as avaliações do chat.
          </p>
        </div>
        <div className="ai-heading-actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={handleNewConversation}>
            Nova conversa
          </button>
        </div>
      </div>

      {loading && <p className="muted">Carregando assistente…</p>}
      {loadError && <p className="alert alert--error">{loadError}</p>}

      {status && !status.configured && (
        <p className="alert alert--warning">
          O chat ainda não está configurado. Defina <code>GEMINI_API_KEY</code> em <code>api/.env</code> e
          reinicie a API. As recomendações e o modelo treinado já funcionam sem a chave.
        </p>
      )}
      {notice && <p className="alert alert--success">{notice}</p>}
      {chatError && <p className="alert alert--error">{chatError}</p>}

      <div className="ai-layout">
        <div className="panel ai-chat">
          <div className="panel__header">
            <div>
              <h2>Converse com a GameStore</h2>
              <p className="muted small">
                Busque jogos, tire dúvidas e avalie as sugestões com “Útil” ou “Não útil”.
              </p>
            </div>
          </div>

          <div className="ai-messages" ref={messagesRef} data-testid="ai-messages">
            {visibleMessages.length === 0 && !sending && (
              <div className="ai-empty">
                <SparklesIcon size={28} />
                <h3>Como posso ajudar?</h3>
                <p className="muted small">
                  Experimente uma das perguntas abaixo. As recomendações usam apenas o seu histórico.
                </p>
                <div className="ai-starters">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="ai-starter"
                      onClick={() => setMessage(prompt)}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {visibleMessages.map((item) =>
              item.role === 'USER' ? (
                <div key={item.id} className="ai-bubble ai-bubble--user" data-testid="ai-message-user">
                  {item.content}
                </div>
              ) : (
                <div key={item.id} className="ai-answer" data-testid="ai-message-assistant">
                  <div className="ai-bubble ai-bubble--assistant">{item.content}</div>

                  {item.recommendations.length > 0 && (
                    <div className="ai-rec-block">
                      <p className="ai-rec-caption muted small">
                        Jogos citados nesta resposta e sugestões relacionadas
                      </p>
                      <div className="ai-rec-list">
                        {item.recommendations.map((recommendation) => (
                          <MessageRecommendationCard
                            key={recommendation.id}
                            item={recommendation}
                            adding={addingId === recommendation.id}
                            onAdd={handleAddRecommendation}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="ai-feedback">
                    <span className="muted small">A resposta foi útil?</span>
                    <button
                      type="button"
                      className={`ai-feedback__btn ${item.feedback === 'UTIL' ? 'is-selected' : ''}`}
                      disabled={feedbackBusy === item.id}
                      onClick={() => handleFeedback(item.id, 'UTIL')}
                      data-testid="ai-feedback-useful"
                    >
                      Útil
                    </button>
                    <button
                      type="button"
                      className={`ai-feedback__btn ${item.feedback === 'NAO_UTIL' ? 'is-selected' : ''}`}
                      disabled={feedbackBusy === item.id}
                      onClick={() => handleFeedback(item.id, 'NAO_UTIL')}
                      data-testid="ai-feedback-not-useful"
                    >
                      Não útil
                    </button>
                    {item.feedback && (
                      <span className="muted small">· avaliada em {formatDate(item.feedbackAt ?? item.createdAt)}</span>
                    )}
                  </div>
                </div>
              ),
            )}

            {sending && (
              <div className="ai-answer">
                <div className="ai-bubble ai-bubble--assistant ai-bubble--typing" data-testid="ai-typing">
                  Preparando uma resposta com base no seu perfil…
                </div>
              </div>
            )}
          </div>

          <form className="ai-composer" onSubmit={handleSend}>
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Ex.: quero um jogo de aventura para o Switch"
              rows={2}
              maxLength={800}
              disabled={sending}
              data-testid="ai-chat-input"
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  void submitMessage();
                }
              }}
            />
            <button
              type="submit"
              className="btn btn--primary"
              disabled={sending || message.trim().length === 0}
              data-testid="ai-send"
            >
              {sending ? 'Enviando…' : 'Enviar'}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
