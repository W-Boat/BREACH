import type { HapticMode, PlatformBridge } from '../types';

type HapticStyle = Parameters<PlatformBridge['vibrate']>[0];
type WeChatHaptics = {
  vibrateShort(options: { type: 'light' | 'medium' | 'heavy'; fail: () => void }): void;
};

function getWeChatHaptics(): WeChatHaptics | undefined {
  const { wx } = globalThis as typeof globalThis & { wx?: Partial<WeChatHaptics> };
  return typeof wx?.vibrateShort === 'function' ? wx as WeChatHaptics : undefined;
}

export interface HapticCapabilityInfo {
  hasVibrateApi: boolean;
  hasWeChatHaptics: boolean;
  isIOS: boolean;
  isInIframe: boolean;
}

export function getHapticCapabilityInfo(): HapticCapabilityInfo {
  const hasVibrateApi =
    typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (typeof navigator !== 'undefined' &&
      navigator.platform === 'MacIntel' &&
      navigator.maxTouchPoints > 1);
  let isInIframe = false;
  try {
    isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    isInIframe = true;
  }
  return { hasVibrateApi, hasWeChatHaptics: !!getWeChatHaptics(), isIOS, isInIframe };
}

/**
 * 浏览器端平台桥接实现：
 * - Android / 标准浏览器：使用电机可清晰感知的脉冲时长驱动 navigator.vibrate，并防高频互相打断
 * - iOS 17.4+ Safari / WebKit：在无 navigator.vibrate 时自动降级至原生 <input type="checkbox" switch> 触发 Taptic Engine
 * - 微信宿主提供原生震动接口时，优先使用 wx.vibrateShort
 */
export class WebPlatformBridge implements PlatformBridge {
  private hapticMode: HapticMode = 'strong';
  private lastVibrateAt = -Infinity;
  private lastStylePriority = 0;
  private iosSwitchLabel: HTMLLabelElement | null = null;
  private readonly isIOS: boolean;

  constructor() {
    const saved = this.getStorage('breach_haptic_mode') as HapticMode | null;
    if (saved === 'off' || saved === 'normal' || saved === 'strong') {
      this.hapticMode = saved;
    }
    this.isIOS = getHapticCapabilityInfo().isIOS;
  }

  public getStorage(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  public setStorage(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore quota / privacy mode failures
    }
  }

  public setHapticMode(mode: HapticMode): void {
    this.hapticMode = mode;
    this.setStorage('breach_haptic_mode', mode);
  }

  public getHapticMode(): HapticMode {
    return this.hapticMode;
  }

  private ensureIosHapticSwitch(): HTMLLabelElement | null {
    if (typeof document === 'undefined' || !document.body) return null;
    if (this.iosSwitchLabel && this.iosSwitchLabel.isConnected) {
      return this.iosSwitchLabel;
    }

    const id = '__breach_ios_haptic_switch__';
    let label = document.querySelector<HTMLLabelElement>(`label[for="${id}"]`);
    if (!label) {
      const wrap = document.createElement('div');
      wrap.setAttribute('aria-hidden', 'true');
      wrap.style.position = 'fixed';
      wrap.style.left = '-9999px';
      wrap.style.top = '-9999px';
      wrap.style.width = '1px';
      wrap.style.height = '1px';
      wrap.style.opacity = '0.01';
      wrap.style.pointerEvents = 'none';
      wrap.style.overflow = 'hidden';

      const input = document.createElement('input');
      input.type = 'checkbox';
      input.id = id;
      input.setAttribute('switch', '');
      input.tabIndex = -1;

      label = document.createElement('label');
      label.htmlFor = id;

      wrap.appendChild(input);
      wrap.appendChild(label);
      document.body.appendChild(wrap);
    }
    this.iosSwitchLabel = label;
    return label;
  }

  private triggerIosSwitchHaptic(): void {
    try {
      const label = this.ensureIosHapticSwitch();
      if (label) {
        label.click();
      }
    } catch {
      // Ignore unsupported WebKit versions
    }
  }

  public vibrate(style: HapticStyle): void {
    if (this.hapticMode === 'off') return;
    const wechat = getWeChatHaptics();
    if (!wechat && !this.isIOS && typeof navigator !== 'undefined' && navigator.userActivation?.hasBeenActive === false) return;

    const priority =
      style === 'heavy' ? 4 : style === 'burst' ? 3 : style === 'medium' ? 2 : 1;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // 避免 28ms 内连续触发同级/更轻脉冲导致线性马达尚未起振就被截断
    if (now - this.lastVibrateAt < 28 && priority <= this.lastStylePriority) {
      return;
    }
    this.lastVibrateAt = now;
    this.lastStylePriority = priority;

    if (wechat) {
      const type = style === 'burst' || style === 'heavy' ? (this.hapticMode === 'strong' ? 'heavy' : 'medium') : style;
      let fellBack = false;
      const fallback = () => {
        if (fellBack || this.hapticMode === 'off' || this.lastVibrateAt !== now) return;
        fellBack = true;
        this.vibrateOnWeb(style);
      };
      try {
        wechat.vibrateShort({ type, fail: fallback });
      } catch {
        fallback();
      }
      return;
    }
    this.vibrateOnWeb(style);
  }

  private vibrateOnWeb(style: HapticStyle): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        let pattern: number | number[];
        if (this.hapticMode === 'strong') {
          switch (style) {
            case 'light':
              pattern = 24;
              break;
            case 'medium':
              pattern = 42;
              break;
            case 'burst':
              pattern = [48, 18, 56];
              break;
            case 'heavy':
              pattern = [95, 28, 70, 22, 50];
              break;
          }
        } else {
          switch (style) {
            case 'light':
              pattern = 16;
              break;
            case 'medium':
              pattern = 28;
              break;
            case 'burst':
              pattern = [32, 14, 34];
              break;
            case 'heavy':
              pattern = [58, 20, 42];
              break;
          }
        }

        const ok = navigator.vibrate(pattern);
        if (ok) return;
      }

      // iOS 17.4+ Safari / WebKit Taptic Engine 兼容回退
      if (this.isIOS) {
        this.triggerIosSwitchHaptic();
      }
    } catch {
      // Ignore unsupported devices
    }
  }

  public async copyText(text: string): Promise<boolean> {
    let copied = false;
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      copied = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {
      copied = false;
    }

    if (!copied && navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {
        copied = false;
      }
    }
    return copied;
  }

  public async shareText(text: string, { title = '破层战报', url }: { title?: string; url?: string } = {}): Promise<boolean> {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url });
        return true;
      } catch {
        // Fallback to copy
      }
    }
    return this.copyText(url ? `${text}\n${url}` : text);
  }
}

export const defaultPlatformBridge: PlatformBridge = new WebPlatformBridge();
