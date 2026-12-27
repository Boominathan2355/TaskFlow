import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import connectDB from './config/database';

import authRoutes from './routes/auth';
import userRoutes from './routes/users';
import projectRoutes from './routes/projects';
import taskRoutes from './routes/tasks';
import notificationRoutes from './routes/notifications';
import activityRoutes from './routes/activity';
import uploadRoutes from './routes/upload';
import telegramRoutes from './routes/telegram';
import telegramWebhookRoutes from './routes/telegramWebhook';

const app = express();
const server = http.createServer(app);

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true,
  },
});

// Authenticate Socket.io connections via JWT
io.use((socket, next) => {
  const token =
    (socket.handshake.auth?.token as string | undefined) ||
    socket.handshake.headers.authorization?.split(' ')[1];

  if (!token) {
    next(new Error('Authentication error: Token required'));
    return;
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    next(new Error('Server configuration error'));
    return;
  }

  try {
    const decoded = jwt.verify(token, secret) as { userId: string };
    socket.data.userId = decoded.userId;
    next();
  } catch {
    next(new Error('Authentication error: Invalid token'));
  }
});

io.on('connection', (socket) => {
  console.log('A user connected:', socket.id);

  socket.on('join_project', (projectId: string) => {
    socket.join(projectId);
  });

  socket.on('join_user', (userId: string) => {
    if (socket.data.userId === userId) {
      socket.join(`user_${userId}`);
    }
  });

  socket.on('leave_project', (projectId: string) => {
    socket.leave(projectId);
  });

  socket.on('task_action', (data: { projectId?: string; action?: string; userName?: string }) => {
    if (data.projectId) {
      socket.to(data.projectId).emit('task_action_received', {
        ...data,
        user: {
          id: socket.id,
          name: data.userName || 'Someone',
        },
      });
    }
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

app.set('io', io);

connectDB();

// Security & core middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        'img-src': ["'self'", 'data:', 'blob:', 'https:'],
      },
    },
  })
);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts, please try again later.' },
});

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

if (process.env.NODE_ENV !== 'production') {
  app.use((req: Request, _res: Response, next: NextFunction) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
    next();
  });
}

// API Routes
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/activity', activityRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/telegram', telegramRoutes);
app.use('/telegram/webhook', telegramWebhookRoutes);

// Health check endpoint (includes DB state)
app.get('/api/health', (_req: Request, res: Response) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    status: dbReady ? 'OK' : 'DEGRADED',
    database: dbReady ? 'connected' : 'disconnected',
    message: 'Project Management API is running',
    timestamp: new Date().toISOString(),
  });
});

if (process.env.SERVE_CLIENT === 'true') {
  const clientDistCandidates = [
    path.resolve(__dirname, '..', '..', 'client', 'dist'),
    path.resolve(__dirname, '..', 'client', 'dist'),
  ];
  const clientDist = clientDistCandidates.find((dir) => fs.existsSync(dir));
  if (clientDist) {
    app.use(express.static(clientDist));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (
        req.path.startsWith('/api') ||
        req.path.startsWith('/uploads') ||
        req.path.startsWith('/telegram/webhook') ||
        req.path.startsWith('/socket.io')
      ) {
        next();
        return;
      }
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  } else {
    console.warn('SERVE_CLIENT=true but client/dist was not found in:', clientDistCandidates);
  }
} else {
  app.get('/', (_req: Request, res: Response) => {
    res.json({
      message: 'Project Management & Workflow Tracking API',
      version: '1.0.0',
      endpoints: {
        auth: '/api/auth',
        users: '/api/users',
        projects: '/api/projects',
        tasks: '/api/tasks',
        notifications: '/api/notifications',
        activity: '/api/activity',
        health: '/api/health',
      },
    });
  });
}

app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Route not found' });
});

app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
    ...(process.env.NODE_ENV !== 'production' && { stack: err.stack }),
  });
});

const PORT = process.env.PORT || 5000;

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  });
}

const shutdown = (signal: string): void => {
  console.log(`${signal} received. Shutting down gracefully...`);
  io.close();
  server.close(async () => {
    await mongoose.connection.close();
    process.exit(0);
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

export { app, server, io };
