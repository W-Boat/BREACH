import type { HapticMode, PlatformBridge } from '../types';

/**
 * 浏览器端平台桥接实现（支持关闭 / 标准 / 强震动多段波形反馈）
 * 迁移至微信小游戏 / 抖音小游戏时，仅需实现同名接口替换此处（wx.vibrateShort / wx.vibrateLong）
 */
export class WebPlatformBridge implements PlatformBridge {
  private hapticMode: HapticMode = 'strong';

  constructor() {
    const saved = this.getStorage('breach_haptic_mode') as HapticMode | null;
    if (saved === 'off' || saved === 'normal' || saved === 'strong') {
      this.hapticMode = saved;
    }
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

  public vibrate(style: 'light' | 'medium' | 'heavy' | 'burst'): void {
    if (this.hapticMode === 'off') return;
    try {
      if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
        return;
      }

      if (this.hapticMode === 'strong') {
        switch (style) {
          case 'light':
            navigator.vibrate(14);
            break;
          case 'medium':
            navigator.vibrate(28);
            break;
          case 'burst':
            navigator.vibrate([38, 14, 42]);
            break;
          case 'heavy':
            navigator.vibrate([85, 28, 60, 20, 40]);
            break;
        }
        return;
      }

      // 标准震动
      switch (style) {
        case 'light':
          navigator.vibrate(8);
          break;
        case 'medium':
          navigator.vibrate(16);
          break;
        case 'burst':
          navigator.vibrate([22, 12, 22]);
          break;
        case 'heavy':
          navigator.vibrate([48, 20, 32]);
          break;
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

  public async shareText(text: string): Promise<boolean> {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: '破层战报', text });
        return true;
      } catch {
        // Fallback to copy
      }
    }
    return this.copyText(text);
  }
}

export const defaultPlatformBridge: PlatformBridge = new WebPlatformBridge();
