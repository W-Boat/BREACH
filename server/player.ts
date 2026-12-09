import { randomInt, randomUUID } from 'node:crypto';
import { Router } from 'express';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { DAILY_CLEAR_DEPTH, getRankTitle, isSpecialMode } from '../src/game/config';
import { GENIUS_MAX, GENIUS_MIN } from '../src/game/engine/TowerMechanics';
import { getTodayInfo } from '../src/game/prng';
import { drawUnowned, PACK_COST } from '../src/game/services/EquipmentPacks';
import { GAMEPLAY_RULESET, GENIUS_MECHANIC_FLAGS, type CloudGameplaySettings, type EquipmentOpenReceipt } from '../src/game/services/GameplayContract';
import { authenticatedPlayer, getPlayerToken, hash, numberIn, readText, readFlag, transact, validIdentifier } from './database';
import { trackGameActivity } from './activity';

const rankedModes = ['daily', 'endless', 'blitz', 'stage'];
const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const localCollection = (value: unknown) => new Set(
  (typeof value === 'string' ? value.slice(0, 8192).split(',') : []).filter(validIdentifier),
);

export function createPlayerRouter(db: DatabaseSync) {
  const router = Router();
  const clock = () => Date.now();
  router.use(trackGameActivity(db));
  router.get('/health', (_req, res) => res.json({ status: 'ok', ruleset: GAMEPLAY_RULESET }));
  router.get('/gameplay/settings', (_req, res) => {
    res.json({
      packAnimations: readFlag(db, 'pack-animations'),
      disabledMechanics: GENIUS_MECHANIC_FLAGS.filter(id => !readFlag(db, `mechanic-${id}`)),
    } satisfies CloudGameplaySettings);
  });
  router.post('/profile/sync', (req, res) => {
    const token = getPlayerToken(req);
    const id = req.body?.playerId;
    const nickname = readText(req.body?.nickname, 12);
    if (!token || !validIdentifier(id) || !nickname) {
      res.status(422).json({ message: '玩家资料无效' });
      return;
    }
    const result = transact(db, () => {
      const requested = db.prepare('SELECT id,session_hash,banned FROM players WHERE id=?').get(id);
      const digest = hash(token);
      if (requested) {
        if (requested.session_hash !== digest || requested.banned === 1) return false;
        db.prepare('UPDATE players SET last_seen=?,nickname=? WHERE id=?').run(clock(), nickname, id);
      } else {
        if (db.prepare('SELECT 1 FROM players WHERE session_hash=?').get(digest)) return false;
        const now = clock();
        db.prepare('INSERT INTO players(id,nickname,session_hash,created,last_seen) VALUES(?,?,?,?,?)')
          .run(id, nickname, digest, now, now);
      }
      return true;
    });
    if (!result) { res.status(403).json({ message: '玩家访问受限' }); return; }
    res.json({ status: 'synced', syncedAt: clock() });
  });

  router.post('/scores', (req, res) => {
    const player = authenticatedPlayer(db, req);
    if (!player || player.banned) { res.status(403).json({ message: '玩家访问受限' }); return; }
    if (!readFlag(db, 'scores')) { res.status(503).json({ message: '暂停接收成绩' }); return; }
    const run = req.body?.run;
    const mode = run?.mode;
    const day = mode === 'daily' ? run?.dailyDate : '';
    const metadata = run?.gameplay;
    const depth = numberIn(mode === 'stage' ? run?.stageNumber ?? 1 : run?.depth, 0, 1_000_000);
    const score = numberIn(run?.score, 0, Number.MAX_SAFE_INTEGER);
    const combo = numberIn(run?.maxCombo, 0, 1_000_000);
    const genius = metadata?.intensity === 'genius';
    const difficulty = numberIn(run?.difficulty, genius ? GENIUS_MIN : 0, genius ? GENIUS_MAX : 100);
    if (!validIdentifier(run?.id) || !mode || (!rankedModes.includes(mode) && !isSpecialMode(mode)) || run.assisted ||
      depth === null || score === null || combo === null || difficulty === null ||
      metadata?.ruleset !== GAMEPLAY_RULESET || !['standard', 'genius'].includes(metadata.intensity) ||
      typeof metadata.durationSeconds !== 'number' || !Number.isFinite(metadata.durationSeconds) ||
      metadata.durationSeconds < 0 || metadata.durationSeconds > 86_400 ||
      (mode === 'daily' && day !== getTodayInfo().iso)) {
      res.status(422).json({ message: '对局记录无效' });
      return;
    }
    transact(db, () => {
      db.prepare(`INSERT INTO scores(id,player_id,run_id,mode,depth,score,combo,difficulty,intensity,ruleset,day,created)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(player_id,run_id) DO NOTHING`)
        .run(randomUUID(), player.id, run.id, mode, depth, score, combo, difficulty, metadata.intensity, metadata.ruleset, day, clock());
      db.prepare('UPDATE players SET last_seen=? WHERE id=?').run(clock(), player.id);
    });
    res.json({ accepted: true });
  });

  router.get('/leaderboard', (req, res) => {
    const mode = req.query.mode;
    const difficulty = typeof req.query.difficulty === 'string' && /^\d{1,3}$/.test(req.query.difficulty)
      ? numberIn(Number(req.query.difficulty), 0, GENIUS_MAX) : null;
    if (typeof mode !== 'string' || !rankedModes.includes(mode) || ('difficulty' in req.query && difficulty === null)) {
      res.status(422).json({ message: '榜单参数无效' }); return;
    }
    const player = authenticatedPlayer(db, req);
    const args: SQLInputValue[] = [mode, GAMEPLAY_RULESET, mode === 'daily' ? getTodayInfo().iso : ''];
    if (difficulty !== null) args.push(difficulty);
    const rows = db.prepare(`
      WITH eligible AS (
        SELECT s.*,COALESCE(p.nickname_override,p.nickname) AS nickname,
          ROW_NUMBER() OVER (PARTITION BY s.player_id ORDER BY score DESC,depth DESC,combo DESC,s.created,s.id) AS pick
        FROM scores s JOIN players p ON s.player_id=p.id
        WHERE s.mode=? AND s.ruleset=? AND s.day=? AND s.hidden=0 AND p.banned=0 AND score>0
        ${difficulty === null ? '' : 'AND s.difficulty=?'}
      ), ranked AS (
        SELECT *,ROW_NUMBER() OVER (ORDER BY score DESC,depth DESC,combo DESC,created,id) AS rank
        FROM eligible WHERE pick=1
      )
      SELECT player_id,nickname,depth,score,combo,difficulty,rank FROM ranked WHERE rank<=100 OR player_id=? ORDER BY rank
    `).all(...args, player?.id ?? '');
    res.json(rows.map(row => ({
      rank: row.rank, playerId: row.player_id, nickname: row.nickname, depth: row.depth, score: row.score,
      difficulty: row.difficulty, maxCombo: row.combo, isSelf: player?.id === row.player_id,
      title: mode === 'stage' ? `第 ${row.depth} 关` : getRankTitle(Number(row.depth)),
    })));
  });

  router.get('/leaderboard/daily-clear-rate', (req, res) => {
    if (!isDay(req.query.date) || req.query.target !== String(DAILY_CLEAR_DEPTH)) {
      res.status(422).json({ message: '通关率参数无效' }); return;
    }
    const result = db.prepare(`
      SELECT COUNT(DISTINCT player_id) AS players, COUNT(DISTINCT CASE WHEN depth>=? THEN player_id END) AS cleared
      FROM scores JOIN players ON player_id=players.id WHERE mode='daily' AND day=? AND ruleset=? AND hidden=0 AND banned=0
    `).get(DAILY_CLEAR_DEPTH, req.query.date, GAMEPLAY_RULESET);
    const total = Number(result?.players);
    res.json({ rate: total ? Number(result?.cleared) / total : null });
  });

  router.get('/announcements', (_req, res) => {
    res.json(db.prepare('SELECT id,title,message,updated FROM announcements WHERE enabled=1 ORDER BY updated DESC,id DESC LIMIT 5').all());
  });

  router.get('/equipment/wallet', (req, res) => {
    const player = authenticatedPlayer(db, req);
    if (!player || player.banned) { res.status(403).json({ message: '玩家访问受限' }); return; }
    const rewards = db.prepare('SELECT c.id,c.kind FROM inventory i JOIN catalog c ON c.id=i.card_id WHERE i.player_id=? ORDER BY i.id')
      .all(player.id);
    const inventory = localCollection(req.query.collection);
    for (const card of rewards) inventory.add(String(card.id));
    const available = db.prepare('SELECT id,label,kind FROM catalog WHERE enabled=1 ORDER BY id').all()
      .filter(card => !inventory.has(String(card.id)));
    res.json({ balance: player.crystals, rewards, available, unitCost: PACK_COST, enabled: readFlag(db, 'packs') });
  });

  router.post('/equipment/packs/open', (req, res) => {
    const player = authenticatedPlayer(db, req);
    if (!player || player.banned) { res.status(403).json({ message: '玩家访问受限' }); return; }
    const { requestId, count, ruleset, collection } = req.body ?? {};
    if (!validIdentifier(requestId) || requestId !== req.get('Idempotency-Key') ||
      (count !== 1 && count !== 5) || ruleset !== GAMEPLAY_RULESET) {
      res.status(422).json({ message: '开包请求无效' }); return;
    }
    const result = transact(db, () => {
      const previous = db.prepare('SELECT count,cost,balance,rewards FROM packs WHERE player_id=? AND request_id=?').get(player.id, requestId);
      if (previous) {
        if (previous.count !== count) return '请求编号已使用';
        return { requestId, cost: Number(previous.cost), balance: Number(previous.balance), rewards: JSON.parse(String(previous.rewards)) };
      }
      if (!readFlag(db, 'packs')) return '卡池暂停开放';
      const current = db.prepare('SELECT crystals FROM players WHERE id=?').get(player.id);
      const balance = Number(current?.crystals);
      const excluded = db.prepare(`
        SELECT id FROM catalog WHERE enabled=0 UNION SELECT card_id FROM inventory WHERE player_id=?
      `).all(player.id);
      const unavailable = localCollection(collection);
      for (const row of excluded) unavailable.add(String(row.id));
      const draw = drawUnowned(unavailable, count, balance, () => randomInt(1_000_000) / 1_000_000);
      if (!draw) return balance < count * PACK_COST ? '碎晶不足' : '可抽卡片不足';
      const now = clock();
      const add = db.prepare('INSERT INTO inventory(player_id,card_id,created) VALUES(?,?,?)');
      const rewards = draw.picked.map(({ id, kind }) => ({ id, kind }));
      for (const card of rewards) add.run(player.id, card.id, now);
      const remaining = balance - draw.cost;
      db.prepare('UPDATE players SET crystals=?,last_seen=? WHERE id=?').run(remaining, now, player.id);
      db.prepare('INSERT INTO packs(player_id,request_id,count,cost,balance,rewards,created) VALUES(?,?,?,?,?,?,?)')
        .run(player.id, requestId, count, draw.cost, remaining, JSON.stringify(rewards), now);
      return { requestId, cost: draw.cost, balance: remaining, rewards } satisfies EquipmentOpenReceipt;
    });
    if (typeof result === 'string') { res.status(409).json({ message: result }); return; }
    res.json(result);
  });
  return router;
}
