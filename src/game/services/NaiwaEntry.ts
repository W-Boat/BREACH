export const NAIWA_TITLE = '奶蛙爱破层';

export function isNaiwaEntry(url: URL): boolean {
  return url.searchParams.get('mode') === 'naiwa';
}

export function setNaiwaEntry(url: URL): void {
  url.searchParams.set('mode', 'naiwa');
}

export function buildNaiwaUrl(pageUrl: string): string {
  const url = new URL(pageUrl);
  url.search = '';
  url.hash = '';
  setNaiwaEntry(url);
  return url.href;
}
