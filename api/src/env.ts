import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

// O processo pode ser iniciado da raiz (npm start) ou da pasta api (npm run dev).
// Procura o primeiro .env existente entre os caminhos conhecidos; em produção as
// variáveis vêm do próprio serviço de hospedagem, sem arquivo .env.
const envFile = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), 'api/.env'),
  path.resolve(__dirname, '../.env'), // dev: api/src → api/.env
  path.resolve(__dirname, '../../.env'), // build: api/dist/src → api/.env
].find((file) => fs.existsSync(file));
if (envFile) dotenv.config({ path: envFile });

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variável de ambiente ausente: ${name}`);
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: required('JWT_SECRET'),
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-3-flash-preview',
  geminiBaseUrl:
    process.env.GEMINI_BASE_URL?.trim() ||
    'https://generativelanguage.googleapis.com/v1beta',
};
