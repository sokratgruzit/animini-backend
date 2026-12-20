import dotenv from 'dotenv';
import http from 'http';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';

dotenv.config();

import authRouter from './routes/auth';
import walletRouter from './routes/wallet';
import videoRouter from './routes/video';
import interactionRouter from './routes/interaction';
import reputationRouter from './routes/reputation';
import adminRouter from './routes/admin';
import analyticsRouter from './routes/analytics';
import chatRouter from './routes/chat';
import guestRouter from './routes/guest';

import { initTransactionWorker } from './workers/transaction-worker';
import { initReputationWorker } from './workers/reputation-worker';
import { eventService } from './services/event-service';

const app = express();
const server = http.createServer(app);

app.use(
  cors({
    origin: [
      'http://localhost:5173',
      'https://animini-frontend.vercel.app',
      'https://animini.space',
      'http://89.232.177.68',
      'https://www.animini.space',
      /\.vercel\.app$/,
    ],
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept-Language'],
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
app.use(cookieParser());

app.use('/api/auth', authRouter);
app.use('/api/wallet', walletRouter);
app.use('/api/videos', videoRouter);
app.use('/api/interactions', interactionRouter);
app.use('/api/reputation', reputationRouter);
app.use('/api/admin', adminRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/chat', chatRouter);
app.use('/api/guest', guestRouter);

const PORT = process.env.PORT || 5000;

eventService.init(server);

server.listen(PORT, async () => {
  initTransactionWorker();
  initReputationWorker();

  console.log(`Server started on http://localhost:${PORT}`);
});
