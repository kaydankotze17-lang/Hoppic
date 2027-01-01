/**
 * @file src/lib/nativeApp.ts
 * @description Detects whether HopPic is running inside an official native app wrapper
 * (Android, iOS, Windows, macOS, Linux) and bridges native call alerts and background
 * screen sharing foreground services cleanly.
 */

export type HopPicDevicePlatform = 'android' | 'ios' | 'windows' | 'macos' | 'linux';

interface HopPicAndroidBridge {
  showIncomingCallNotification?: (roomId: string, callerName: string, mode: string) => void;
  cancelIncomingCallNotification?: () => void;
  startScreenShareService?: () => void;
  stopScreenShareService?: () => void;
}

function getAndroidBridge(): HopPicAndroidBridge | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { HopPicAndroid?: HopPicAndroidBridge };
  return win.HopPicAndroid || null;
}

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

export function supportsDisplayMedia(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function'
  );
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

export function showNativeIncomingCallNotification(
  roomId: string,
  callerName: string,
  mode: 'audio' | 'video',
): void {
  try {
    getAndroidBridge()?.showIncomingCallNotification?.(roomId, callerName, mode);
  } catch {
    // ignore bridge errors
  }
}

export function cancelNativeIncomingCallNotification(): void {
  try {
    getAndroidBridge()?.cancelIncomingCallNotification?.();
  } catch {
    // ignore bridge errors
  }
}

export function startNativeScreenShareService(): void {
  try {
    getAndroidBridge()?.startScreenShareService?.();
  } catch {
    // ignore bridge errors
  }
}

export function stopNativeScreenShareService(): void {
  try {
    getAndroidBridge()?.stopScreenShareService?.();
  } catch {
    // ignore bridge errors
  }
}
