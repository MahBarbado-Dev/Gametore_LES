import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiClientError, formatBRL, formatDate } from '../api';
import { useCart } from '../CartContext';
import { SparklesIcon } from '../components/Icons';
import type {
  AiConversation,
  AiConversationSummary,
  AiMessage,
  AiMessageRecommendation,
  AiModel,
  AiProfile,
  AiRecommendation,
} from '../types';

const STARTER_PROMPTS = [
  'Quais jogos você recomenda para mim?',
  'Tem algo parecido com os jogos que eu costumo comprar?',
  'Quero um jogo para jogar com amigos.',
  'Qual opção mais barata combina comigo?',
];

// Elementos técnicos (tag "Modelo vN", "Perfil derivado" e "Modelo treinado")
// permanecem no código, apenas ocultos da interface. Troque para true para exibi-los novamente.
const SHOW_TECHNICAL_PANELS = false;

const FEATURE_LABELS: Record<string, string> = {
  platformAffinity: 'Afinidade com plataforma',
  genreAffinity: 'Afinidade com gênero',
  priceFit: 'Faixa de preço',
  titleSimilarity: 'Semelhança de título',
  popularity: 'Popularidade',
  collaborative: 'Filtro colaborativo',
  feedbackAffinity: 'Avaliações no chat',
  inStock: 'Disponibilidade',
  bias: 'Viés',
};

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
        {mentioned ? (
          <span className="tag tag--blue">Citado na resposta</span>
        ) : (
          <span className="ai-rec__score">{percent(item.score)}</span>
        )}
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
  const [suggestions, setSuggestions] = useState<AiRecommendation[]>([]);
  const [profile, setProfile] = useState<AiProfile | null>(null);
  const [model, setModel] = useState<AiModel | null>(null);
  const [conversations, setConversations] = useState<AiConversationSummary[]>([]);
  const [conversation, setConversation] = useState<AiConversation | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [feedbackBusy, setFeedbackBusy] = useState<string | null>(null);
  const [retraining, setRetraining] = useState(false);
  const messagesRef = useRef<HTMLDivElement | null>(null);

  const loadModel = useCallback(async () => {
    const data = await api<{ model: AiModel }>('/ai/model');
    setModel(data.model);
  }, []);

  const loadSuggestions = useCallback(async () => {
    const data = await api<{ recommendations: AiRecommendation[]; profile: AiProfile }>(
      '/ai/recommendations?limit=5',
    );
    setSuggestions(data.recommendations);
    setProfile(data.profile);
  }, []);

  const loadConversation = useCallback(async (id: string) => {
    const data = await api<{ conversation: AiConversation }>(`/ai/conversations/${id}`);
    setConversation(data.conversation);
  }, []);

  const refreshConversations = useCallback(async () => {
    const data = await api<{ conversations: AiConversationSummary[] }>('/ai/conversations');
    setConversations(data.conversations);
    return data.conversations;
  }, []);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const [statusData, , listData] = await Promise.all([
          api<{ configured: boolean; model: string }>('/ai/status'),
          loadModel(),
          refreshConversations(),
          loadSuggestions(),
        ]);
        if (!active) return;
        setStatus(statusData);
        if (listData[0]) await loadConversation(listData[0].id);
      } catch (error) {
        if (active) setLoadError(describeError(error, 'Erro ao carregar o assistente.'));
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [loadConversation, loadModel, loadSuggestions, refreshConversations]);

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
      await Promise.all([loadConversation(data.conversation.id), refreshConversations()]);
      await Promise.all([loadSuggestions(), loadModel()]);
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
      await Promise.all([loadModel(), loadSuggestions()]);
    } catch (error) {
      setChatError(describeError(error, 'Não foi possível registrar a avaliação.'));
    } finally {
      setFeedbackBusy(null);
    }
  }

  async function handleRetrain() {
    setRetraining(true);
    setChatError(null);
    try {
      const data = await api<{ model: AiModel }>('/ai/model/retrain', { method: 'POST' });
      setModel(data.model);
      setNotice(`Modelo retreinado com ${data.model.samples} amostras (versão ${data.model.version}).`);
      await loadSuggestions();
    } catch (error) {
      setChatError(describeError(error, 'Não foi possível retreinar o modelo.'));
    } finally {
      setRetraining(false);
    }
  }

  async function handleNewConversation() {
    setConversation(null);
    setChatError(null);
    setMessage('');
  }

  const visibleMessages = conversation?.messages ?? [];
  const topWeights = model
    ? model.featureNames
        .map((name, index) => ({ name, value: model.weights[index] ?? 0 }))
        .filter((item) => item.name !== 'bias')
        .sort((left, right) => Math.abs(right.value) - Math.abs(left.value))
        .slice(0, 4)
    : [];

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
          {SHOW_TECHNICAL_PANELS && model && (
            <span className="tag tag--blue">Modelo v{model.version}</span>
          )}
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

          {conversations.length > 0 && (
            <div className="ai-conversations">
              {conversations.slice(0, 6).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`ai-conversation ${conversation?.id === item.id ? 'is-active' : ''}`}
                  onClick={() => loadConversation(item.id)}
                  title={item.preview}
                >
                  {item.title}
                </button>
              ))}
            </div>
          )}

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

        <aside className="ai-sidebar">
          <div className="panel">
            <div className="panel__header">
              <div>
                <h2>Sugestões para você</h2>
                <p className="muted small">Calculadas agora pelo recomendador treinado.</p>
              </div>
            </div>
            {suggestions.length === 0 && <p className="muted small">Nenhuma sugestão disponível.</p>}
            <div className="ai-suggestion-list">
              {suggestions.map((item) => (
                <div className="ai-suggestion" key={item.id} data-testid="ai-suggestion">
                  <div className="ai-suggestion__head">
                    <span className="ai-suggestion__dot" style={{ background: item.coverColor }} />
                    <strong>{item.title}</strong>
                    <span className="ai-rec__score">{percent(item.score)}</span>
                  </div>
                  <span className="muted small">
                    {item.platformName} · {item.genre} · {formatBRL(item.priceCents)}
                  </span>
                  <span className="ai-suggestion__reason">{item.reason}</span>
                  <div className="ai-suggestion__actions">
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => handleAddRecommendation(item)}
                      disabled={addingId === item.id || item.stock === 0}
                      data-testid="ai-suggestion-add"
                    >
                      {item.stock === 0
                        ? 'Sem estoque'
                        : addingId === item.id
                          ? 'Adicionando…'
                          : 'Adicionar ao carrinho'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {SHOW_TECHNICAL_PANELS && (
            <>
              <div className="panel" data-testid="ai-profile">
                <div className="panel__header">
                  <div>
                    <h2>Perfil derivado</h2>
                    <p className="muted small">Calculado apenas com compras e avaliações do chat.</p>
                  </div>
                </div>
                {profile ? (
                  <>
                    <div className="ai-stats">
                      <div>
                        <strong>{profile.orders}</strong>
                        <span>pedidos</span>
                      </div>
                      <div>
                        <strong>{profile.items}</strong>
                        <span>itens</span>
                      </div>
                      <div>
                        <strong>{formatBRL(profile.avgPriceCents)}</strong>
                        <span>ticket médio</span>
                      </div>
                    </div>
                    <p className="ai-profile-label">Plataformas</p>
                    <div className="ai-chips">
                      {profile.platforms.map((item) => (
                        <span className="tag tag--blue" key={item.name}>
                          {item.name} · {item.count}
                        </span>
                      ))}
                    </div>
                    <p className="ai-profile-label">Gêneros</p>
                    <div className="ai-chips">
                      {profile.genres.slice(0, 6).map((item) => (
                        <span className="tag" key={item.name}>
                          {item.name} · {item.count}
                        </span>
                      ))}
                    </div>
                    <p className="ai-profile-label">Avaliações no chat</p>
                    <div className="ai-chips">
                      <span className="tag tag--green">{profile.feedback.useful} úteis</span>
                      <span className="tag tag--red">{profile.feedback.notUseful} não úteis</span>
                    </div>
                    {profile.topTitles.length > 0 && (
                      <>
                        <p className="ai-profile-label">Últimas compras</p>
                        <ul className="plain-list">
                          {profile.topTitles.map((title) => (
                            <li key={title}>{title}</li>
                          ))}
                        </ul>
                      </>
                    )}
                  </>
                ) : (
                  <p className="muted small">Carregando perfil…</p>
                )}
              </div>

              <div className="panel" data-testid="ai-model">
                <div className="panel__header">
                  <div>
                    <h2>Modelo treinado</h2>
                    <p className="muted small">Regressão logística local com 8 atributos.</p>
                  </div>
                </div>
                {model ? (
                  <>
                    <div className="ai-stats">
                      <div>
                        <strong>v{model.version}</strong>
                        <span>versão</span>
                      </div>
                      <div>
                        <strong>{model.samples}</strong>
                        <span>amostras</span>
                      </div>
                      <div>
                        <strong>{percent(model.accuracy)}</strong>
                        <span>acurácia</span>
                      </div>
                      <div>
                        <strong>{model.auc.toFixed(2)}</strong>
                        <span>AUC</span>
                      </div>
                    </div>
                    <p className="muted small">
                      Treinado em {formatDate(model.trainedAt)} com {model.ordersUsed} pedidos e{' '}
                      {model.feedbackUsed} avaliações. {model.positives} exemplos positivos.
                    </p>
                    <p className="ai-profile-label">Pesos mais relevantes</p>
                    <ul className="ai-weights">
                      {topWeights.map((item) => (
                        <li key={item.name}>
                          <span>{FEATURE_LABELS[item.name] ?? item.name}</span>
                          <div className="ai-weight-bar">
                            <span
                              style={{
                                width: `${Math.min(100, Math.abs(item.value) * 8)}%`,
                                background: item.value >= 0 ? '#38bdf8' : '#fb7185',
                              }}
                            />
                          </div>
                          <strong>{item.value.toFixed(2)}</strong>
                        </li>
                      ))}
                    </ul>
                    {(model.pendingOrders > 0 || model.pendingFeedback > 0) && (
                      <p className="alert alert--warning">
                        {model.pendingOrders} pedidos e {model.pendingFeedback} avaliações aguardam novo
                        treinamento automático.
                      </p>
                    )}
                    <button
                      type="button"
                      className="btn btn--ghost btn--block"
                      onClick={handleRetrain}
                      disabled={retraining}
                      data-testid="ai-retrain"
                    >
                      {retraining ? 'Treinando…' : 'Retreinar agora'}
                    </button>
                  </>
                ) : (
                  <p className="muted small">Carregando modelo…</p>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
    </section>
  );
}
