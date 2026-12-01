import { randomBytes } from 'node:crypto';

// Tests never depend on developer secrets or contact the configured Atlas cluster.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomBytes(32).toString('hex');
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/ai-agent-platform-tests';
process.env.GEMINI_API_KEY = 'test-only-gemini-key';
process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
process.env.RESEND_API_KEY = 'test-only-email-key';
process.env.RESET_EMAIL_FROM = 'AI Agent Platform <security@example.test>';
process.env.PASSWORD_RESET_ORIGIN = 'http://localhost:5174';
process.env.CLIENT_URL = 'http://localhost:5174';
await import('./agents.test.js');
await import('./auth.test.js');
await import('./chat.test.js');
await import('./conversations.test.js');
await import('./dashboard.test.js');
await import('./templates.test.js');
await import('./workflows.test.js');
await import('./search.test.js');
await import('./notifications.test.js');

await import('./http.test.js');
await import('./deployment.test.js');
await import('./passwordRecovery.test.js');
await import('./changePassword.test.js');
await import('./profile.test.js');
await import('./deleteAccount.test.js');
