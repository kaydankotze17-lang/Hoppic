/**
 * @file src/lib/notifications.ts
 * @description Unified Notification permission requester & local notification helper
 * for Web, PWA, and HopPic native Android/iOS shells.
 */

export type HopPicNotificationPermission = 'granted' | 'denied' | 'default' | 'unsupported';

interface AndroidBridge {
  requestNotificationPermission?: () => void;
  showNotification?: (title: string, body: string) => void;
}

function getAndroidBridge(): AndroidBridge | null {
  if (typeof window === 'undefined') return null;
  const b = (window as unknown as { HopPicAndroid?: AndroidBridge }).HopPicAndroid;
  return b && typeof b === 'object' ? b : null;
}

export function getNotificationPermission(): HopPicNotificationPermission {
  if (typeof window === 'undefined') return 'unsupported';
  if (!('Notification' in window)) return getAndroidBridge() ? 'default' : 'unsupported';
  return Notification.permission;
}

export async function requestHopPicNotificationPermission(): Promise<HopPicNotificationPermission> {
  const bridge = getAndroidBridge();
  if (bridge?.requestNotificationPermission) {
    try {
      bridge.requestNotificationPermission();
    } catch {
      // fall through to Web API
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return bridge ? 'granted' : 'unsupported';
  }
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export function showHopPicLocalNotification(title: string, body: string): void {
  const bridge = getAndroidBridge();
  if (bridge?.showNotification) {
    try {
      bridge.showNotification(title, body);
      return;
    } catch {
      // fall through
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
    });
  } catch {
    // ignore background notification restrictions on mobile WebViews
  }
}
