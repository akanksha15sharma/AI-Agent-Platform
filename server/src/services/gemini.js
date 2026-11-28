import { env } from '../config/env.js';
import { HttpError } from '../utils/HttpError.js';
import { MAX_REPLY_CHARACTERS } from '../validation/chat.js';

function retrySeconds(value) {
  if (!value) return 60;
  const numeric = Number(value);
  const seconds = Number.isFinite(numeric) ? numeric : Math.ceil((Date.parse(value) - Date.now()) / 1000);
  return Number.isFinite(seconds) ? Math.min(3600, Math.max(1, Math.ceil(seconds))) : 60;
}

export async function generateReply(instructions, messages, {
  apiKey = env.geminiApiKey, model = env.geminiModel, fetchImpl = globalThis.fetch,
  signal, timeoutMs = 45000,
} = {}) {
  if (!apiKey) throw new HttpError(503, 'Gemini is not configured. Add GEMINI_API_KEY to the server environment.');
  if (!/^[a-zA-Z0-9._-]+$/.test(model)) throw new HttpError(503, 'The server Gemini model configuration is invalid.');
  const timeout = AbortSignal.timeout(timeoutMs);
  const combined = signal ? AbortSignal.any([timeout, signal]) : timeout;
  let response;
  try {
    response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: combined,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions }] },
        contents: messages.map(({ role, content }) => ({ role: role === 'assistant' ? 'model' : 'user', parts: [{ text: content }] })),
        generationConfig: { maxOutputTokens: 2048, candidateCount: 1 },
      }),
    });
  } catch {
    if (signal?.aborted) throw new HttpError(408, 'Chat request cancelled.');
    if (timeout.aborted) throw new HttpError(504, 'Gemini took too long to respond. Please try again.');
    throw new HttpError(502, 'Cannot reach Gemini. Please try again shortly.');
  }
  // Never forward provider error bodies: they can contain credentials or prompts.
  if (!response.ok) {
    if (response.status === 429) {
      const error = new HttpError(429, 'Gemini quota or rate limit reached. Wait and check your Google AI Studio quota if this continues.');
      error.retryAfter = retrySeconds(response.headers.get('retry-after'));
      throw error;
    }
    if ([401, 403].includes(response.status)) throw new HttpError(503, 'Gemini rejected the server API credentials. Check the server key and its permissions.');
    if (response.status === 404) throw new HttpError(503, 'The configured Gemini model is unavailable. Check GEMINI_MODEL on the server.');
    if (response.status === 503) throw new HttpError(503, 'Gemini is temporarily busy. Please try again shortly.');
    throw new HttpError(502, 'Gemini could not complete this request. Please try again.');
  }
  let data;
  try { data = await response.json(); }
  catch {
    if (signal?.aborted) throw new HttpError(408, 'Chat request cancelled.');
    if (timeout.aborted) throw new HttpError(504, 'Gemini took too long to respond. Please try again.');
    throw new HttpError(502, 'Gemini returned an unreadable response. Please try again.');
  }
  const candidate = data?.candidates?.[0];
  if ((data?.promptFeedback?.blockReason && data.promptFeedback.blockReason !== 'BLOCK_REASON_UNSPECIFIED') ||
    ['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII', 'IMAGE_SAFETY'].includes(candidate?.finishReason)) {
    throw new HttpError(422, 'Gemini could not answer this message due to its content filters. Rephrase your message.');
  }
  const parts = candidate?.content?.parts;
  const text = Array.isArray(parts) ? parts.filter((part) => !part.thought && typeof part.text === 'string').map((part) => part.text).join('').trim() : '';
  if (!text) throw new HttpError(502, 'Gemini returned no text. Please try rephrasing your message.');
  return { reply: text.slice(0, MAX_REPLY_CHARACTERS), model, truncated: candidate.finishReason === 'MAX_TOKENS' || text.length > MAX_REPLY_CHARACTERS };
}
