import { existsSync } from 'node:fs';
import express, { type ErrorRequestHandler } from 'express';
import { createAdminRouter } from './admin';
import { openDatabase } from './database';
import { createPlayerRouter } from './player';

export function createApp(options: { dataDir: string; adminPassword?: string; staticDir?: string; trustProxy?: string }) {
  const db = openDatabase(options.dataDir);
  const app = express();
  app.disable('x-powered-by');
  if (options.trustProxy) app.set('trust proxy', options.trustProxy);
  app.use('/api', express.json({ limit: '24kb' }));
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api/admin', createAdminRouter(db, options.adminPassword));
  app.use('/api', createPlayerRouter(db));
  app.use('/api', (_req, res) => res.status(404).json({ message: '接口不存在' }));
  if (options.staticDir && existsSync(options.staticDir)) app.use(express.static(options.staticDir));
  const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
    const status = Number(error.status) || 500;
    if (status >= 500) console.error(error);
    res.status(status).json({ message: status >= 500 ? '服务暂时不可用' : '请求格式有误' });
  };
  app.use(handleError);
  return { app, db };
}
