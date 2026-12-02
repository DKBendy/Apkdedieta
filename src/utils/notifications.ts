import type { UserProfile } from '../types/nutriflow';
import { calculateNutritionTargets } from './calculations';

interface CapacitorLocalNotificationItem {
  id: number;
  title: string;
  body: string;
  channelId?: string;
  schedule?: {
    at: Date;
    allowWhileIdle?: boolean;
  };
  sound?: string;
}

interface CapacitorLocalNotificationsPlugin {
  requestPermissions: () => Promise<{ display: string }>;
  checkPermissions?: () => Promise<{ display: string }>;
  getPending: () => Promise<{ notifications: { id: number }[] }>;
  cancel: (opts: { notifications: { id: number }[] }) => Promise<void>;
  createChannel?: (opts: {
    id: string;
    name: string;
    description: string;
    importance: number;
    visibility: number;
    vibration: boolean;
  }) => Promise<void>;
  schedule: (opts: { notifications: CapacitorLocalNotificationItem[] }) => Promise<void>;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  Plugins?: {
    LocalNotifications?: CapacitorLocalNotificationsPlugin;
  };
}

function getCapacitor(): CapacitorGlobal | undefined {
  return (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
}

export function isRunningInCapacitorNative(): boolean {
  try {
    return Boolean(getCapacitor()?.isNativePlatform?.());
  } catch {
    return false;
  }
}

async function ensureAndroidChannel(localNotif: CapacitorLocalNotificationsPlugin): Promise<void> {
  if (typeof localNotif.createChannel !== 'function') return;
  try {
    await localNotif.createChannel({
      id: 'nutriflow_water_channel',
      name: 'Lembretes de Água',
      description: 'Notificações periódicas de hidratação do NutriFlow',
      importance: 5,
      visibility: 1,
      vibration: true,
    });
  } catch {
    // Ignore channel errors on older Android versions
  }
}

export async function ensureCapacitorNotificationPermission(): Promise<boolean> {
  try {
    const localNotif = getCapacitor()?.Plugins?.LocalNotifications;
    if (localNotif) {
      if (typeof localNotif.checkPermissions === 'function') {
        const current = await localNotif.checkPermissions();
        if (current?.display === 'granted') return true;
      }
      const perm = await localNotif.requestPermissions();
      return perm?.display === 'granted';
    }
  } catch {
    // Ignore when running on web
  }
  return false;
}

export async function scheduleCapacitorWaterReminders(
  enabled: boolean,
  intervalMinutes: number,
  profile: UserProfile,
  todayWaterMl: number,
): Promise<boolean> {
  try {
    const localNotif = getCapacitor()?.Plugins?.LocalNotifications;
    if (!localNotif) return false;

    const pending = await localNotif.getPending();
    if (pending && Array.isArray(pending.notifications) && pending.notifications.length > 0) {
      const reminderIds = pending.notifications.filter((n) => n.id >= 1001 && n.id <= 1050);
      if (reminderIds.length > 0) {
        await localNotif.cancel({ notifications: reminderIds });
      }
    }

    if (!enabled) return true;

    const granted = await ensureCapacitorNotificationPermission();
    if (!granted) return false;

    await ensureAndroidChannel(localNotif);

    const targets = calculateNutritionTargets(profile);
    const remaining = Math.max(0, targets.waterTarget - (Number(todayWaterMl) || 0));
    const bodyText =
      remaining > 0
        ? `Faltam ${remaining} ml para sua meta de ${targets.waterTarget} ml hoje.`
        : `Meta diária de ${targets.waterTarget} ml atingida!`;

    const mins = Math.max(1, Number(intervalMinutes) || 60);
    const nowMs = Date.now();
    // Agenda os próximos 24 lembretes exatos (funciona mesmo com o APK fechado e em Doze mode)
    const batchCount = 24;
    const notifications: CapacitorLocalNotificationItem[] = Array.from(
      { length: batchCount },
      (_, idx) => ({
        id: 1001 + idx,
        title: 'Hora de beber água!',
        body: bodyText,
        channelId: 'nutriflow_water_channel',
        schedule: {
          at: new Date(nowMs + (idx + 1) * mins * 60 * 1000),
          allowWhileIdle: true,
        },
        sound: 'default',
      }),
    );

    await localNotif.schedule({ notifications });
    return true;
  } catch {
    return false;
  }
}

export async function sendSystemNotification(title: string, body: string): Promise<void> {
  try {
    const localNotif = getCapacitor()?.Plugins?.LocalNotifications;
    if (localNotif && isRunningInCapacitorNative()) {
      const granted = await ensureCapacitorNotificationPermission();
      if (granted) {
        await ensureAndroidChannel(localNotif);
        await localNotif.schedule({
          notifications: [
            {
              id: 2001,
              title,
              body,
              channelId: 'nutriflow_water_channel',
              schedule: {
                at: new Date(Date.now() + 300),
                allowWhileIdle: true,
              },
              sound: 'default',
            },
          ],
        });
        return;
      }
    }

    if ('Notification' in window && Notification.permission === 'granted') {
      if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, {
            body,
            icon: '/pwa-192x192.png',
          });
          return;
        }
      }
      new Notification(title, { body });
    }
  } catch {
    // WebView environments may restrict Notification constructor
  }
}

export function playNotificationTone(kind: 'water' | 'info' = 'water'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const notes = kind === 'water' ? [523.25, 659.25] : [392.0, 523.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + idx * 0.13;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.2);
    });
  } catch {
    // Audio playback blocked by browser autoplay policy
  }
}
