interface ComboFeedbackLayerProps {
  combo: number;
  isOverdrive: boolean;
  active: boolean;
}

/**
 * 高连击（combo > 10）全屏边缘节奏反馈层：
 * - 完全 pointer-events-none，零输入干扰
 * - 每次连击递进触发边缘微震动 + 轻微缩放脉冲，配合四周渐变边缘光晕与两侧极简节拍刻度强化节奏感
 */
export function ComboFeedbackLayer({
  combo,
  isOverdrive,
  active,
}: ComboFeedbackLayerProps) {
  if (!active || combo <= 10) return null;

  // 连击从 11 到 30 平滑提升光晕强度与律动感
  const intensity = Math.min(1, (combo - 10) / 18);
  const edgeAlpha = isOverdrive
    ? 0.16 + intensity * 0.18
    : 0.09 + intensity * 0.13;
  const edgeSpread = Math.round(28 + intensity * 30);
  const barHeightPct = Math.round(24 + intensity * 36);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
    >
      {/* 持续呼吸的屏幕四周边缘柔光晕 */}
      <div
        className="animate-combo-edge-breath absolute inset-0"
        style={{
          boxShadow: `inset 0 0 ${edgeSpread}px color-mix(in srgb, var(--fg) ${Math.round(
            edgeAlpha * 100
          )}%, transparent)`,
        }}
      />

      {/* 每次连击跳动触发的边缘微震动 + 轻微缩放脉冲框 */}
      <div
        key={`edge-kick-${combo}`}
        className="animate-combo-edge-kick absolute inset-1.5 rounded-[22px] sm:inset-2.5 sm:rounded-[28px]"
        style={{
          border: `1.5px solid color-mix(in srgb, var(--fg) ${Math.round(
            (0.24 + intensity * 0.28) * 100
          )}%, transparent)`,
          boxShadow: `inset 0 0 ${Math.round(
            16 + intensity * 24
          )}px color-mix(in srgb, var(--fg) ${Math.round(
            (0.14 + intensity * 0.16) * 100
          )}%, transparent)`,
        }}
      >
        {/* 左右两侧极简建筑节拍脉冲竖条 */}
        <div
          className="absolute top-1/2 left-1.5 w-[3px] -translate-y-1/2 rounded-full transition-[height] duration-150 sm:left-2.5"
          style={{
            height: `${barHeightPct}%`,
            background: `linear-gradient(180deg, transparent 0%, var(--fg) 50%, transparent 100%)`,
            opacity: 0.35 + intensity * 0.4,
          }}
        />
        <div
          className="absolute top-1/2 right-1.5 w-[3px] -translate-y-1/2 rounded-full transition-[height] duration-150 sm:right-2.5"
          style={{
            height: `${barHeightPct}%`,
            background: `linear-gradient(180deg, transparent 0%, var(--fg) 50%, transparent 100%)`,
            opacity: 0.35 + intensity * 0.4,
          }}
        />
      </div>
    </div>
  );
}
