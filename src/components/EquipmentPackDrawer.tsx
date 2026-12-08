import { useEffect, useState } from 'react';
import { Box, ChevronRight, PackageOpen, SwatchBook } from 'lucide-react';
import { OWNABLE_CARDS, PACK_COST, type RewardCard } from '../game/services/EquipmentPacks';
import { GAMEPLAY_RULESET, type EquipmentOpenRequest, type EquipmentWallet } from '../game/services/GameplayContract';
import type { ProgressionStore } from '../game/services/ProgressionStore';
import type { BackendAdapter, PlayerProfile } from '../game/types';
import './equipment-packs.css';

export function EquipmentPackDrawer({ profile, store, backend }: {
  profile: PlayerProfile; store: ProgressionStore; backend: BackendAdapter;
}) {
  const [opening, setOpening] = useState(false);
  const [cards, setCards] = useState<RewardCard[]>([]);
  const [revealed, setRevealed] = useState(0);
  const [pending, setPending] = useState(false);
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
    if (pending || opening) return;
    setPending(true);
    setMessage('');
    try {
      const result = await (online ? openOnline(count) : store.openEquipmentPack(count));
      if (!result) { setMessage('当前余额或卡池余量不足'); return; }
      setCards(result);
      setRevealed(0);
      setOpening(!profile.performanceMode && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (error) {
      setMessage(online && error instanceof Error ? error.message : '卡包未开启，请重试');
    } finally { setPending(false); }
  };
  const canOpen = (count: 1 | 5) => !pending && !opening && (online && waitingFor !== undefined
    ? waitingFor === count : (!online || wallet?.enabled) && available.length >= count && balance >= unitCost * count);

  return <section className="space-y-3" aria-label="碎晶卡池">
    <header className="flex flex-wrap items-center justify-between gap-2"><strong>{online ? '联机卡池' : '碎晶卡池'}</strong>
      <span className="font-mono-num text-sm font-bold">{balance} {online ? '联机碎晶' : '碎晶'}</span></header>
    {canConnect && <div className="grid grid-cols-2 gap-2" role="group" aria-label="卡池来源">
      {[false, true].map(mode => <button key={String(mode)} type="button" aria-pressed={online === mode}
        disabled={pending || opening} className="arcade-key min-h-9 aria-pressed:font-black" onClick={() => {
          if (online === mode) return;
          setOnline(mode);
          setMessage('');
          setCards([]);
        }}>{mode ? '联机' : '本地'}</button>)}
    </div>}
    <div className="equipment-pack-scene" data-opening={opening} onAnimationEnd={event => {
      if (event.animationName === 'equipment-eject') setOpening(false);
    }}>
      <div className="equipment-wrapper"><i /><Box size={39} aria-hidden="true" /><span>破层</span></div>
      <div className="equipment-eject" aria-hidden="true"><SwatchBook size={40} /></div>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <button type="button" disabled={!canOpen(1)}
        className="arcade-key min-h-11 px-2 font-black disabled:opacity-45" onClick={() => void apply(1)}>开启一张 · {unitCost}</button>
      <button type="button" disabled={!canOpen(5)}
        className="arcade-key min-h-11 px-2 font-black disabled:opacity-45" onClick={() => void apply(5)}>开启五张 · {unitCost * 5}</button>
    </div>
    {opening && <button type="button" className="arcade-key min-h-11 px-3" onClick={() => { setOpening(false); setRevealed(cards.length); }}>跳过动画</button>}
    {!opening && cards.length > 0 && <div className="space-y-2" aria-live="polite">
      {cards.slice(0, revealed).map(card => <div key={card.id} className="equipment-unsealed flex items-center gap-2 border-b border-[var(--hairline)] py-2 font-bold">
        <PackageOpen size={17} /> {card.label} <span className="ml-auto text-xs">{card.kind === 'theme' ? '主题' : '外观'}</span>
      </div>)}
      {revealed < cards.length && <button type="button" className="arcade-key flex min-h-11 w-full items-center justify-between px-3 font-bold"
        onClick={() => setRevealed(revealed + 1)}>翻开 {revealed + 1}/{cards.length}<ChevronRight size={16} /></button>}
    </div>}
    {message && <p role="status">{message}</p>}
    {online && wallet && !wallet.enabled && <p role="status">联机卡池暂停开放</p>}
    <p className="text-sm">剩余 {available.length} 件 · 每件未拥有奖励等概率</p>
  </section>;
}
