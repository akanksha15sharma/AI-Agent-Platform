import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export const getDatabaseStatus = () =>
  READY_STATES[mongoose.connection.readyState] ?? 'unknown';

export async function connectDB() {
  try {
    await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 5000 });
    console.log(`MongoDB connected (${mongoose.connection.name})`);
  } catch (error) {
    // Driver messages may contain the URI. Log only fixed, credential-safe guidance.
    const message = error.name === 'MongoParseError'
      ? 'Invalid MongoDB URI. Check its format and percent-encode credential special characters.'
      : error.code === 18
        ? 'MongoDB authentication failed. Check the Atlas database user and password.'
        : 'MongoDB connection failed. Check DNS/network access, Atlas IP access list, and database credentials.';
    console.error(message);
    // Keep the API available so /api/health can report the disconnected state.
  }
}

export async function disconnectDB() {
  await mongoose.disconnect();
}
