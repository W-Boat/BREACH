export const DEFAULT_KEYS = ['ArrowUp', 'ArrowDown', 'Enter', 'Space'] as const;

export function isGameplayKey(code: string): boolean {
  return /^(Arrow(?:Up|Down|Left|Right)|Space|Enter|NumpadEnter|Key[A-Z]|(?:Digit|Numpad)[0-9])$/.test(code);
}

export function keyLabel(code: string): string {
  const labels: Record<string, string> = {
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: '回车', Space: '空格', NumpadEnter: '数字键盘回车',
  };
  return labels[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, '数字键盘 ');
}
