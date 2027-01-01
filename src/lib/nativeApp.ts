/**
 * @file src/lib/nativeApp.ts
 * @description Detects whether HopPic is running inside an official native app wrapper
 * (Android, iOS, Windows, macOS, Linux). Screen sharing is gated strictly to native apps.
 */

export type HopPicDevicePlatform = 'android' | 'ios' | 'windows' | 'macos' | 'linux';

export function isHopPicNativeApp(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/HopPic(Android|iOS|Desktop|App)/i.test(ua)) return true;
  const win = window as unknown as {
    HopPicNative?: boolean;
    HopPicAndroid?: unknown;
    webkit?: { messageHandlers?: { hoppic?: unknown } };
  };
  return Boolean(win.HopPicNative || win.HopPicAndroid || win.webkit?.messageHandlers?.hoppic);
}

export function detectDevicePlatform(): HopPicDevicePlatform {
  if (typeof navigator === 'undefined') return 'android';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Windows/i.test(ua)) return 'windows';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'macos';
  if (/Linux/i.test(ua)) return 'linux';
  return 'android';
}
