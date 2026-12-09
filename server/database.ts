import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Request, Response } from 'express';
import { OWNABLE_CARDS } from '../src/game/services/EquipmentPacks';

export const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export const validIdentifier = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9_:-]{3,96}$/i.test(value);

export function numberIn(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max ? value : null;
}

export function readText(value: unknown, max: number) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function openDatabase(directory: string) {
  mkdirSync(directory, { recursive: true });
  const db = new DatabaseSync(resolve(directory, 'game.sqlite'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY, nickname TEXT NOT NULL, nickname_override TEXT, session_hash TEXT NOT NULL UNIQUE, created INTEGER NOT NULL,
      last_seen INTEGER NOT NULL, banned INTEGER NOT NULL DEFAULT 0, crystals INTEGER NOT NULL DEFAULT 60 CHECK(crystals >= 0)
    );
    CREATE TABLE IF NOT EXISTS scores (
      id TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id), run_id TEXT NOT NULL,
      mode TEXT NOT NULL, depth INTEGER NOT NULL, score INTEGER NOT NULL, combo INTEGER NOT NULL,
      difficulty INTEGER NOT NULL, intensity TEXT NOT NULL, ruleset TEXT NOT NULL, day TEXT NOT NULL,
      created INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, UNIQUE(player_id, run_id)
    );
    CREATE INDEX IF NOT EXISTS rank_lookup ON scores (mode,ruleset,day,hidden,score DESC);
    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY, title TEXT NOT NULL, message TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (id TEXT PRIMARY KEY, label TEXT NOT NULL, enabled INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS players_seen ON players(last_seen);
    CREATE INDEX IF NOT EXISTS players_created ON players(created);
    CREATE TABLE IF NOT EXISTS activity_secret (id INTEGER PRIMARY KEY CHECK(id=1), secret TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS activity_ips (digest TEXT PRIMARY KEY, last_seen INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS activity_ip_seen ON activity_ips(last_seen);
    CREATE TABLE IF NOT EXISTS catalog (id TEXT PRIMARY KEY, label TEXT NOT NULL, kind TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS inventory (
      id INTEGER PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id), card_id TEXT NOT NULL REFERENCES catalog(id),
      created INTEGER NOT NULL, UNIQUE(player_id,card_id)
    );
    CREATE TABLE IF NOT EXISTS packs (
      id INTEGER PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id), request_id TEXT NOT NULL,
      count INTEGER NOT NULL, cost INTEGER NOT NULL, balance INTEGER NOT NULL, rewards TEXT NOT NULL, created INTEGER NOT NULL,
      UNIQUE(player_id,request_id)
    );
    CREATE TABLE IF NOT EXISTS grants (
      id INTEGER PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id), crystals INTEGER NOT NULL CHECK(crystals > 0),
      reason TEXT NOT NULL, created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, action TEXT NOT NULL, target TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS operator_sessions (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS operator_password (
      id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT NOT NULL, digest TEXT NOT NULL
    );
    INSERT OR IGNORE INTO settings VALUES ('scores','接收比赛成绩',1);
    INSERT OR IGNORE INTO settings VALUES ('packs','开放联机卡包',1);
    INSERT OR IGNORE INTO settings VALUES ('pack-animations','卡池开包与翻牌演出',1);
    INSERT OR IGNORE INTO settings VALUES ('mechanic-echo','天才机关 · 回声落点',1);
    INSERT OR IGNORE INTO settings VALUES ('mechanic-spring','天才机关 · 弹射板',1);
    INSERT OR IGNORE INTO settings VALUES ('mechanic-timedGate','天才机关 · 定时门',1);
  `);
  db.prepare('INSERT OR IGNORE INTO activity_secret(id,secret) VALUES(1,?)').run(randomBytes(32).toString('hex'));
  const insert = db.prepare('INSERT OR IGNORE INTO catalog(id,label,kind) VALUES (?,?,?)');
  for (const card of OWNABLE_CARDS) insert.run(card.id, card.label, card.kind);
  return db;
}

export function transact<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const output = work();
    db.exec('COMMIT');
    return output;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function audit(db: DatabaseSync, action: string, target: string) {
  db.prepare('INSERT INTO audit(action,target,created) VALUES(?,?,?)').run(action, target, Date.now());
}

export function readFlag(db: DatabaseSync, id: string) {
  return db.prepare('SELECT enabled FROM settings WHERE id=?').get(id)?.enabled === 1;
}

export function matchesPassword(provided: unknown, secret: string | undefined) {
  return typeof provided === 'string' && provided.length <= 512 && !!secret && secret.length >= 16 &&
    timingSafeEqual(Buffer.from(hash(provided)), Buffer.from(hash(secret)));
}

export function getOperatorPassword(db: DatabaseSync) {
  return db.prepare('SELECT salt,digest FROM operator_password WHERE id=1').get() as
    { salt: string; digest: string } | undefined;
}

export function checkOperatorPassword(provided: unknown, record: NonNullable<ReturnType<typeof getOperatorPassword>>) {
  return typeof provided === 'string' && provided.length <= 512 &&
    timingSafeEqual(scryptSync(provided, Buffer.from(record.salt, 'hex'), 64), Buffer.from(record.digest, 'hex'));
}

export function initializeOperatorPassword(db: DatabaseSync, password: string) {
  const salt = randomBytes(32);
  const digest = scryptSync(password, salt, 64).toString('hex');
  return transact(db, () => {
    const inserted = db.prepare('INSERT OR IGNORE INTO operator_password VALUES(1,?,?)').run(salt.toString('hex'), digest);
    if (!inserted.changes) return false;
    db.exec('DELETE FROM operator_sessions');
    audit(db, '首次登录更换密码', 'admin');
    return true;
  });
}

const operatorCookie = 'breach_operator';
const sessionDuration = 8 * 60 * 60 * 1000;
export function readOperatorToken(req: Request) {
  return req.headers.cookie?.match(/(?:^|;\s*)breach_operator=([0-9a-f]{64})(?:;|$)/)?.[1];
}

export function createOperatorSession(db: DatabaseSync, req: Request, res: Response) {
  const token = randomBytes(32).toString('hex');
  const previous = readOperatorToken(req);
  if (previous) db.prepare('DELETE FROM operator_sessions WHERE digest=?').run(hash(previous));
  db.prepare('DELETE FROM operator_sessions WHERE expires<=?').run(Date.now());
  db.prepare('INSERT INTO operator_sessions VALUES(?,?)').run(hash(token), Date.now() + sessionDuration);
  res.cookie(operatorCookie, token, {
    httpOnly: true, secure: req.secure, sameSite: 'strict', path: '/api/admin', maxAge: sessionDuration,
  });
}

export function hasOperatorSession(db: DatabaseSync, req: Request) {
  const token = readOperatorToken(req);
  return Boolean(token && db.prepare('SELECT 1 FROM operator_sessions WHERE digest=? AND expires>?').get(hash(token), Date.now()));
}

export function endOperatorSession(db: DatabaseSync, req: Request, res: Response) {
  const token = readOperatorToken(req);
  if (token) db.prepare('DELETE FROM operator_sessions WHERE digest=?').run(hash(token));
  res.clearCookie(operatorCookie, { path: '/api/admin', httpOnly: true, secure: req.secure, sameSite: 'strict' });
}

export function getPlayerToken(req: Request) {
  return req.headers.authorization?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
}

export function authenticatedPlayer(db: DatabaseSync, req: Request) {
  const token = getPlayerToken(req);
  if (!token) return undefined;
  return db.prepare('SELECT id,COALESCE(nickname_override,nickname) AS nickname,banned,crystals FROM players WHERE session_hash=?').get(hash(token)) as
    { id: string; nickname: string; banned: number; crystals: number } | undefined;
}
