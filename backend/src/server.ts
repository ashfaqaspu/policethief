// ============================================================
// Paper Lots Backend — Main Server Entry Point
// ============================================================

import dotenv from 'dotenv';
dotenv.config();
import path from 'path';

import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server } from 'socket.io';
import { connectDB } from './config/database';
import { connectRedis } from './config/redis';
import apiRoutes from './routes/api';
import setupSockets from './sockets/gameSocket';

const app = express();
const server = http.createServer(app);

// ──────────────────────────────────────────────────────
// MIDDLEWARE
// ──────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Rate limiting (simple in-memory)
const rateLimitMap = new Map<string, { count: number; startTime: number }>();
app.use((req, res, next) => {
  const ip = req.ip || req.socket.remoteAddress || '';
  const now = Date.now();
  const windowMs = 60000;
  const maxRequests = 100;

  if (!rateLimitMap.has(ip)) {
    rateLimitMap.set(ip, { count: 1, startTime: now });
  } else {
    const entry = rateLimitMap.get(ip)!;
    if (now - entry.startTime > windowMs) {
      entry.count = 1;
      entry.startTime = now;
    } else {
      entry.count++;
      if (entry.count > maxRequests) {
        return res.status(429).json({ error: 'Too many requests. Please wait.' });
      }
    }
  }
  next();
});

// Clean up rate limit map
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of rateLimitMap.entries()) {
    if (now - entry.startTime > 120000) rateLimitMap.delete(ip);
  }
}, 60000);

// ──────────────────────────────────────────────────────
// API ROUTES
// ──────────────────────────────────────────────────────
app.use('/api', apiRoutes);

// Serving Frontend from backend - Enable unified deployment
const frontendPath = path.join(__dirname, '../../frontend/dist');
app.use(express.static(frontendPath));
app.get('*', (req, res) => {
  res.sendFile(path.join(frontendPath, 'index.html'));
});

// ──────────────────────────────────────────────────────
// WEBSOCKET
// ──────────────────────────────────────────────────────
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  pingTimeout: 30000,
  pingInterval: 10000,
  maxHttpBufferSize: 1e6,
});

setupSockets(io);

// ──────────────────────────────────────────────────────
// ERROR HANDLER
// ──────────────────────────────────────────────────────
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

// ──────────────────────────────────────────────────────
// START SERVER
// ──────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '3000', 10);

async function start() {
  // Attempt DB connections (non-blocking — game works without them)
  await connectDB();
  await connectRedis();

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`🎲 Paper Lots Server v2.0 running on port ${PORT}`);
    console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
  });
}

start();

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});
process.on('unhandledRejection', (err) => {
  console.error('Unhandled Rejection:', err);
});
