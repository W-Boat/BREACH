/** 为 5 档难度提供深浅背景皆高对比度且配色和谐的专属进度条强调色 */
export function getTierAccentColor(
  tier: 1 | 2 | 3 | 4 | 5 | 6 | 7,
  isDark: boolean,
  softMode: boolean
): string {
  if (tier === 6) return isDark ? '#C9ABF4' : '#7744A0';
  if (tier === 7) return isDark ? '#F59BD2' : '#A32E72';
  if (softMode) {
    const softDark: Record<1 | 2 | 3 | 4 | 5, string> = {
      1: '#5AB394',
      2: '#689EC4',
      3: '#D1A054',
      4: '#D48162',
      5: '#C9686B',
    };
    const softLight: Record<1 | 2 | 3 | 4 | 5, string> = {
      1: '#3B8F73',
      2: '#42769B',
      3: '#B47E2E',
      4: '#BF6747',
      5: '#B54E52',
    };
    return isDark ? softDark[tier] : softLight[tier];
  }
  if (isDark) {
    const darkColors: Record<1 | 2 | 3 | 4 | 5, string> = {
      1: '#34D399',
      2: '#60A5FA',
      3: '#F59E0B',
      4: '#FB7145',
      5: '#F43F5E',
    };
    return darkColors[tier];
  }
  const lightColors: Record<1 | 2 | 3 | 4 | 5, string> = {
    1: '#15803D',
    2: '#2563EB',
    3: '#D97706',
    4: '#EA580C',
    5: '#DC2626',
  };
  return lightColors[tier];
}
