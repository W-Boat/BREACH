import { Crosshair, Hand, Play, TriangleAlert } from 'lucide-react';
import { SPECIAL_MODES } from '../game/config';
import type { SpecialMode } from '../game/types';
import { ModeIcon } from './SpecialModesPanel';
import { TowerSwatch } from './TowerSwatch';

const TIPS: Record<SpecialMode, [string, string, string]> = {
  bank: [
    '轻点破层，基础分直接入账。长按连续破层，分数暂存在押注栏。',
    '连破倍率翻倍。安全松手，把这一波分数存起来。',
    '撞斜纹会清空押注。90 秒结束后，按已入账的分数结算。',
  ],
  resonance: [
    '等目标颜色转到球下，再轻点下砸。',
    '连续砸中同色会翻倍。凑满五连，直接炸穿下方六层。',
    '碰到另一种颜色会从头叠链。撞斜纹会扣命，耗尽才结束。',
  ],
  rhythm: [
    '听鼓点，也可以看顶部拍点提示。跟着拍子轻点。',
    '命中准拍，三点护甲也能一击打碎。',
    '偏离鼓点时只能磨掉一点护甲。耽搁太久，塔会往上压。',
  ],
  freeze: [
    '松开时塔层以 5% 的速度转动，先看清斜纹和护甲。',
    '按下就恢复高速。规划好路线后，可以一口气连破。',
    '下一层的开口没对齐时，先松手观察。',
  ],
  needle: [
    '等绿色窄口转到球正下方，轻点一次。',
    '击中绿口正中央会触发贯通，额外穿过下面两层。',
    '每次只能点一下。碰到红斜纹就结束。',
  ],
  distortion: [
    '每破十层，先看顶部的新法则再出手。',
    '红绿反转时砸红纹；按停松破时，松手才触发砸击。',
    '护甲数字可能消失，塔层也可能突然反转。',
  ],
  sonar: [
    '轻点发出声呐，照亮接下来五层。',
    '趁 0.8 秒看清开口，记好路线再按住连破。',
    '光圈消失后斜纹仍在。忘了路线就再轻点探一次。',
  ],
  core: [
    '每下潜 15 层会遇到核心。对准旋转的弱点持续打击。',
    '打掉 30 点护甲，击破三层厚的核心并领取奖励。',
    '核心闪烁就是反击预警，马上松手躲开反震。',
  ],
  community: [
    '像无尽一样砸穿安全区，避开红斜纹。',
    '每破一层都会计入本地赛季。每十万层解锁一款配色。',
    '整万层的最后一击会刻进母塔碑文。',
  ],
  heat: [
    '按住和破层都会升温。留意顶部温度条，松手就会散热。',
    '温度达到 70% 后，破层得分 ×2.5。',
    '温度满格会弹起并断连，强制散热 1.2 秒。斜纹仍要避开。',
  ],
  collapse: [
    '首次按下，头顶的塌方线开始追赶。它追到当前塔层就会结束。',
    '按住每连破 4 层，震退塌方线一层，再加 20 分。',
    '撞斜纹会回弹停砸 0.8 秒，塌方线还会立刻逼近 2 层。',
  ],
};
const STEPS = [
  { label: '操作', Icon: Hand },
  { label: '目标', Icon: Crosshair },
  { label: '注意', Icon: TriangleAlert },
];

export function SpecialModeIntro({ mode, onStart }: { mode: SpecialMode; onStart: () => void }) {
  const title = SPECIAL_MODES.find(({ id }) => id === mode)?.name;
  return (
    <section className="space-y-3" aria-label={`${title}入门`}>
      <div className="arcade-preview flex min-h-28 items-center justify-between gap-3 overflow-hidden rounded-xl border border-[var(--hairline)] px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <p className="text-xs font-bold text-[var(--muted)]">首次挑战</p>
          <h3 className="mt-0.5 text-[clamp(23px,6vw,34px)] leading-none font-black">{title}</h3>
        </div>
        <TowerSwatch className="max-w-28 sm:max-w-36"
          ball={<ModeIcon mode={mode} size={54} className="mb-1 size-12 sm:size-14" />} />
      </div>
      <ol className="divide-y divide-[var(--hairline)] rounded-xl border border-[var(--hairline)] bg-[var(--surface)] px-3">
        {STEPS.map(({ label, Icon }, index) => (
          <li key={label} className="flex items-start gap-2.5 py-2.5 sm:py-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--surface-subtle)]">
              <Icon size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-black">{label}</p>
              <p className="mt-0.5 text-xs leading-relaxed sm:text-sm">{TIPS[mode][index]}</p>
            </div>
          </li>
        ))}
      </ol>
      <button type="button" onClick={onStart}
        className="arcade-key flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 border-[var(--inv-bg)] bg-[var(--inv-bg)] text-sm font-black text-[var(--inv-fg)]">
        <Play size={15} fill="currentColor" aria-hidden="true" /> 开始挑战
      </button>
    </section>
  );
}
