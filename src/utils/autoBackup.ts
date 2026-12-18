import type { AppState, ExportActionMode, FeedbackCallback } from '../types/nutriflow';
import { getTodayISO } from './calculations';
import { triggerMobileFileDownload } from './exportFiles';

export const AUTO_BACKUP_STORAGE_KEY = 'nutriflow_auto_backup_v1';
export const AUTO_BACKUP_CFG_KEY = 'nutriflow_auto_backup_cfg_v1';
export const WEEKLY_BACKUP_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

export interface AutoBackupRecord {
  savedAt: number;
  dateISO: string;
  app: string;
  version: number;
  data: AppState;
}

export interface AutoBackupConfig {
  enabled: boolean;
  lastSavedAt: number;
}

export function loadAutoBackupConfig(): AutoBackupConfig {
  try {
    const raw = localStorage.getItem(AUTO_BACKUP_CFG_KEY);
    if (!raw) return { enabled: true, lastSavedAt: 0 };
    const parsed = JSON.parse(raw) as Partial<AutoBackupConfig>;
    return {
      enabled: parsed.enabled !== false,
      lastSavedAt: Math.max(0, Number(parsed.lastSavedAt) || 0),
    };
  } catch {
    return { enabled: true, lastSavedAt: 0 };
  }
}

export function saveAutoBackupConfig(cfg: AutoBackupConfig): void {
  try {
    localStorage.setItem(AUTO_BACKUP_CFG_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadStoredAutoBackup(): AutoBackupRecord | null {
  try {
    const raw = localStorage.getItem(AUTO_BACKUP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AutoBackupRecord>;
    if (!parsed || typeof parsed !== 'object' || !parsed.data || !parsed.savedAt) {
      return null;
    }
    return parsed as AutoBackupRecord;
  } catch {
    return null;
  }
}

export function maybeRunWeeklyAutoBackup(state: AppState): { ran: boolean; savedAt: number } {
  const cfg = loadAutoBackupConfig();
  if (!cfg.enabled) {
    return { ran: false, savedAt: cfg.lastSavedAt };
  }

  const now = Date.now();
  const existing = loadStoredAutoBackup();
  const lastAt = existing?.savedAt || cfg.lastSavedAt || 0;

  if (lastAt > 0 && now - lastAt < WEEKLY_BACKUP_INTERVAL_MS) {
    return { ran: false, savedAt: lastAt };
  }

  const payload: AutoBackupRecord = {
    savedAt: now,
    dateISO: getTodayISO(),
    app: 'NutriFlow',
    version: 1,
    data: state,
  };

  try {
    localStorage.setItem(AUTO_BACKUP_STORAGE_KEY, JSON.stringify(payload));
    saveAutoBackupConfig({ enabled: true, lastSavedAt: now });
    return { ran: true, savedAt: now };
  } catch {
    return { ran: false, savedAt: lastAt };
  }
}

export function forceSaveAutoBackupNow(state: AppState): number {
  const now = Date.now();
  const cfg = loadAutoBackupConfig();
  const payload: AutoBackupRecord = {
    savedAt: now,
    dateISO: getTodayISO(),
    app: 'NutriFlow',
    version: 1,
    data: state,
  };
  localStorage.setItem(AUTO_BACKUP_STORAGE_KEY, JSON.stringify(payload));
  saveAutoBackupConfig({ enabled: cfg.enabled, lastSavedAt: now });
  return now;
}

export async function downloadLatestAutoBackup(
  state: AppState,
  onFeedback: FeedbackCallback,
  mode: ExportActionMode = 'save_and_share',
): Promise<void> {
  const stored = loadStoredAutoBackup();
  const record: AutoBackupRecord = stored ?? {
    savedAt: Date.now(),
    dateISO: getTodayISO(),
    app: 'NutriFlow',
    version: 1,
    data: state,
  };

  const payloadJson = JSON.stringify(
    {
      app: record.app,
      version: record.version,
      exportedAt: new Date(record.savedAt).toISOString(),
      autoWeeklyBackup: true,
      data: record.data,
    },
    null,
    2,
  );
  const blob = new Blob([payloadJson], { type: 'application/json;charset=utf-8' });
  await triggerMobileFileDownload(
    blob,
    `nutriflow-auto-backup-${record.dateISO || getTodayISO()}.json`,
    'application/json',
    onFeedback,
    mode,
  );
}
