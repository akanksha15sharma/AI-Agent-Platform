import { HttpError } from '../utils/HttpError.js';

export const MAX_CHAT_MESSAGES = 21;
export const MAX_CHAT_CHARACTERS = 32000;
export const MAX_USER_CHARACTERS = 8000;
export const MAX_REPLY_CHARACTERS = 12000;

export function validateChat(body) {
  const messages = body?.messages;
  if (!Array.isArray(messages) || !messages.length || messages.length > MAX_CHAT_MESSAGES || messages.length % 2 !== 1) {
    throw new HttpError(400, 'Send 1–21 alternating messages, beginning and ending with a user message. Start a new chat if needed.');
  }
  let total = 0;
  const validated = messages.map((message, index) => {
    const role = index % 2 === 0 ? 'user' : 'assistant';
    const max = role === 'user' ? MAX_USER_CHARACTERS : MAX_REPLY_CHARACTERS;
    if (!message || message.role !== role || typeof message.content !== 'string' || !message.content.trim() || message.content.length > max) {
      throw new HttpError(400, `Invalid chat message. Expected ${role} text with at most ${max} characters.`);
    }
    const content = message.content.trim();
    total += content.length;
    return { role, content };
  });
  if (total > MAX_CHAT_CHARACTERS) throw new HttpError(400, 'Chat context is too long. Start a new chat.');
  return validated;
}
