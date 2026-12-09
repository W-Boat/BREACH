import { Router } from 'express';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import {
  audit, checkOperatorPassword, createOperatorSession, endOperatorSession, getOperatorPassword, hasOperatorSession,
  initializeOperatorPassword, matchesPassword, numberIn, readText, transact, validIdentifier,
} from './database';
import { DAY_MS } from './activity';

type Row = Record<string, SQLInputValue>;
const resources = {
  players: ['id', 'nickname', 'nickname_override', 'crystals', 'banned', 'created', 'last_seen'],
  scores: ['id', 'player_id', 'mode', 'depth', 'score', 'combo', 'difficulty', 'intensity', 'ruleset', 'hidden', 'created'],
  announcements: ['id', 'title', 'message', 'enabled', 'updated'],
  catalog: ['id', 'label', 'kind', 'enabled'],
  inventory: ['id', 'player_id', 'card_id', 'created'],
  packs: ['id', 'player_id', 'request_id', 'count', 'cost', 'balance', 'rewards', 'created'],
  grants: ['id', 'player_id', 'crystals', 'reason', 'created'],
  settings: ['id', 'label', 'enabled'],
  audit: ['id', 'action', 'target', 'created'],
} as const;
type Resource = keyof typeof resources;
const booleanFields = new Set(['banned', 'enabled', 'hidden']);
const toRecord = (row: Row) => Object.fromEntries(Object.entries(row).map(([key, value]) =>
  [key, booleanFields.has(key) ? Boolean(value) : value]));

function decode(raw: unknown): unknown {
  if (typeof raw !== 'string') return;
  try { return JSON.parse(raw); } catch { return; }
}

function listQuery(db: DatabaseSync, table: Resource, params: Record<string, unknown>) {
  const columns: readonly string[] = resources[table];
  const range = decode(params.range);
  const sort = decode(params.sort);
  const filters = decode(params.filter);
  const start = Array.isArray(range) ? numberIn(range[0], 0, 1_000_000) ?? 0 : 0;
  const end = Array.isArray(range) ? numberIn(range[1], start, start + 999) ?? start + 24 : start + 24;
  const column = Array.isArray(sort) && columns.includes(sort[0]) ? sort[0] : 'id';
  const order = Array.isArray(sort) && sort[1] === 'ASC' ? 'ASC' : 'DESC';
  const predicates: string[] = [];
  const args: SQLInputValue[] = [];
  if (filters && typeof filters === 'object') {
    for (const [key, value] of Object.entries(filters)) {
      const bounded = Array.isArray(value) ? value.slice(0, 100) : [value];
      const usable = bounded.filter(item => ['string', 'number', 'boolean'].includes(typeof item));
      if (columns.includes(key) && usable.length) {
        predicates.push(`${key} IN (${usable.map(() => '?').join(',')})`);
        args.push(...usable.map(item => typeof item === 'boolean' ? Number(item) : item));
      }
    }
    if (typeof (filters as { q?: unknown }).q === 'string') {
      const searchable = columns.filter(key => /^(id|nickname|nickname_override|title|player_id|label|action|mode|card_id|request_id|target|reason)$/.test(key));
      const phrase = '%' + readText((filters as { q: string }).q, 96) + '%';
      if (searchable.length) {
        predicates.push(`(${searchable.map(key => `${key} LIKE ?`).join(' OR ')})`);
        args.push(...searchable.map(() => phrase));
      }
    }
  }
  const where = predicates.length ? ' WHERE ' + predicates.join(' AND ') : '';
  const total = Number(db.prepare(`SELECT COUNT(*) AS total FROM ${table}${where}`).get(...args)?.total);
  const rows = db.prepare(`SELECT ${columns.join(',')} FROM ${table}${where} ORDER BY ${column} ${order}, id LIMIT ? OFFSET ?`)
    .all(...args, end - start + 1, start).map(toRecord);
  return { rows, total, start };
}

function getRecord(db: DatabaseSync, table: Resource, id: string) {
  const result = db.prepare(`SELECT ${resources[table].join(',')} FROM ${table} WHERE id=?`).get(id);
  return result ? toRecord(result) : undefined;
}

export function createAdminRouter(db: DatabaseSync, secret: string | undefined) {
  const router = Router();
  const failures = new Map<string, { attempts: number; reset: number }>();
  router.post('/session', (req, res) => {
    const stored = getOperatorPassword(db);
    if (!stored && (!secret || secret.length < 16)) { res.status(503).json({ message: '管理账号尚未配置' }); return; }
    const ip = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    const now = Date.now();
    for (const [key, attempt] of failures) if (attempt.reset <= now) failures.delete(key);
    const rate = failures.get(ip) ?? { attempts: 0, reset: now + 300_000 };
    if (rate.attempts >= 8) { res.status(429).json({ message: '请稍后再试' }); return; }
    const { username, password, newPassword } = req.body ?? {};
    if (username !== 'admin' || !(stored ? checkOperatorPassword(password, stored) : matchesPassword(password, secret))) {
      rate.attempts++;
      failures.set(ip, rate);
      res.status(401).json({ message: '账号或密码错误' }); return;
    }
    if (!stored) {
      if (newPassword === undefined) {
        res.status(409).json({ code: 'password_change_required', message: '首次登录请更换密码' });
        return;
      }
      if (typeof newPassword !== 'string' || newPassword.trim().length < 16 || newPassword.length > 512 || newPassword === password) {
        res.status(422).json({ message: '新密码须至少 16 个字符，并与初始密码不同' });
        return;
      }
      if (!initializeOperatorPassword(db, newPassword)) {
        res.status(409).json({ message: '初始密码已更新，请用新密码登录' });
        return;
      }
    }
    failures.delete(ip);
    createOperatorSession(db, req, res);
    audit(db, '登录', 'admin');
    res.json({ id: 'admin', fullName: '破层运营' });
  });
  router.use((req, res, next) => {
    if (!getOperatorPassword(db) || !hasOperatorSession(db, req)) { res.status(401).json({ message: '请登录' }); return; }
    next();
  });
  router.get('/session', (_req, res) => res.json({ id: 'admin', fullName: '破层运营' }));
  router.delete('/session', (req, res) => { endOperatorSession(db, req, res); res.sendStatus(204); });

  router.get('/overview', (_req, res) => {
    const now = Date.now();
    const labels = [
      ['players', '玩家总数', 'SELECT COUNT(*) AS value FROM players'],
      ['new', '近 24 小时新增玩家', 'SELECT COUNT(*) AS value FROM players WHERE created >= ?', now - DAY_MS],
      ['active', '近 24 小时活跃玩家', 'SELECT COUNT(*) AS value FROM players WHERE last_seen >= ?', now - DAY_MS],
      ['active-week', '近 7 天活跃玩家', 'SELECT COUNT(*) AS value FROM players WHERE last_seen >= ?', now - 7 * DAY_MS],
      ['ips', '近 24 小时独立活跃 IP', 'SELECT COUNT(*) AS value FROM activity_ips WHERE last_seen >= ?', now - DAY_MS],
      ['ips-week', '近 7 天独立活跃 IP', 'SELECT COUNT(*) AS value FROM activity_ips WHERE last_seen >= ?', now - 7 * DAY_MS],
      ['scores', '对局记录', 'SELECT COUNT(*) AS value FROM scores'],
      ['purchases', '已开卡包', 'SELECT COUNT(*) AS value FROM packs'],
      ['inventory', '卡池发放件数', 'SELECT COUNT(*) AS value FROM inventory'],
    ] as const;
    const rows = labels.map(([id, label, sql, cutoff]) => ({
      id, label, value: db.prepare(sql).get(...(cutoff === undefined ? [] : [cutoff]))?.value,
    }));
    res.set('Content-Range', `overview 0-${rows.length - 1}/${rows.length}`).json(rows);
  });
  router.param('resource', (_req, res, next, key) => {
    if (!Object.hasOwn(resources, key)) { res.sendStatus(404); return; }
    next();
  });
  router.get('/:resource', (req, res) => {
    const table = req.params.resource as Resource;
    const { rows, total, start } = listQuery(db, table, req.query);
    res.set('Content-Range', total === 0 || rows.length === 0 ? `${table} */${total}` :
      `${table} ${start}-${start + rows.length - 1}/${total}`).json(rows);
  });
  router.get('/:resource/:id', (req, res) => {
    const row = getRecord(db, req.params.resource as Resource, req.params.id);
    if (row) res.json(row); else res.sendStatus(404);
  });

  router.post('/:resource', (req, res) => {
    const table = req.params.resource as Resource;
    let id: number;
    if (table === 'announcements') {
      const title = readText(req.body?.title, 64);
      const message = readText(req.body?.message, 400);
      if (!title || !message) { res.status(422).json({ message: '公告需要标题和内容' }); return; }
      id = transact(db, () => {
        const row = db.prepare('INSERT INTO announcements(title,message,enabled,updated) VALUES(?,?,?,?)')
          .run(title, message, Number(req.body.enabled === true), Date.now());
        audit(db, '创建公告', String(row.lastInsertRowid));
        return Number(row.lastInsertRowid);
      });
    } else if (table === 'grants') {
      const player = req.body?.player_id;
      const amount = numberIn(req.body?.crystals, 1, 100_000);
      const reason = readText(req.body?.reason, 200);
      if (!validIdentifier(player) || !amount || !reason ||
        !db.prepare('SELECT 1 FROM players WHERE id=? AND banned=0').get(player)) {
        res.status(422).json({ message: '需要有效玩家、碎晶数量和发放原因' }); return;
      }
      id = transact(db, () => {
        db.prepare('UPDATE players SET crystals=crystals+? WHERE id=?').run(amount, player);
        const row = db.prepare('INSERT INTO grants(player_id,crystals,reason,created) VALUES(?,?,?,?)').run(player, amount, reason, Date.now());
        audit(db, '发放碎晶', `${player} +${amount} #${row.lastInsertRowid}`);
        return Number(row.lastInsertRowid);
      });
    } else { res.sendStatus(405); return; }
    res.status(201).json(getRecord(db, table, String(id)));
  });

  router.put('/:resource/:id', (req, res) => {
    const table = req.params.resource as Resource;
    const id = req.params.id;
    const current = getRecord(db, table, id);
    if (!current) { res.sendStatus(404); return; }
    const next: Row = {};
    if (table === 'announcements') {
      next.title = readText(req.body?.title, 64);
      next.message = readText(req.body?.message, 400);
      next.updated = Date.now();
      if (!next.title || !next.message) { res.status(422).json({ message: '公告需要标题和内容' }); return; }
    }
    if (table === 'players' && 'nickname_override' in (req.body ?? {})) {
      next.nickname_override = readText(req.body.nickname_override, 12) || null;
    }
    const toggle = table === 'players' ? 'banned' : table === 'scores' ? 'hidden'
      : ['announcements', 'catalog', 'settings'].includes(table) ? 'enabled' : undefined;
    if (toggle && typeof req.body?.[toggle] === 'boolean') next[toggle] = Number(req.body[toggle]);
    const fields = Object.keys(next);
    if (!fields.length) { res.sendStatus(405); return; }
    const record = transact(db, () => {
      db.prepare(`UPDATE ${table} SET ${fields.map(key => key + '=?').join(',')} WHERE id=?`).run(...Object.values(next), id);
      audit(db, '更新 ' + table, id);
      return getRecord(db, table, id);
    });
    res.json(record);
  });

  router.delete('/:resource/:id', (req, res) => {
    const table = req.params.resource as Resource;
    if (table !== 'announcements') { res.sendStatus(405); return; }
    const id = req.params.id;
    const deleted = transact(db, () => {
      const current = getRecord(db, table, id);
      if (!current) return;
      db.prepare('DELETE FROM announcements WHERE id=?').run(id);
      audit(db, '删除公告', id);
      return current;
    });
    if (!deleted) { res.sendStatus(404); return; }
    res.json(deleted);
  });
  return router;
}
