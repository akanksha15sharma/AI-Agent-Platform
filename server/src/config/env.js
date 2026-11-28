import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

// Always load this server's configuration, regardless of the launch directory.
dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });

const parseOrigins = (value) =>
  value
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT) || 5001,
  clientOrigins: parseOrigins(process.env.CLIENT_URL ?? 'http://localhost:5174'),
  geminiApiKey: process.env.GEMINI_API_KEY?.trim(),
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
  jwtSecret: process.env.JWT_SECRET,
  mongodbUri:
    process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/ai-agent-platform',
});

export const isProduction = env.nodeEnv === 'production';

if (!env.jwtSecret || Buffer.byteLength(env.jwtSecret, 'utf8') < 32) {
  throw new Error('JWT_SECRET must be configured with at least 32 random bytes.');
}
