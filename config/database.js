import mongoose from 'mongoose';
import env from './env.js';
import logger from '../logger/winston.js';

export async function connectDB() {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongoUri, {
    autoIndex: true,
    maxPoolSize: 15,
  });
  logger.info('MongoDB connected', { db: mongoose.connection.name });
  return mongoose.connection;
}
