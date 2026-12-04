// Interpretação do pedido do cliente para o chat.
//
// O assistente só pode sugerir o que foi pedido: se a mensagem cita uma
// plataforma, as sugestões precisam ser daquela plataforma; se cita um gênero,
// precisam ser daquele gênero. Plataformas que a loja não vende (Game Boy, PC,
// consoles antigos) são recusadas antes de chegar ao modelo, para o chat nunca
// "traduzir" o pedido para outra plataforma por conta própria.
export type RequestedPlatform = {
  label: string;
  slug: string;
};

export type ChatRequest = {
  platforms: RequestedPlatform[];
  unsupportedPlatform?: string;
  genre?: string;
  unknownGenre?: string;
};

type ItemFacet = { platformSlug: string; genre: string };

const SUPPORTED_PLATFORM_TEXT = 'Xbox, PlayStation e Nintendo Switch';
const SUPPORTED_GENRE_TEXT = 'Ação, Aventura, Corrida, Plataforma, RPG, Simulação e Tiro';

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const SUPPORTED_PLATFORMS: { label: string; slug: string; patterns: RegExp[] }[] = [
  { label: 'Xbox', slug: 'xbox', patterns: [/\bxbox\b/] },
  {
    label: 'PlayStation',
    slug: 'playstation',
    patterns: [/\bplaystation\b/, /\bps ?[45]\b/, /\bpsn\b/],
  },
  {
    label: 'Nintendo Switch',
    slug: 'nintendo-switch',
    patterns: [/\bnintendo switch\b/, /\bswitch\b/],
  },
];

// Ordem importa: o mais específico primeiro ("game boy advance" antes de
// "game boy", "playstation 3" antes de "playstation").
const UNSUPPORTED_PLATFORMS: { label: string; patterns: RegExp[] }[] = [
  { label: 'Game Boy', patterns: [/\bgame ?boy\b/, /\bgba\b/] },
  { label: 'Super Nintendo', patterns: [/\bsnes\b/, /\bsuper nintendo\b/] },
  { label: 'Nintendo 64', patterns: [/\bn64\b/, /\bnintendo 64\b/] },
  { label: 'GameCube', patterns: [/\bgamecube\b/, /\bgame cube\b/] },
  { label: 'Wii U', patterns: [/\bwii u\b/] },
  { label: 'Wii', patterns: [/\bwii\b/] },
  { label: 'Nintendo DS', patterns: [/\b(3ds|2ds)\b/, /\bnintendo (3ds|ds)\b/] },
  { label: 'PS Vita', patterns: [/\bps ?vita\b/, /\bplaystation vita\b/] },
  { label: 'PSP', patterns: [/\bpsp\b/, /\bplaystation portable\b/] },
  {
    label: 'PlayStation 1, 2 ou 3',
    patterns: [/\bps ?[123]\b/, /\bplaystation ?[123]\b/],
  },
  { label: 'Xbox 360', patterns: [/\bxbox ?360\b/] },
  { label: 'Xbox original', patterns: [/\bxbox (original|classico|classic)\b/] },
  {
    label: 'Mega Drive, Saturn ou Dreamcast',
    patterns: [/\b(mega drive|genesis|master system|saturn|dreamcast)\b/],
  },
  { label: 'Atari', patterns: [/\batari\b/] },
  { label: 'PC', patterns: [/\bpc\b/, /\bsteam\b/] },
  {
    label: 'celular ou tablet',
    // Só bloqueia quando o pedido é de jogo para celular; dúvidas de suporte
    // ("não consigo comprar pelo celular") continuam válidas.
    patterns: [
      /\b(jogo|jogos|game|games|versao|port)\b.{0,30}\b(celular|android|ios|iphone|ipad|tablet)\b/,
      /\b(celular|android|ios|iphone|ipad|tablet)\b.{0,30}\b(jogo|jogos|game|games)\b/,
    ],
  },
];

// Gêneros que existem no catálogo (o texto é comparado sem acentos).
const SUPPORTED_GENRES: { genre: string; patterns: RegExp[] }[] = [
  { genre: 'Ação', patterns: [/\bacao\b/] },
  { genre: 'Aventura', patterns: [/\baventura\b/] },
  { genre: 'Corrida', patterns: [/\bcorrida\b/, /\bracing\b/, /\bautomobilismo\b/] },
  { genre: 'Plataforma', patterns: [/\bjog\w* de plataforma\b/, /\bplataforma 2d\b/] },
  { genre: 'RPG', patterns: [/\brpg\b/, /\brole playing\b/] },
  { genre: 'Simulação', patterns: [/\bsimulacao\b/] },
  { genre: 'Tiro', patterns: [/\btiro\b/, /\bfps\b/, /\bshooter\b/] },
];

// Gêneros pedidos que o catálogo ativo não possui. Em vez de "interpretar" e
// sugerir outra coisa, o chat informa que não há e pergunta o que a pessoa quer.
const UNSUPPORTED_GENRES: { label: string; patterns: RegExp[] }[] = [
  { label: 'terror', patterns: [/\bterror\b/, /\bhorror\b/, /\bsuspense\b/] },
  { label: 'esporte', patterns: [/\besportes?\b/, /\bfutebol\b/] },
  { label: 'luta', patterns: [/\bluta\b/, /\bfighting\b/] },
  { label: 'estratégia', patterns: [/\bestrategia\b/] },
  { label: 'puzzle', patterns: [/\bpuzzle\b/, /\bquebra cabeca\b/] },
];

// "Não tenho Game Boy, mas tenho Xbox": a plataforma vendida é a que vale.
const NEGATED_PLATFORM = /\b(nao tenho|nao quero|nao gosto|em vez de|deixando de lado)\b/;

function uniquePlatforms(list: { label: string; slug: string }[]): RequestedPlatform[] {
  const seen = new Set<string>();
  return list.filter((item) => {
    if (seen.has(item.slug)) return false;
    seen.add(item.slug);
    return true;
  });
}

export function extractChatRequest(message: string): ChatRequest {
  const text = normalize(message);

  let platforms = uniquePlatforms(
    SUPPORTED_PLATFORMS.filter((platform) => platform.patterns.some((pattern) => pattern.test(text))).map(
      ({ label, slug }) => ({ label, slug }),
    ),
  );
  const unsupported = UNSUPPORTED_PLATFORMS.find((platform) =>
    platform.patterns.some((pattern) => pattern.test(text)),
  );

  let unsupportedPlatform = platforms.length === 0 ? unsupported?.label : undefined;
  // Menção específica de console fora do catálogo vence a menção genérica
  // ("Xbox 360" não é "Xbox"), exceto quando a pessoa diz que não quer/não tem.
  if (unsupported && platforms.length > 0 && !NEGATED_PLATFORM.test(text)) {
    platforms = [];
    unsupportedPlatform = unsupported.label;
  }

  const genre = SUPPORTED_GENRES.find((item) => item.patterns.some((pattern) => pattern.test(text)))?.genre;
  const unknownGenre = genre
    ? undefined
    : UNSUPPORTED_GENRES.find((item) => item.patterns.some((pattern) => pattern.test(text)))?.label;

  return { platforms, unsupportedPlatform, genre, unknownGenre };
}

export function matchesRequest(item: ItemFacet, request: ChatRequest): boolean {
  const platformOk =
    request.platforms.length === 0 ||
    request.platforms.some((platform) => platform.slug === item.platformSlug);
  const genreOk = !request.genre || normalize(item.genre) === normalize(request.genre);
  return platformOk && genreOk;
}

export function isConstrained(request: ChatRequest): boolean {
  return request.platforms.length > 0 || Boolean(request.genre);
}

export function requestLabel(request: ChatRequest): string {
  const parts: string[] = [];
  if (request.platforms.length > 0) parts.push(request.platforms.map((item) => item.label).join(' ou '));
  if (request.genre) parts.push(`gênero ${request.genre}`);
  return parts.join(', ');
}

// Resposta determinística para plataforma/gênero fora do catálogo. Não cita
// títulos e não deixa o modelo "adaptar" o pedido para outro console.
export function requestRefusal(request: ChatRequest): string | null {
  const { unsupportedPlatform, unknownGenre } = request;
  if (!unsupportedPlatform && !unknownGenre) return null;

  const problems: string[] = [];
  if (unsupportedPlatform) problems.push(`Não trabalhamos com jogos de ${unsupportedPlatform}`);
  if (unknownGenre) problems.push(`não temos títulos de ${unknownGenre} no catálogo ativo`);
  const head = problems.join(' e ');

  let offer: string;
  if (unsupportedPlatform && unknownGenre) {
    offer = `Trabalhamos apenas com ${SUPPORTED_PLATFORM_TEXT}, nos gêneros ${SUPPORTED_GENRE_TEXT}. Me diga uma combinação dessa lista e eu procuro um título.`;
  } else if (unsupportedPlatform) {
    offer = `Trabalhamos com ${SUPPORTED_PLATFORM_TEXT}. Me diga um gênero ou um desses consoles e eu procuro um título do catálogo.`;
  } else {
    offer = `Os gêneros disponíveis são ${SUPPORTED_GENRE_TEXT}. Me diga uma plataforma ou um desses gêneros e eu procuro um título do catálogo.`;
  }

  return `${head}. ${offer} Não vou sugerir nada fora do que foi pedido.`;
}

// Resposta determinística quando o catálogo não tem a combinação pedida.
// Pergunta antes de ampliar o pedido; nunca sugere outra plataforma sozinho.
export function emptyMatchReply(request: ChatRequest): string {
  const platforms = request.platforms.map((item) => item.label).join(' ou ');
  const genrePart = request.genre ? ` de ${request.genre}` : '';
  const platformPart = platforms ? ` para ${platforms}` : '';
  const combos: string[] = [];
  if (request.genre && platforms) {
    combos.push(`outro gênero no ${platforms}`, `${request.genre} em outra plataforma`);
  } else {
    combos.push('outro gênero');
  }
  return `Não encontrei jogos${genrePart}${platformPart} no catálogo ativo agora. Quer que eu procure ${combos.join(' ou ')}?`;
}
