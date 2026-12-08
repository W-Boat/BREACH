import { useState } from 'react';
import { Box, ChevronRight, PackageOpen, SwatchBook } from 'lucide-react';
import { OWNABLE_CARDS, PACK_COST, type RewardCard } from '../game/services/EquipmentPacks';
import type { ProgressionStore } from '../game/services/ProgressionStore';
import type { PlayerProfile } from '../game/types';
import './equipment-packs.css';

export function EquipmentPackDrawer({ profile, store }: { profile: PlayerProfile; store: ProgressionStore }) {
  const [opening, setOpening] = useState(false);
  const [cards, setCards] = useState<RewardCard[]>([]);
  const [revealed, setRevealed] = useState(0);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const available = OWNABLE_CARDS.filter(card => !(card.kind === 'theme' ? profile.purchasedThemeIds : profile.unlockedSkins).includes(card.id));
  const apply = async (count: 1 | 5) => {
    if (pending || opening) return;
    setPending(true);
    setMessage('');
    try {
      const result = await store.openEquipmentPack(count);
      if (!result) { setMessage('当前余额或卡池余量不足'); return; }
      setCards(result);
      setRevealed(0);
      setOpening(!profile.performanceMode && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
      setMessage('卡包未开启，请重试');
    } finally { setPending(false); }
  };

  return <section className="space-y-3" aria-label="碎晶卡池">
    <header className="flex flex-wrap items-center justify-between gap-2"><strong>碎晶卡池</strong>
      <span className="font-mono-num text-sm font-bold">{profile.crystals} 碎晶</span></header>
    <div className="equipment-pack-scene" data-opening={opening} onAnimationEnd={event => {
      if (event.animationName === 'equipment-eject') setOpening(false);
    }}>
      <div className="equipment-wrapper"><i /><Box size={39} aria-hidden="true" /><span>破层</span></div>
      <div className="equipment-eject" aria-hidden="true"><SwatchBook size={40} /></div>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <button type="button" disabled={pending || opening || available.length === 0 || profile.crystals < PACK_COST}
        className="arcade-key min-h-11 px-2 font-black disabled:opacity-45" onClick={() => void apply(1)}>开启一张 · {PACK_COST}</button>
      <button type="button" disabled={pending || opening || available.length < 5 || profile.crystals < PACK_COST * 5}
        className="arcade-key min-h-11 px-2 font-black disabled:opacity-45" onClick={() => void apply(5)}>开启五张 · {PACK_COST * 5}</button>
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
    <p className="text-sm">剩余 {available.length} 件 · 每件未拥有奖励等概率</p>
  </section>;
}
