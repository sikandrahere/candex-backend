import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { ApolloServerPluginDrainHttpServer } from '@apollo/server/plugin/drainHttpServer';
import { makeExecutableSchema } from '@graphql-tools/schema';
import cors from 'cors';
import express from 'express';
import env from './config/env.js';
import logger from './logger/winston.js';
import { connectDB } from './config/database.js';
import { connectRedis } from './config/redis.js';
import { resolveUserFromToken } from './middlewares/auth.js';
import { seedDefaultPlatforms } from './services/platforms/adapterRegistry.js';
import { setSocketIo } from './services/notifications/alertService.js';
import {
  setupTelegramWebhook,
  startTelegramPolling,
} from './services/notifications/telegramBotService.js';
import { startBullWorkers, startCronScheduler } from './workers/index.js';
import { typeDefs, resolvers } from './graphql/schema.js';
import app from './app.js';

await Promise.all([connectDB(), connectRedis()]);
await seedDefaultPlatforms();

const httpServer = http.createServer(app);

const io = new SocketIOServer(httpServer, {
  cors: {
    origin: env.clientUrl.split(',').map((s) => s.trim()),
    credentials: true,
  },
});

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    const user = await resolveUserFromToken(token);
    if (!user) return next(new Error('Unauthorized'));
    socket.user = user;
    next();
  } catch {
    next(new Error('Unauthorized'));
  }
});

io.on('connection', (socket) => {
  socket.join(`user:${String(socket.user._id)}`);
  socket.emit('connected', { userId: String(socket.user._id) });
});

setSocketIo(io);

const schema = makeExecutableSchema({ typeDefs, resolvers });
const apolloServer = new ApolloServer({
  schema,
  plugins: [ApolloServerPluginDrainHttpServer({ httpServer })],
});

await apolloServer.start();

app.use(
  '/graphql',
  cors({ origin: env.clientUrl.split(',').map((s) => s.trim()), credentials: true }),
  express.json(),
  expressMiddleware(apolloServer, {
    context: async ({ req }) => {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
      const user = await resolveUserFromToken(token).catch(() => null);
      return { user };
    },
  })
);

if (env.runWorkersInProcess) {
  startBullWorkers();
}
if (env.enableCronScheduler) {
  startCronScheduler();
}
startTelegramPolling();
if (!env.telegramPolling) {
  setupTelegramWebhook();
}

httpServer.listen(env.port, () => {
  logger.info(`Candex API + GraphQL + Socket.io running on port ${env.port}`);
});

const shutdown = () => {
  logger.info('Shutting down Candex API server gracefully...');
  httpServer.close(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
