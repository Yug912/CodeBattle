import jwt from 'jsonwebtoken';
import { config } from './config.js';

/** Socket.io middleware: verifies the API-issued JWT and sets socket.data.user = { userId, username } */
export function socketAuth(socket, next) {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('unauthorized'));
  try {
    const { sub, username } = jwt.verify(token, config.jwtSecret);
    socket.data.user = { userId: sub, username };
    next();
  } catch {
    next(new Error('unauthorized'));
  }
}
