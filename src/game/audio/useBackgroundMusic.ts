import { useCallback, useEffect, useRef, useState } from 'react';

const MUSIC_PREFERENCE_KEY = 'breach_background_music';
const TRACKS = {
  naiwa: 'naiwa.mp3',
  standard: 'standard.mp3',
};

export function useBackgroundMusic(naiwa: boolean, rhythm: boolean) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(() => {
    try {
      const value = window.localStorage.getItem(MUSIC_PREFERENCE_KEY);
      return value === 'on' ? true : value === 'off' ? false : null;
    } catch {
      return null;
    }
  });
  const track = new URL(`${import.meta.env.BASE_URL}assets/music/${naiwa ? TRACKS.naiwa : TRACKS.standard}`, window.location.href).href;
  const volume = rhythm ? 0.06 : 0.22;

  const play = useCallback(() => {
    if (document.hidden) return;
    const player = audio.current ??= new Audio();
    player.loop = true;
    player.volume = volume;
    if (player.src !== track) player.src = track;
    if (player.paused) void player.play().catch(() => undefined);
  }, [track, volume]);

  useEffect(() => {
    if (!enabled) return;
    const updateVisibility = () => {
      if (document.hidden) audio.current?.pause();
      else play();
    };
    play();
    // Browsers may require a fresh gesture after opening a tab with a saved opt-in.
    window.addEventListener('pointerup', play);
    window.addEventListener('keydown', play);
    document.addEventListener('visibilitychange', updateVisibility);
    return () => {
      window.removeEventListener('pointerup', play);
      window.removeEventListener('keydown', play);
      document.removeEventListener('visibilitychange', updateVisibility);
      audio.current?.pause();
    };
  }, [enabled, play]);

  const choose = (value: boolean) => {
    if (value) play();
    else audio.current?.pause();
    setEnabled(value);
    try {
      window.localStorage.setItem(MUSIC_PREFERENCE_KEY, value ? 'on' : 'off');
    } catch {
      // The choice still applies in the current session.
    }
  };
  return { enabled, choose };
}
