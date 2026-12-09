import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import type { RequestHandler } from 'express';

export const DAY_MS = 86_400_000;
const minute = 60_000;
const trackedPaths = new Set(['/gameplay/settings', '/profile/sync', '/scores', '/equipment/wallet', '/equipment/packs/open']);

export function trackGameActivity(db: DatabaseSync): RequestHandler {
  const secret = String(db.prepare('SELECT secret FROM activity_secret WHERE id=1').get()?.secret);
  const touch = db.prepare(`
    INSERT INTO activity_ips(digest,last_seen) VALUES(?,?)
    ON CONFLICT(digest) DO UPDATE SET last_seen=excluded.last_seen
    WHERE activity_ips.last_seen < excluded.last_seen - ?
  `);
  const prune = db.prepare('DELETE FROM activity_ips WHERE last_seen < ?');
  let lastPruned = Date.now();
  prune.run(lastPruned - 7 * DAY_MS);
  return (req, res, next) => {
    const address = req.ip ?? req.socket.remoteAddress;
    const ip = address?.replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, '');
    if (ip && isIP(ip) && trackedPaths.has(req.path)) {
      // A failed probe and an admin request do not count as game activity.
      res.on('finish', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) return;
        const digest = createHmac('sha256', secret).update(ip).digest('hex');
        const now = Date.now();
        touch.run(digest, now, minute);
        if (now - lastPruned >= 60 * minute) {
          prune.run(now - 7 * DAY_MS);
          lastPruned = now;
        }
      });
    }
    next();
  };
}
