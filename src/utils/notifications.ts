import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { ReminderSettings, UserProfile } from '../types/nutriflow';
import { calculateNutritionTargets } from './calculations';

export const WATER_ACTION_TYPE_ID = 'WATER_REMINDER_ACTIONS';
export const WATER_ACTION_ADD_200 = 'ADD_WATER_200';

export function isRunningInCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isWithinReminderWindow(date: Date, reminder: ReminderSettings): boolean {
  if (!reminder.quietHoursEnabled) return true;
  const start = Math.max(0, Math.min(23, Number(reminder.startHour ?? 7)));
  const end = Math.max(0, Math.min(23, Number(reminder.endHour ?? 22)));
  if (start === end) return true;

  const hour = date.getHours();
  if (start < end) {
    return hour >= start && hour < end;
  }
  // Janela noturna customizada (ex.: 22h -> 08h)
  return hour >= start || hour < end;
}

async function ensureAndroidChannelAndActions(): Promise<void> {
  if (!isRunningInCapacitorNative()) return;

  try {
    await LocalNotifications.createChannel({
      id: 'nutriflow_water_channel',
      name: 'Lembretes de Água',
      description: 'Notificações periódicas de hidratação do NutriFlow',
      importance: 5,
      visibility: 1,
      vibration: true,
    });
    await LocalNotifications.createChannel({
      id: 'nutriflow_sync_channel',
      name: 'Sincronização na Nuvem',
      description: 'Confirmações de sincronização manual da sua conta NutriFlow',
      importance: 4,
      visibility: 1,
      vibration: false,
    });
  } catch {
    // Ignora em versões antigas do Android
  }

  try {
    await LocalNotifications.registerActionTypes({
      types: [
        {
          id: WATER_ACTION_TYPE_ID,
          actions: [
            {
              id: WATER_ACTION_ADD_200,
              title: '+200 ml',
            },
          ],
        },
      ],
    });
  } catch {
    // Ignora se plataforma não suportar action types
  }
}

export async function ensureCapacitorNotificationPermission(): Promise<boolean> {
  if (!isRunningInCapacitorNative()) return false;
  try {
    const current = await LocalNotifications.checkPermissions();
    if (current?.display === 'granted') return true;
    const perm = await LocalNotifications.requestPermissions();
    return perm?.display === 'granted';
  } catch {
    return false;
  }
}

export async function registerWaterNotificationActionListener(
  onQuickAdd200Ml: () => void,
): Promise<() => void> {
  if (!isRunningInCapacitorNative()) return () => {};
  let handle: PluginListenerHandle | null = null;
  try {
    await ensureAndroidChannelAndActions();
    handle = await LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
      if (event.actionId === WATER_ACTION_ADD_200) {
        onQuickAdd200Ml();
      }
    });
  } catch {
    // Ignore outside native runtime
  }
  return () => {
    handle?.remove().catch(() => {});
  };
}

export async function scheduleCapacitorWaterReminders(
  reminder: ReminderSettings,
  profile: UserProfile,
  todayWaterMl: number,
): Promise<boolean> {
  if (!isRunningInCapacitorNative()) return false;
  try {
    const pending = await LocalNotifications.getPending();
    if (pending && Array.isArray(pending.notifications) && pending.notifications.length > 0) {
      const reminderIds = pending.notifications
        .filter((n) => n.id >= 1001 && n.id <= 1050)
        .map((n) => ({ id: n.id }));
      if (reminderIds.length > 0) {
        await LocalNotifications.cancel({ notifications: reminderIds });
      }
    }

    if (!reminder.enabled) return true;

    const granted = await ensureCapacitorNotificationPermission();
    if (!granted) return false;

    await ensureAndroidChannelAndActions();

    const targets = calculateNutritionTargets(profile);
    const remaining = Math.max(0, targets.waterTarget - (Number(todayWaterMl) || 0));
    const bodyText =
      remaining > 0
        ? `Faltam ${remaining} ml para sua meta de ${targets.waterTarget} ml hoje.`
        : `Meta diária de ${targets.waterTarget} ml atingida!`;

    const mins = Math.max(1, Number(reminder.intervalMinutes) || 60);
    const nowMs = Date.now();
    const targetCount = 24;
    const maxSteps = 200;
    const scheduledDates: Date[] = [];

    for (let step = 1; step <= maxSteps && scheduledDates.length < targetCount; step++) {
      const candidate = new Date(nowMs + step * mins * 60 * 1000);
      if (isWithinReminderWindow(candidate, reminder)) {
        scheduledDates.push(candidate);
      }
    }

    if (scheduledDates.length === 0) return true;

    const notifications = scheduledDates.map((atDate, idx) => ({
      id: 1001 + idx,
      title: 'Hora de beber água!',
      body: bodyText,
      channelId: 'nutriflow_water_channel',
      actionTypeId: WATER_ACTION_TYPE_ID,
      smallIcon: 'ic_stat_nutriflow',
      schedule: {
        at: atDate,
        allowWhileIdle: true,
      },
      sound: 'default',
    }));

    await LocalNotifications.schedule({ notifications });
    return true;
  } catch {
    return false;
  }
}

export async function sendSystemNotification(
  title: string,
  body: string,
  withWaterAction = true,
): Promise<void> {
  try {
    if (isRunningInCapacitorNative()) {
      const granted = await ensureCapacitorNotificationPermission();
      if (granted) {
        await ensureAndroidChannelAndActions();
        await LocalNotifications.schedule({
          notifications: [
            {
              id: withWaterAction ? 2001 : 2002,
              title,
              body,
              channelId: withWaterAction ? 'nutriflow_water_channel' : 'nutriflow_sync_channel',
              actionTypeId: withWaterAction ? WATER_ACTION_TYPE_ID : undefined,
              smallIcon: 'ic_stat_nutriflow',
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

const FASTING_NOTIFICATION_ID = 3001;

export async function cancelFastingNotification(): Promise<void> {
  if (!isRunningInCapacitorNative()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: FASTING_NOTIFICATION_ID }] });
  } catch {
    // Ignore outside native runtime
  }
}

export async function scheduleFastingEndNotification(
  targetEndAtMs: number,
  protocolHours: number,
): Promise<void> {
  if (!isRunningInCapacitorNative()) return;
  try {
    await cancelFastingNotification();
    if (!Number.isFinite(targetEndAtMs) || targetEndAtMs <= Date.now() + 10000) return;
    const granted = await ensureCapacitorNotificationPermission();
    if (!granted) return;
    await ensureAndroidChannelAndActions();
    await LocalNotifications.schedule({
      notifications: [
        {
          id: FASTING_NOTIFICATION_ID,
          title: `Jejum ${protocolHours}h concluído!`,
          body: `Você completou sua meta de ${protocolHours} horas de jejum intermitente no NutriFlow.`,
          channelId: 'nutriflow_sync_channel',
          smallIcon: 'ic_stat_nutriflow',
          schedule: {
            at: new Date(targetEndAtMs),
            allowWhileIdle: true,
          },
          sound: 'default',
        },
      ],
    });
  } catch {
    // Ignore notification scheduling issues
  }
}

