interface ComboFeedbackLayerProps {
  combo: number;
  isOverdrive: boolean;
  active: boolean;
  softMode?: boolean;
}

/**
 * 高连击（combo > 10）全屏边缘节奏反馈层：
 * - 完全 pointer-events-none，零输入干扰
 * - 柔和模式下禁用高刺激震动缩放框，仅保留极轻盈舒缓的边缘柔光提示
 */
export function ComboFeedbackLayer({
  combo,
  isOverdrive,
  active,
  softMode = false,
}: ComboFeedbackLayerProps) {
  if (!active || combo <= 10) return null;

  // 连击从 11 到 30 平滑提升光晕强度与律动感
  const intensity = Math.min(1, (combo - 10) / 18);
  const edgeAlpha = softMode
    ? 0.06 + intensity * 0.06
    : isOverdrive
    ? 0.16 + intensity * 0.18
    : 0.09 + intensity * 0.13;
  const edgeSpread = softMode
    ? Math.round(20 + intensity * 16)
    : Math.round(28 + intensity * 30);
  const barHeightPct = Math.round(24 + intensity * 36);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
    >
      {/* 持续呼吸的屏幕四周边缘柔光晕 */}
      <div
        className={softMode ? 'absolute inset-0 transition-opacity duration-300' : 'animate-combo-edge-breath absolute inset-0'}
        style={{
          boxShadow: `inset 0 0 ${edgeSpread}px color-mix(in srgb, var(--fg) ${Math.round(
            edgeAlpha * 100
          )}%, transparent)`,
        }}
      />

      {/* 标准模式：每次连击跳动触发边缘微震动 + 轻微缩放脉冲框 */}
      {!softMode && (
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
      )}
    </div>
  );
}
