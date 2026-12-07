import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { getAllowedClientOrigins } from './clientOrigins.js';
import { config } from './env.js';
import { findRecord } from '../data/repository.js';

export function configureSocket(httpServer) {
  const allowedOrigins = getAllowedClientOrigins();
  const io = new Server(httpServer, {
    cors: { origin: allowedOrigins, methods: ['GET', 'POST'] },
  });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required'));
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch {
      return next(new Error('Invalid or expired token'));
    }
    try {
      const user = await findRecord('users', (entry) => entry.id === payload.sub);
      if (!user || user.isVerified !== true || user.isBlocked) {
        return next(new Error('The authenticated user is unavailable'));
      }
      socket.data.user = { sub: user.id, role: payload.role };
      return next();
    } catch (error) {
      return next(error);
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.user.sub;
    if (typeof userId === 'string' && userId) socket.join(`user:${userId}`);
  });

  return io;
}
