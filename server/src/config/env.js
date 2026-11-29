import { deploymentSettings } from './deployment.js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

// Always load this server's configuration, regardless of the launch directory.
dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });

const deployment = deploymentSettings(process.env);

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  ...deployment,
  geminiApiKey: process.env.GEMINI_API_KEY?.trim(),
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
  resendApiKey: process.env.RESEND_API_KEY?.trim(),
  resetEmailFrom: process.env.RESET_EMAIL_FROM?.trim(),
  passwordResetOrigin: process.env.PASSWORD_RESET_ORIGIN?.trim().replace(/\/$/, '') || deployment.clientOrigins[0],
  jwtSecret: process.env.JWT_SECRET,
  mongodbUri:
    process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/ai-agent-platform',
});

export const isProduction = env.nodeEnv === 'production';

if (!env.jwtSecret || Buffer.byteLength(env.jwtSecret, 'utf8') < 32) {
  throw new Error('JWT_SECRET must be configured with at least 32 random bytes.');
}

if (!env.clientOrigins.includes(env.passwordResetOrigin)) throw new Error('PASSWORD_RESET_ORIGIN must be one of the exact CLIENT_URL origins.');
