import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { requireAdmin, requireAuth, requireClient } from './auth';
import { errorHandler } from './errors';
import { authRouter } from './routes/auth';
import { catalogRouter } from './routes/catalog';
import { profileRouter } from './routes/profile';
import { cartRouter } from './routes/cart';
import { checkoutRouter } from './routes/checkout';
import { ordersRouter } from './routes/orders';
import { adminClientsRouter } from './routes/adminClients';
import { adminOrdersRouter } from './routes/adminOrders';
import { adminSalesRouter } from './routes/adminSales';
import { aiRouter } from './routes/ai';

export const app = express();

app.use(express.json());
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/catalog', catalogRouter);
app.use('/api/profile', requireAuth, profileRouter);
app.use('/api/cart', requireAuth, cartRouter);
app.use('/api/checkout', requireAuth, checkoutRouter);
app.use('/api/orders', requireAuth, ordersRouter);
app.use('/api/ai', requireAuth, requireClient, aiRouter);
app.use('/api/admin/clients', requireAuth, requireAdmin, adminClientsRouter);
app.use('/api/admin/orders', requireAuth, requireAdmin, adminOrdersRouter);
app.use('/api/admin/sales-history', requireAuth, requireAdmin, adminSalesRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Rota não encontrada.' });
});

// Em produção a própria API serve o site compilado (web/dist), então a
// aplicação inteira roda em um único endereço — o cookie de login continua
// valendo e não é preciso configurar proxy ou CORS no servidor.
const webDist = [
  path.resolve(__dirname, '../../web/dist'), // dev: api/src → raiz/web/dist
  path.resolve(__dirname, '../../../web/dist'), // build: api/dist/src → raiz/web/dist
  path.resolve(process.cwd(), 'web/dist'),
  path.resolve(process.cwd(), '../web/dist'),
].find((candidate) => fs.existsSync(path.join(candidate, 'index.html')));

if (webDist) {
  app.use(express.static(webDist));
  // Rotas do React Router (ex.: /recommendations) também recebem o index.html.
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    res.sendFile(path.join(webDist, 'index.html'));
  });
}

app.use(errorHandler);
