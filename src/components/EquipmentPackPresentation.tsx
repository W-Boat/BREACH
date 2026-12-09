import { ArrowLeft, ArrowRight, Gem, Layers3 } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { ALL_SKINS, resolveThemePalette } from '../game/config';
import { PACK_THEMES, type RewardCard } from '../game/services/EquipmentPacks';
import type { CustomThemeConfig } from '../game/types';
import { ARCADE_CONTROL, ARCADE_PRIMARY } from './ArcadeControls';
import { SkinPreview } from './SkinsDrawer';
import { TowerSwatch } from './TowerSwatch';

export type PackTreatment = 'standard' | 'prism' | 'stellar';

const skinCatalog = new Map<string, (typeof ALL_SKINS)[number]>(ALL_SKINS.map(skin => [skin.id, skin]));
const themeCatalog = new Map(PACK_THEMES.map(theme => [theme.id, theme]));
const treatmentNames = { standard: '素面', prism: '棱光', stellar: '星轨' };
const kindNames = { orb: '球体', fx: '特效', tower: '纹理' };
const rays = Array.from({ length: 12 }, (_, index) => ({
  '--ray-angle': `${index * 30 + 8}deg`,
  '--ray-length': `${28 + (index % 4) * 9}px`,
  '--ray-delay': `${(index % 3) * 22}ms`,
}) as CSSProperties);

function treatmentFor(card: RewardCard): PackTreatment {
  if (card.kind === 'theme') return card.id.startsWith('shared_tower_') ? 'stellar' : 'prism';
  const skin = skinCatalog.get(card.id);
  if (skin?.achievementId || (skin?.price ?? 0) >= 190) return 'stellar';
  return (skin?.price ?? 0) >= 120 ? 'prism' : 'standard';
}

export function PackArt() {
  return <span className="pack-art" aria-hidden="true">
    <i className="pack-art-sleeve" />
    <i className="pack-art-sleeve" />
    <span className="pack-art-seal"><Gem size={32} strokeWidth={1.6} /><b>破层</b></span>
  </span>;
}

function CardBack() {
  return <span className="pack-card-back" aria-hidden="true">
    <span className="pack-back-emblem"><Gem size={30} strokeWidth={1.5} /></span>
    <span className="breach-serif">破层</span>
  </span>;
}

function RewardFace({ card, theme }: { card: RewardCard; theme: CustomThemeConfig }) {
  const treatment = treatmentFor(card);
  const skin = card.kind === 'skin' ? skinCatalog.get(card.id) : undefined;
  const rewardTheme = card.kind === 'theme' ? themeCatalog.get(card.id) : undefined;
  const palette = rewardTheme && resolveThemePalette(rewardTheme);
  return <article className="pack-card-face" data-treatment={treatment}>
    <header><span>{skin ? kindNames[skin.category] : '主题'}</span><span>{treatmentNames[treatment]}</span></header>
    <div className="pack-reward-art" style={palette ? { backgroundColor: palette.bg, color: palette.fg } : undefined}>
      {palette
        ? <TowerSwatch palette={palette} className="max-w-[74%]" />
        : skin
          ? <SkinPreview category={skin.category} skinId={skin.id} theme={theme} className="block h-auto w-full" />
          : <Layers3 size={40} aria-hidden="true" />}
    </div>
    <h3>{card.label}</h3>
  </article>;
}

function RevealEffects({ treatment }: { treatment: PackTreatment }) {
  return <div className="pack-reveal-effects" data-treatment={treatment} aria-hidden="true">
    <i className="pack-reveal-beam" />
    {treatment !== 'standard' && <><i className="pack-reveal-ring" /><i className="pack-reveal-ring" /></>}
    {treatment === 'stellar' && <>
      <i className="pack-reveal-orbit" /><i className="pack-reveal-orbit" />
      {rays.map((style, index) => <i className="pack-reveal-ray" key={index} style={style} />)}
    </>}
  </div>;
}

export function EquipmentPackPresentation({ cards, theme, animate, onReveal, onDone }: {
  cards: RewardCard[];
  theme: CustomThemeConfig;
  animate: boolean;
  onReveal: (treatment: PackTreatment) => void;
  onDone: () => void;
}) {
  const [opening, setOpening] = useState(animate);
  const [active, setActive] = useState(0);
  const [revealed, setRevealed] = useState(0);
  const [impact, setImpact] = useState<number>();
  const deck = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; start: number } | undefined>(undefined);
  const lastViewable = Math.min(cards.length - 1, revealed);
  const allRevealed = revealed === cards.length;

  useEffect(() => {
    if (!opening) {
      deck.current?.focus({ preventScroll: true });
      return;
    }
    const fallback = window.setTimeout(() => setOpening(false), 720);
    return () => window.clearTimeout(fallback);
  }, [opening]);

  function move(index: number) {
    setImpact(undefined);
    setActive(Math.min(lastViewable, Math.max(0, index)));
  }

  function flip() {
    if (opening || active !== revealed || allRevealed) return;
    onReveal(treatmentFor(cards[active]));
    if (animate) setImpact(active);
    setRevealed(revealed + 1);
    deck.current?.focus({ preventScroll: true });
  }

  function stopDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    const delta = event.clientX - drag.current.start;
    const stage = event.currentTarget;
    drag.current = undefined;
    delete stage.dataset.dragging;
    stage.style.removeProperty('--drag-x');
    if (event.type === 'pointerup' && Math.abs(delta) >= 30) move(active - Math.sign(delta));
  }

  function showAll() {
    setOpening(false);
    setImpact(undefined);
    setRevealed(cards.length);
  }

  return <div className="grid gap-3">
    {opening ? (
      <div className="pack-arena pack-opening" aria-label="正在开包"
        onAnimationEnd={event => { if (event.animationName === 'pack-eject') setOpening(false); }}>
        <div className="pack-opening-sleeve"><PackArt /></div>
        <span className="pack-opening-cut" aria-hidden="true" />
        <div className="pack-opening-card"><CardBack /></div>
      </div>
    ) : (
      <div ref={deck} className="pack-arena pack-deck" data-animate={animate} tabIndex={0} role="region" aria-label="抽卡牌堆"
        onKeyDown={event => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            move(active + (event.key === 'ArrowRight' ? 1 : -1));
          } else if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            if (active === revealed) flip();
            else move(active + 1);
          }
        }}
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0 || cards.length < 2 || (event.target as Element).closest('button')) return;
          drag.current = { id: event.pointerId, start: event.clientX };
          event.currentTarget.dataset.dragging = 'true';
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {
          if (drag.current?.id !== event.pointerId) return;
          const delta = event.clientX - drag.current.start;
          const movement = Math.max(-65, Math.min(65, delta));
          event.currentTarget.style.setProperty('--drag-x', `${movement}px`);
        }}
        onPointerUp={stopDrag} onPointerCancel={stopDrag} onLostPointerCapture={stopDrag}>
        {impact !== undefined && <RevealEffects key={impact} treatment={treatmentFor(cards[impact])} />}
        {cards.map((card, index) => {
          const offset = index - active;
          const shown = index === active;
          const faceUp = index < revealed;
          const style = {
            '--offset': offset, '--distance': Math.abs(offset), '--side': Math.sign(offset),
            zIndex: 12 - Math.abs(offset),
          } as CSSProperties;
          return <div key={card.id} className="pack-deck-frame" style={style}
            aria-hidden={!shown || undefined} data-impact={shown && impact === index}>
            {faceUp ? <>
              {shown && impact === index && <div className="pack-turn-back" data-treatment={treatmentFor(card)}><CardBack /></div>}
              <RewardFace card={card} theme={theme} />
            </> : shown ? (
              <button className="pack-flip" type="button" aria-label={`翻开 ${index + 1}/${cards.length}`} onClick={flip}>
                <CardBack /><span>翻开</span>
              </button>
            ) : <CardBack />}
          </div>;
        })}
      </div>
    )}

    {opening ? <button type="button" className={ARCADE_CONTROL} onClick={() => setOpening(false)}>跳过开包动画</button> : <>
      <div className="pack-deck-controls">
        <button type="button" aria-label="上一张" className={ARCADE_CONTROL} onClick={() => move(active - 1)} disabled={active === 0}>
          <ArrowLeft size={17} aria-hidden="true" />
        </button>
        <output aria-live="polite" className="font-mono-num text-center text-sm font-black" aria-label="卡牌位置">{active + 1} / {cards.length}</output>
        <button type="button" aria-label="下一张" className={ARCADE_CONTROL} onClick={() => move(active + 1)} disabled={active === lastViewable}>
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
      <div className="pack-deck-progress" aria-label={`已翻开 ${revealed} 张，共 ${cards.length} 张`}>
        {cards.map((card, index) => <span key={card.id} data-flipped={index < revealed} />)}
      </div>
      {allRevealed ? <button type="button" className={ARCADE_PRIMARY} onClick={onDone}>返回开包台</button>
        : cards.length > 1 && <button type="button" className={ARCADE_CONTROL} onClick={showAll}>全部翻开</button>}
    </>}
  </div>;
}
