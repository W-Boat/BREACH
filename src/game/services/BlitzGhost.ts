import { isNaiwaEntry, setNaiwaEntry } from './NaiwaEntry';

export const BLITZ_GHOST_PARAM = 'ghost';
export const BLITZ_TRACE_LENGTH = 61;

export function parseBlitzTrace(code: string): number[] | null {
  if (!/^[0-9a-z.]{1,366}$/.test(code)) return null;
  const parts = code.split('.');
  if (parts.length !== BLITZ_TRACE_LENGTH || parts.some((part) => !part)) return null;
  const depths = parts.map((part) => parseInt(part, 36));
  return depths.every((depth, index) => depth <= 100_000 && (!index || depth >= depths[index - 1])) ? depths : null;
}

export function buildBlitzGhostUrl(trace: number[], pageUrl: string): string {
  const url = new URL(pageUrl);
  const naiwa = isNaiwaEntry(url);
  url.search = '';
  url.hash = '';
  if (naiwa) setNaiwaEntry(url);
  url.searchParams.set(BLITZ_GHOST_PARAM, trace.map((depth) => depth.toString(36)).join('.'));
  return url.href;
}
