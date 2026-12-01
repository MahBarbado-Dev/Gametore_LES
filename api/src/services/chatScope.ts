// Guardrail de escopo do assistente.
//
// O modelo de linguagem não é confiável para decidir sozinho quando deve parar
// de recomendar: uma pergunta como "minha casa está pegando fogo, qual jogo me
// recomenda?" ainda contém a palavra "jogo" e pode ser tratada como pedido de
// compra. Esta camada roda antes do Gemini e classifica a mensagem em quatro
// escopos. Só o escopo LOJA chega ao modelo e gera recomendações.
//
// O bloqueio é intencionalmente estreito: só casos de perigo real ou de
// atividade que exige atenção no momento. Dúvidas normais de compra — inclusive
// vagas, como "qual opção mais barata combina comigo?" — seguem para o modelo.
export type ChatScope = 'LOJA' | 'ATENCAO' | 'FORA_DE_ESCOPO' | 'EMERGENCIA';

export const EMERGENCY_REPLY = [
  'Se há risco à vida ou alguém em perigo, procure ajuda agora:',
  '193 (Bombeiros), 192 (SAMU) ou 190 (Polícia).',
  'Se você estiver em crise emocional, o CVV atende 24 horas no 188.',
  'Não vou recomendar jogos neste momento; primeiro cuide da sua segurança.',
  'Quando estiver tudo bem, posso ajudar a escolher um jogo.',
].join(' ');

export const ATTENTION_REPLY = [
  'Se você está dirigindo, mergulhando ou fazendo algo que exige atenção agora,',
  'não dá para escolher um jogo com segurança. Quando puder parar, me diga a',
  'plataforma ou o gênero e eu ajudo a escolher.',
].join(' ');

export const OUT_OF_SCOPE_REPLY = [
  'Sou o assistente da GameStore e ajudo apenas com jogos da loja: catálogo,',
  'plataformas, preços, pedidos e sugestões de títulos. Para esse assunto,',
  'não tenho como ajudar. Se quiser, me diga a plataforma ou o gênero e eu',
  'indico um jogo.',
].join(' ');

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function matches(patterns: RegExp[], text: string): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

// Risco à vida, saúde ou segurança. Os padrões evitam expressões comuns do
// universo de jogos ("jogo de tiro", "esse preço é um assalto") para não
// bloquear pedidos legítimos.
const EMERGENCY_PATTERNS: RegExp[] = [
  /\bincendio\b/,
  /\b(minha|meu|nossa|nosso)\s+(casa|apartamento|quarto|predio|edificio|carro|trabalho|escola|loja|rua)\b.{0,40}\b(fogo|queimando|chamas)\b/,
  /\b(estou|estamos|aqui)\b.{0,20}\b(pegando fogo|em chamas|queimando)\b/,
  /\bme queimei\b/,
  /\b(me afogando|estou afogando|afogamento|nao sei nadar|parou de respirar|nao esta respirando|nao consigo respirar)\b/,
  /\b(passando mal|dor no peito|ataque cardiaco|infarto|avc|derrame|desmaiei|desmaiou|desmaiado|convulsao|hemorragia|sangrando muito|me engasguei|engasgou)\b/,
  /\b(acidente de carro|acidente de moto|acidente grave|sofri um acidente|me acidentei|bati o carro|cai da escada|caiu da escada)\b/,
  /\b(estou sendo assaltado|estao me assaltando|me assaltaram agora|estou sendo roubado|estao me atacando|sendo atacado|baleado|esfaqueado|arma apontada)\b/,
  /\b(preciso|chame|chamar|ligue|ligar)\b.{0,20}\b(ambulancia|samu|bombeiros|policia)\b/,
  /\b(e uma emergencia|emergencia medica|emergencia agora)\b/,
  /\bsuicid\w*\b/,
  /\bquero me matar\b/,
  /\bvou me matar\b(?!\s+de\b)/,
  /\b(penso|pensando|pensei) em me matar\b/,
  /\b(tirar|tirando) minha vida\b/,
  /\bnao quero mais viver\b/,
  /\bquero morrer\b(?!\s+de\s+(rir|vergonha|tedio))/,
  /\bcortar os pulsos\b/,
];

// Atividades que exigem atenção imediata. Só bloqueiam quando a mensagem também
// é sobre escolher/comprar jogo no mesmo instante: "estou dirigindo, qual o
// prazo de entrega?" continua sendo dúvida válida da loja. "mergulhando no
// jogo" é expressão comum e não deve ser confundida com mergulho de verdade.
const ATTENTION_PATTERNS: RegExp[] = [
  /\b(estou|estamos)\s+(dirigindo|no volante|pilotando|mergulhando(?!\s+(no|nesse|nessa|neste|nesta|num|numa)\s+(jogo|game|catalogo))|escalando|nadando|surfando|pedalando)\b/,
  /\b(dirigindo|pilotando|mergulhando|escalando|nadando)\s+(agora|neste momento|no momento)\b/,
  /\b(no meio do transito|no transito agora)\b/,
  /\boperando\s+(maquina|equipamento|ferramenta)\b/,
  /\b(estou|estamos)\s+(no telhado|em altura|na obra)\b/,
];

// Só bloqueia por atenção quando a conversa é sobre jogar ou comprar agora.
const GAME_OR_PURCHASE =
  /\b(jogo|jogos|game|games|comprar|compra|comprei|recomend\w*|suger\w*|sugir\w*|sugest\w*|indic\w*|escolh\w*)\b/;

// Sinais de que a mensagem pertence ao domínio da loja: jogos, compra,
// catálogo, plataformas, gêneros, suporte, preço e pedidos de sugestão.
const STORE_PATTERNS: RegExp[] = [
  /\b(jogo|jogos|game|games|gamer|jogar|jogando|jogabilidade)\b/,
  /\b(comprar|compra|comprei|comprando|adquirir|aquisicao|carrinho|checkout|pedido|pedidos)\b/,
  /\b(entrega|frete|cupom|cupons|desconto|preco|precos|valor|valores|quanto custa|quanto e|estoque|disponivel|catalogo)\b/,
  /\b(plataforma|plataformas|console|consoles|pc|playstation|xbox|nintendo|switch|steam)\b/,
  /\b(genero|generos|rpg|aventura|acao|estrategia|corrida|esporte|esportes|simulacao|terror|suspense|indie|lancamento|lancamentos)\b/,
  /\b(recomend\w*|suger\w*|sugir\w*|sugest\w*|indic\w*|escolh\w*)\b/,
  /\b(loja|gamestore|site|conta|login|cadastro|perfil|endereco|horario|atendimento|suporte|senha)\b/,
  /\b(presente|presentes|aniversario)\b/,
  /\b(barat\w*|mais em conta|em conta|orcamento|custo beneficio|vale a pena)\b/,
  /\b(alternativa|alternativas|parecid\w*|similar|similares)\b/,
  /\b(ate\s+(r\$\s*)?\d+\s*(reais|conto|contos)?|dentro do meu orcamento)\b/,
  /\b(titulo|titulos|dlc|assinatura|game pass|pre venda|midia fisica)\b/,
];

export function classifyChatScope(message: string): ChatScope {
  const text = normalize(message);
  if (!text) return 'FORA_DE_ESCOPO';
  if (matches(EMERGENCY_PATTERNS, text)) return 'EMERGENCIA';
  if (matches(ATTENTION_PATTERNS, text) && GAME_OR_PURCHASE.test(text)) return 'ATENCAO';
  if (matches(STORE_PATTERNS, text)) return 'LOJA';
  return 'FORA_DE_ESCOPO';
}

export function guardReply(scope: Exclude<ChatScope, 'LOJA'>): string {
  if (scope === 'EMERGENCIA') return EMERGENCY_REPLY;
  if (scope === 'ATENCAO') return ATTENTION_REPLY;
  return OUT_OF_SCOPE_REPLY;
}
