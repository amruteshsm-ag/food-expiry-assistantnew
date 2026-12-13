
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);

dotenv.config({
  path: path.resolve(currentDir, '../.env'),
});

const parsedPort = Number.parseInt(process.env.PORT || '5000', 10);
const rawClientOrigin = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').trim();
const allowedOrigins = rawClientOrigin
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
const supabaseServiceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const llmApiKey = (process.env.LLM_API_KEY || '').trim();
const llmBaseUrl = (process.env.LLM_BASE_URL || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
const llmModel = (process.env.LLM_MODEL || 'gpt-4o-mini').trim();

export const env = {
  port: Number.isNaN(parsedPort) ? 5000 : parsedPort,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin: allowedOrigins[0] || 'http://localhost:5173',
  allowedOrigins,
  serveClient: process.env.SERVE_CLIENT === 'true',
  isProduction: process.env.NODE_ENV === 'production',
  supabase: {
    url: supabaseUrl,
    anonKey: supabaseAnonKey,
    serviceRoleKey: supabaseServiceRoleKey,
    hasAnonKey: Boolean(supabaseUrl && supabaseAnonKey),
    hasServiceRoleKey: Boolean(supabaseUrl && supabaseServiceRoleKey),
    isConfigured: Boolean(supabaseUrl && (supabaseServiceRoleKey || supabaseAnonKey)),
  },
  llm: {
    apiKey: llmApiKey,
    baseUrl: llmBaseUrl,
    model: llmModel,
    isConfigured: Boolean(llmApiKey),
  },
};
