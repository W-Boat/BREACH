import 'dotenv/config';
import { resolve } from 'node:path';
import { createApp } from './index';

const port = Number(process.env.BREACH_API_PORT || 3423);
const host = process.env.BREACH_API_HOST || '127.0.0.1';
const { app } = createApp({
  dataDir: resolve(process.env.BREACH_DATA_DIR || '.breach'),
  adminPassword: process.env.BREACH_ADMIN_PASSWORD,
  staticDir: resolve('dist'),
  trustProxy: process.env.BREACH_TRUST_PROXY,
});
const server = app.listen(port, host, () => {
  const address = server.address();
  if (address && typeof address === 'object') console.log(`BREACH API listening on http://${host}:${address.port}`);
});
