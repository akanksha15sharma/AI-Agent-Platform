// Explicit pre-deployment check: no credentials, prompts, or replies are logged.
// MongoDB ping is read-only. Gemini makes one small, potentially billable request.
import mongoose from 'mongoose';

let failed = false;
try {
  const { env } = await import('../src/config/env.js');
  const { generateReply } = await import('../src/services/gemini.js');
  try {
    await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000, autoIndex: false, autoCreate: false });
    await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 5000 });
    console.log('MongoDB: PASS (read-only connectivity check; CRUD not verified).');
  } catch (error) {
    failed = true;
    const category = error.code === 18 ? 'authentication' : error.name === 'MongoParseError' ? 'URI format' : 'network/DNS/access';
    console.error(`MongoDB: FAIL (${category}; URI and driver details withheld).`);
  } finally { await mongoose.disconnect(); }
  try {
    const result = await generateReply('Reply with the single word OK.', [{ role: 'user', content: 'Synthetic deployment connection check.' }], { timeoutMs: 10000 });
    if (!result.reply) throw new Error('No reply');
    console.log('Gemini: PASS (configured key/model returned text; reply withheld).');
  } catch (error) {
    failed = true;
    console.error(`Gemini: FAIL (safe HTTP status ${error.statusCode || 500}; provider details withheld).`);
  }
} catch {
  failed = true;
  console.error('Configuration: FAIL. Check required server environment variables; supplied values withheld.');
} finally {
  await mongoose.disconnect();
  process.exitCode = failed ? 1 : 0;
}
