import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../server/index';
import { getTodayInfo } from '../src/game/prng';
import { GAMEPLAY_RULESET } from '../src/game/services/GameplayContract';
import type { EquipmentOpenReceipt, EquipmentWallet } from '../src/game/services/GameplayContract';
import type { LeaderboardEntry } from '../src/game/types';

test('operator changes propagate to the game and the online wallet is transactional', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'breach-api-'));
  const password = randomBytes(20).toString('hex');
  const { app, db } = createApp({ dataDir: dir, adminPassword: password });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const address = server.address();
  if (!address || typeof address !== 'object') throw Error('API port missing');
  const base = `http://127.0.0.1:${address.port}/api`;
  type HeadersRecord = Record<string, string>;
  const send = (path: string, method = 'GET', body?: object, headers: HeadersRecord = {}) => fetch(base + path, {
    method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const expect = async (path: string, status: number, method?: string, body?: object, headers?: HeadersRecord) => {
    const response = await send(path, method, body, headers);
    assert.equal(response.status, status, path);
    return response;
  };
  const login = await expect('/admin/session', 200, 'POST', { username: 'admin', password });
  const cookie = login.headers.get('set-cookie')!;
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  const admin = { Cookie: cookie.split(';')[0] };
  const player = { Authorization: 'Bearer ' + randomBytes(32).toString('hex') };
  const rival = { Authorization: 'Bearer ' + randomBytes(32).toString('hex') };
  const first = { playerId: 'test_player', nickname: '破层者' };
  const second = { playerId: 'test_rival', nickname: '登塔者' };
  await expect('/admin/players', 401);
  await expect('/admin/session', 401, 'POST', { username: 'admin', password: 'incorrect' });
  await expect('/profile/sync', 200, 'POST', first, player);
  await expect('/profile/sync', 403, 'POST', first, rival);
  await expect('/profile/sync', 200, 'POST', second, rival);
  const players = await expect('/admin/players?' + new URLSearchParams({ filter: JSON.stringify({ q: '破层' }), range: '[0,9]' }), 200, 'GET', undefined, admin);
  assert.match(players.headers.get('content-range')!, /0-0\/1$/);
  const [profile] = await players.json();
  assert.equal(profile.id, first.playerId);
  assert.equal(profile.session_hash, undefined);

  const meta = { ruleset: GAMEPLAY_RULESET, intensity: 'standard', durationSeconds: 12, revived: false };
  const run = { id: 'test_run_1', mode: 'endless', score: 400, depth: 20, maxCombo: 7, difficulty: 25, gameplay: meta };
  await expect('/scores', 403, 'POST', { run });
  await expect('/scores', 422, 'POST', { run: { ...run, assisted: true } }, player);
  await expect('/scores', 200, 'POST', { run }, player);
  await expect('/scores', 200, 'POST', { run: { ...run, score: 900 } }, player);
  await expect('/scores', 200, 'POST', { run: { ...run, score: 500, difficulty: 50 } }, rival);
  const ranking = async (filter = ''): Promise<LeaderboardEntry[]> =>
    (await expect('/leaderboard?mode=endless' + filter, 200, 'GET', undefined, player)).json();
  assert.deepEqual((await ranking()).map(row => [row.playerId, row.score, row.isSelf]), [['test_rival', 500, false], ['test_player', 400, true]]);
  assert.equal((await ranking('&difficulty=25')).length, 1);
  const scores = await (await expect('/admin/scores', 200, 'GET', undefined, admin)).json() as Array<{ id: string; player_id: string }>;
  assert.equal(scores.length, 2);
  await expect('/admin/scores/' + scores.find(row => row.player_id === second.playerId)!.id, 200, 'PUT', { hidden: true }, admin);
  assert.equal((await ranking()).length, 1);
  await expect('/admin/players/' + first.playerId, 200, 'PUT', { nickname_override: '运营显示名' }, admin);
  await expect('/profile/sync', 200, 'POST', { ...first, nickname: '后来昵称' }, player);
  assert.equal((await ranking())[0].nickname, '运营显示名');

  const date = getTodayInfo().iso;
  const daily = { id: 'test_daily_1', mode: 'daily', dailyDate: date, depth: 45 };
  await expect('/scores', 200, 'POST', { run: { ...run, ...daily } }, player);
  await expect('/scores', 200, 'POST', { run: { ...run, ...daily, depth: 22 } }, rival);
  assert.equal((await (await expect(`/leaderboard/daily-clear-rate?date=${date}&target=45`, 200)).json()).rate, 0.5);
  await expect('/admin/settings/scores', 200, 'PUT', { enabled: false }, admin);
  await expect('/scores', 503, 'POST', { run }, player);

  const notice = await (await expect('/admin/announcements', 201, 'POST', { title: '塔已开放', message: '第一期通告', enabled: false }, admin)).json();
  assert.deepEqual(await (await expect('/announcements', 200)).json(), []);
  await expect('/admin/announcements/' + notice.id, 200, 'PUT', { ...notice, enabled: true }, admin);
  assert.equal((await (await expect('/announcements', 200)).json())[0].message, '第一期通告');
  await expect('/admin/announcements/' + notice.id, 200, 'DELETE', undefined, admin);
  assert.deepEqual(await (await expect('/announcements', 200)).json(), []);

  const getWallet = async (collection = ''): Promise<EquipmentWallet> =>
    (await expect('/equipment/wallet?' + new URLSearchParams({ collection }), 200, 'GET', undefined, player)).json();
  const starter = await getWallet();
  assert.equal(starter.balance, 60);
  const disabled = starter.available[0].id;
  const ownedOffline = starter.available[1].id;
  await expect('/admin/catalog/' + disabled, 200, 'PUT', { enabled: false }, admin);
  assert.ok(!(await getWallet(ownedOffline)).available.some(card => [disabled, ownedOffline].includes(card.id)));
  await expect('/admin/grants', 201, 'POST', { player_id: first.playerId, crystals: 100, reason: '线上奖励' }, admin);
  const pack = { ruleset: GAMEPLAY_RULESET, requestId: 'test_pack_1', count: 5, collection: ownedOffline };
  const withKey = { ...player, 'Idempotency-Key': pack.requestId };
  const [a, b] = await Promise.all(Array.from({ length: 2 }, () => expect('/equipment/packs/open', 200, 'POST', pack, withKey)));
  const receipt = await a.json() as EquipmentOpenReceipt;
  assert.deepEqual(await b.json(), receipt);
  assert.equal(receipt.balance, 35);
  assert.equal(receipt.cost, 125);
  assert.equal(new Set(receipt.rewards.map(card => card.id)).size, 5);
  assert.ok(receipt.rewards.every(card => card.id !== disabled && card.id !== ownedOffline));
  await expect('/equipment/packs/open', 409, 'POST', { ...pack, count: 1 }, withKey);
  await expect('/equipment/packs/open', 422, 'POST', pack, player);
  const wallet = await getWallet();
  assert.equal(wallet.rewards.length, 5);
  assert.equal(wallet.balance, 35);
  await expect('/admin/settings/packs', 200, 'PUT', { enabled: false }, admin);
  assert.equal((await getWallet()).enabled, false);
  await expect('/equipment/packs/open', 409, 'POST', { ...pack, requestId: 'test_pack_2' }, { ...player, 'Idempotency-Key': 'test_pack_2' });
  await expect('/admin/players/' + first.playerId, 200, 'PUT', { banned: true }, admin);
  assert.equal((await ranking()).length, 0);
  await expect('/equipment/wallet', 403, 'GET', undefined, player);
  assert.ok((await (await expect('/admin/audit', 200, 'GET', undefined, admin)).json()).length >= 7);
  await expect('/admin/session', 204, 'DELETE', undefined, admin);
  await expect('/admin/audit', 401, 'GET', undefined, admin);
});
