import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { getDb } from './db.js';
import { startCentralSimulationLoop } from './services/dispatchSimulationEngine.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';

export function createApp() {
  getDb();
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  app.use('/api/auth', authRoutes);
  app.use('/api', publicRoutes);
  app.use('/api/admin', adminRoutes);

  app.use((err, _req, res, _next) => {
    console.error('[resq-api error]', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

if (process.argv[1] && process.argv[1].endsWith('index.js')) {
  const port = Number(process.env.PORT) || 4000;
  const app = createApp();
  app.listen(port, () => {
    startCentralSimulationLoop();
    console.log(`[resq-api] listening on http://localhost:${port}`);
  });
}
