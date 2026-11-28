import { HttpError } from '../utils/HttpError.js';

// Shared across all agents for a user. Use a shared store for multiple API instances.
export function createChatLimiter({ limit = 20, windowMs = 60000, now = Date.now } = {}) {
  const users = new Map();
  return {
    acquire(userId) {
      const time = now();
      for (const [id, entry] of users) if (!entry.running && entry.reset <= time) users.delete(id);
      const key = String(userId);
      let entry = users.get(key);
      const reject = (message, seconds) => {
        const error = new HttpError(429, message);
        error.retryAfter = seconds;
        throw error;
      };
      if (!entry && users.size >= 10000) reject('Chat is busy. Please try again shortly.', 60);
      if (entry?.running) reject('A reply is already being generated. Wait before sending another message.', 1);
      if (!entry || entry.reset <= time) entry = { count: 0, reset: time + windowMs, running: false };
      if (entry.count >= limit) reject('Chat rate limit reached. Please wait before sending again.', Math.max(1, Math.ceil((entry.reset - time) / 1000)));
      entry.count += 1;
      entry.running = true;
      users.set(key, entry);
      return () => { entry.running = false; };
    },
  };
}
