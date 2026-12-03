export type User = {
  id: string;
  code: string;
  name: string;
  email: string;
  role: string;
  ranking: number;
};

export type Platform = {
  id: string;
  name: string;
  slug: string;
  productCount: number;
};

export type Product = {
  id: string;
  code: string;
  title: string;
  description: string;
  priceCents: number;
  stock: number;
  coverColor: string;
  coverImage: string | null;
  platformName: string;
  platformSlug: string;
};

export type CartItem = {
  id: string;
  productId: string;
  title: string;
  platformName: string;
  platformSlug: string;
  priceCents: number;
  coverColor: string;
  coverImage: string | null;
  quantity: number;
  stock: number;
  available: boolean;
  exceedsStock: boolean;
  lineTotalCents: number;
};

export type Cart = {
  items: CartItem[];
  itemCount: number;
  subtotalCents: number;
  hasIssues: boolean;
  expiresAt: string | null;
  expired?: boolean;
};

export type AddressType = 'RESIDENCIAL' | 'COBRANCA' | 'ENTREGA';

export type Address = {
  id: string;
  label: string;
  type: AddressType;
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

export type CardInfo = {
  id: string;
  label: string;
  brandId: string;
  brandName: string;
  last4: string;
  printedName: string;
  preferred: boolean;
};

export type Coupon = {
  id: string;
  code: string;
  type: 'TROCA' | 'PROMOCIONAL';
  valueType?: 'VALOR' | 'PORCENTAGEM';
  percent?: number | null;
  valueCents: number;
  expiresAt?: string | null;
};

export type ProfileClient = {
  code: string;
  name: string;
  email: string;
  cpf: string | null;
  gender: string | null;
  birthDate: string | null;
  phoneType: string | null;
  phoneArea: string | null;
  phoneNumber: string | null;
  ranking: number;
  createdAt: string;
};

export type ProfileData = {
  client: ProfileClient;
  addresses: Address[];
  cards: CardInfo[];
  coupons: Coupon[];
  brands: { id: string; name: string }[];
};

export type Quote = {
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  itemCount: number;
  couponAppliedCents: number;
  exchangeCouponCents: number;
  remainingCents: number;
  couponIssue: string | null;
  requiresAddress: boolean;
  state: string | null;
};

export type ExchangeStatus =
  | 'NENHUMA'
  | 'TROCA_SOLICITADA'
  | 'TROCA_AUTORIZADA'
  | 'TROCA_NEGADA'
  | 'ITEM_ENVIADO'
  | 'ITEM_RECEBIDO'
  | 'TROCA_PROCESSADA';

export type OrderItem = {
  id: string;
  productId: string;
  title: string;
  platformName: string;
  unitPriceCents: number;
  quantity: number;
  totalCents: number;
  exchangeStatus: ExchangeStatus;
  exchangeQuantity?: number;
  exchangeReason: string | null;
  exchangeRequestedAt: string | null;
  exchangeUpdatedAt: string | null;
  exchangeRestocked: boolean;
};

export type CardPayment = {
  id: string;
  brandName: string;
  last4: string;
  printedName: string;
  amountCents: number;
};

export type Order = {
  id: string;
  number: string;
  status: string;
  createdAt: string;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  couponAppliedCents: number;
  cardsTotalCents: number;
  exchangeCouponCents: number;
  address: Omit<Address, 'id' | 'label'>;
  items: OrderItem[];
  cardPayments: CardPayment[];
  coupons: {
    id: string;
    code: string;
    type: string;
    valueType?: string | null;
    percent?: number | null;
    valueCents: number;
  }[];
  generatedCoupon: { id: string; code: string; valueCents: number; type: string } | null;
};

export type OrderSummary = {
  id: string;
  number: string;
  status: string;
  createdAt: string;
  totalCents: number;
  couponAppliedCents: number;
  itemCount: number;
  titles: string[];
  exchangeCount: number;
};

export type AdminOrderClient = {
  id: string;
  code: string;
  name: string;
  email: string;
};

export type AdminOrderSummary = {
  id: string;
  number: string;
  status: string;
  createdAt: string;
  totalCents: number;
  itemCount: number;
  titles: string[];
  exchangeCount: number;
  client: AdminOrderClient;
};

export type AdminOrderDetail = Order & { client: AdminOrderClient };

export type AdminExchangeItem = {
  id: string;
  title: string;
  quantity: number;
  exchangeQuantity?: number;
  totalCents: number;
  exchangeStatus: ExchangeStatus;
  exchangeReason: string | null;
  exchangeRequestedAt: string | null;
  exchangeUpdatedAt: string | null;
  exchangeRestocked: boolean;
};

export type AdminExchangeOrder = {
  orderId: string;
  number: string;
  orderStatus: string;
  createdAt: string;
  client: AdminOrderClient;
  items: AdminExchangeItem[];
};

export type AdminClientSummary = {
  id: string;
  code: string;
  name: string;
  email: string;
  cpf: string | null;
  phoneType: string | null;
  phoneArea: string | null;
  phoneNumber: string | null;
  ranking: number;
  active: boolean;
  inactivatedAt: string | null;
  inactivatedReason: string | null;
  createdAt: string;
  city: string | null;
  state: string | null;
  orderCount: number;
};

export type AdminAddress = Address & { createdAt: string };

export type AdminCard = CardInfo & { createdAt: string };

export type AdminClientOrder = {
  id: string;
  number: string;
  status: string;
  createdAt: string;
  totalCents: number;
  itemCount: number;
  titles: string[];
};

export type AdminCoupon = {
  id: string;
  code: string;
  type: string;
  valueType?: string | null;
  percent?: number | null;
  valueCents: number;
  status: string;
  expiresAt: string | null;
  createdAt: string;
};

export type AdminAuditLog = {
  id: string;
  action: string;
  actorName: string;
  before: unknown;
  after: unknown;
  createdAt: string;
};

export type SalesBucket = {
  key: string;
  label: string;
  longLabel: string;
};

export type SalesSeries = {
  categoryId: string;
  name: string;
  slug: string;
  totalsCents: number[];
};

export type SalesHistory = {
  start: string;
  end: string;
  buckets: SalesBucket[];
  availableCategories: { id: string; name: string; slug: string }[];
  series: SalesSeries[];
  totalCents: number;
  orderCount: number;
  durationMs: number;
};

export type AdminClientDetail = {  id: string;
  code: string;
  name: string;
  email: string;
  cpf: string | null;
  gender: string | null;
  birthDate: string | null;
  phoneType: string | null;
  phoneArea: string | null;
  phoneNumber: string | null;
  ranking: number;
  active: boolean;
  inactivatedAt: string | null;
  inactivatedReason: string | null;
  createdAt: string;
  addresses: AdminAddress[];
  cards: AdminCard[];
  coupons: AdminCoupon[];
  orders: AdminClientOrder[];
  stats: {
    orderCount: number;
    totalSpentCents: number;
    availableCoupons: number;
  };
  auditLogs: AdminAuditLog[];
};

export type AiRecommendation = {
  id: string;
  title: string;
  platformName: string;
  platformSlug: string;
  genre: string;
  priceCents: number;
  coverColor: string;
  stock: number;
  score: number;
  reason: string;
};

export type AiMessageRecommendation = {
  id: string;
  title: string;
  platformName: string;
  platformSlug?: string;
  genre: string;
  priceCents: number;
  coverColor?: string;
  stock?: number;
  score: number;
  reason?: string;
  source?: 'MENTIONED' | 'RELATED';
};

export type AiProfile = {
  orders: number;
  items: number;
  avgPriceCents: number;
  platforms: { name: string; count: number }[];
  genres: { name: string; count: number }[];
  topTitles: string[];
  feedback: { useful: number; notUseful: number };
};

export type AiModel = {
  version: number;
  trainedAt: string;
  ordersUsed: number;
  feedbackUsed: number;
  samples: number;
  positives: number;
  accuracy: number;
  auc: number;
  featureNames: string[];
  weights: number[];
  pendingOrders: number;
  pendingFeedback: number;
};

export type AiMessage = {
  id: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  recommendations: AiMessageRecommendation[];
  modelVersion: number | null;
  feedback: 'UTIL' | 'NAO_UTIL' | null;
  feedbackAt: string | null;
  createdAt: string;
};

export type AiConversationSummary = {
  id: string;
  title: string;
  updatedAt: string;
  messageCount: number;
  preview: string;
};

export type AiConversation = {
  id: string;
  title: string;
  createdAt: string;
  messages: AiMessage[];
};
