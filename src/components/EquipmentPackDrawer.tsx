import { useEffect, useRef, useState } from 'react';
import { Gem } from 'lucide-react';
import { OWNABLE_CARDS, PACK_COST, type RewardCard } from '../game/services/EquipmentPacks';
import { GAMEPLAY_RULESET, type EquipmentOpenRequest, type EquipmentWallet } from '../game/services/GameplayContract';
import type { ProgressionStore } from '../game/services/ProgressionStore';
import type { BackendAdapter, CustomThemeConfig, PlayerProfile } from '../game/types';
import { ARCADE_CONTROL, ARCADE_PRIMARY } from './ArcadeControls';
import { EquipmentPackPresentation, PackArt, type PackTreatment } from './EquipmentPackPresentation';
import './equipment-packs.css';

export function EquipmentPackDrawer({ profile, store, backend, theme, onReveal, animationsEnabled }: {
  profile: PlayerProfile; store: ProgressionStore; backend: BackendAdapter;
  theme: CustomThemeConfig;
  onReveal: (treatment: PackTreatment) => void;
  animationsEnabled: boolean;
}) {
  const [result, setResult] = useState<{ cards: RewardCard[]; animate: boolean }>();
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [message, setMessage] = useState('');
  const [online, setOnline] = useState(false);
  const [wallet, setWallet] = useState<EquipmentWallet>();
  const [waitingFor, setWaitingFor] = useState<1 | 5>();
  const canConnect = !!backend.fetchEquipmentWallet && !!backend.openEquipmentPack;
  const pendingId = `breach-online-pack:${profile.playerId}`;
  const localAvailable = OWNABLE_CARDS.filter(card => !(card.kind === 'theme' ? profile.purchasedThemeIds : profile.unlockedSkins).includes(card.id));
  const available = online ? wallet?.available ?? [] : localAvailable;
  const balance = online ? wallet?.balance ?? 0 : profile.crystals;
  const unitCost = online ? wallet?.unitCost ?? PACK_COST : PACK_COST;
  const readPending = (): EquipmentOpenRequest | undefined => {
    const item = localStorage.getItem(pendingId);
    if (!item) return;
    try {
      const request = JSON.parse(item) as EquipmentOpenRequest;
      if (request.ruleset === GAMEPLAY_RULESET && (request.count === 1 || request.count === 5) && typeof request.requestId === 'string') return request;
    } catch { return; }
  };
  useEffect(() => {
    if (!online || !backend.fetchEquipmentWallet) return;
    let current = true;
    setWaitingFor(readPending()?.count);
    void backend.fetchEquipmentWallet(store.getProfile()).then(async value => {
      if (!current) return;
      await store.withEquipmentCollection(() => store.addOnlineEquipment(value.rewards));
      if (current) setWallet(value);
    }).catch(() => { if (current) setMessage('联机卡池暂不可用'); });
    return () => { current = false; };
  }, [online, pendingId, backend, store]);

  const openOnline = async (count: 1 | 5) => {
    return store.withEquipmentCollection(async (freshProfile) => {
      const outstanding = readPending();
      if (outstanding && outstanding.count !== count) throw Error('请先确认上一次开包结果');
      const request = outstanding ?? { ruleset: GAMEPLAY_RULESET, requestId: crypto.randomUUID(), count };
      localStorage.setItem(pendingId, JSON.stringify(request));
      setWaitingFor(count);
      try {
        const receipt = await backend.openEquipmentPack!(request, freshProfile);
        store.addOnlineEquipment(receipt.rewards);
        localStorage.removeItem(pendingId);
        setWaitingFor(undefined);
        const ids = new Set(receipt.rewards.map(card => card.id));
        setWallet(previous => previous && {
          ...previous, balance: receipt.balance, available: previous.available.filter(card => !ids.has(card.id)),
        });
        void backend.fetchEquipmentWallet!(store.getProfile()).then(setWallet).catch(() => undefined);
        return OWNABLE_CARDS.filter(card => ids.has(card.id));
      } catch (error) {
        const status = (error as { status?: number }).status;
        if (status && status >= 400 && status < 500) {
          localStorage.removeItem(pendingId);
          setWaitingFor(undefined);
          throw error;
        }
        throw Error('开包结果待确认，点击同一按钮重试');
      }
    });
  };

  const apply = async (count: 1 | 5) => {
    if (!canOpen(count) || pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setMessage('');
    try {
      const cards = await (online ? openOnline(count) : store.openEquipmentPack(count));
      if (!cards?.length) { setMessage('当前余额或卡池余量不足'); return; }
      const animate = animationsEnabled && !profile.performanceMode && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setResult({ cards, animate });
    } catch (error) {
      setMessage(online && error instanceof Error ? error.message : '卡包未开启，请重试');
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };
  const canOpen = (count: 1 | 5) => !pending && !result && (online && waitingFor !== undefined
    ? waitingFor === count : (!online || wallet?.enabled) && available.length >= count && balance >= unitCost * count);

  return <section className="pack-drawer" aria-label="碎晶卡池">
    <header className="pack-drawer-header">
      <h2 className="breach-serif">碎晶卡池</h2>
      <span className="pack-wallet font-mono-num"><Gem size={15} aria-hidden="true" />{balance} {online ? '联机碎晶' : '碎晶'}</span>
    </header>
    {canConnect && <div className="grid grid-cols-2 gap-2" role="group" aria-label="卡池来源">
      {[false, true].map(mode => <button key={String(mode)} type="button" aria-pressed={online === mode}
        disabled={pending || !!result} className={ARCADE_CONTROL} onClick={() => {
          if (online === mode) return;
          setOnline(mode);
          setMessage('');
        }}>{mode ? '联机' : '本地'}</button>)}
    </div>}
    {result ? <EquipmentPackPresentation {...result} theme={theme} onReveal={onReveal}
      onDone={() => setResult(undefined)} /> : <>
      <div className="pack-arena pack-idle"><PackArt /></div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={!canOpen(1)}
          className={`${ARCADE_CONTROL} disabled:opacity-45`} onClick={() => void apply(1)}>开启一张 · {unitCost}</button>
        <button type="button" disabled={!canOpen(5)}
          className={`${ARCADE_PRIMARY} disabled:opacity-45`} onClick={() => void apply(5)}>开启五张 · {unitCost * 5}</button>
      </div>
      {pending && <p role="status">正在开启卡包…</p>}
      {message && <p role="status">{message}</p>}
      {online && wallet && !wallet.enabled && <p role="status">联机卡池暂停开放</p>}
      <p className="text-xs font-bold text-[var(--muted)]">剩余 {available.length} 件 · 未拥有奖励等概率</p>
    </>}
  </section>;
}
