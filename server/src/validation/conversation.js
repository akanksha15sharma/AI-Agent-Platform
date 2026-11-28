import { HttpError } from '../utils/HttpError.js';
import { MAX_CHAT_CHARACTERS, MAX_CHAT_MESSAGES, MAX_USER_CHARACTERS } from './chat.js';

export function validateTitle(title) {
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 100) {
    throw new HttpError(400, 'Conversation title must contain 1–100 characters.');
  }
  return title.trim();
}

export function validateMessage(body) {
  if (typeof body?.content !== 'string' || !body.content.trim() || body.content.length > MAX_USER_CHARACTERS) {
    throw new HttpError(400, 'Message must contain 1–8000 characters.');
  }
  if (typeof body.requestId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId)) {
    throw new HttpError(400, 'A UUID v4 requestId is required.');
  }
  if (!Number.isSafeInteger(body.revision) || body.revision < 0) throw new HttpError(400, 'A valid conversation revision is required.');
  return { content: body.content.trim(), requestId: body.requestId, revision: body.revision };
}

export function buildContext(savedMessages, content) {
  let total = content.length;
  let start = savedMessages.length;
  // Keep complete recent exchanges, while retaining the full transcript in MongoDB.
  while (start >= 2 && savedMessages.length - start + 3 <= MAX_CHAT_MESSAGES) {
    const size = savedMessages[start - 2].content.length + savedMessages[start - 1].content.length;
    if (total + size > MAX_CHAT_CHARACTERS) break;
    total += size; start -= 2;
  }
  return [...savedMessages.slice(start).map(({ role, content: text }) => ({ role, content: text })), { role: 'user', content }];
}
