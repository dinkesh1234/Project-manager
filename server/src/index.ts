import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { errorHandler } from './middleware/errorHandler.js';
import { roomRouter } from './routes/roomRoutes.js';
import { projectRouter } from './routes/projectRoutes.js';
import { stepRouter } from './routes/stepRoutes.js';
import { chatRouter } from './routes/chatRoutes.js';
import { initSocketServer } from './sockets/socketServer.js';

const PORT = Number(process.env.PORT ?? 4000);
const allowedOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const app = express();
const server = http.createServer(app);
initSocketServer(server, allowedOrigins);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);
app.use(express.json({ limit: '5mb' }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many room requests. Please wait a few minutes and try again.',
    },
  },
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/rooms/create', authLimiter);
app.use('/api/rooms/join', authLimiter);
app.use('/api', apiLimiter);

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

app.use('/api/rooms', roomRouter);
app.use('/api/project', projectRouter);
app.use('/api/steps', stepRouter);
app.use('/api/chat', chatRouter);

app.use(errorHandler);

server.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
