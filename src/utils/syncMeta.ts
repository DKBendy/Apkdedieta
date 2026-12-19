import type { AppState, DayData } from '../types/nutriflow';

export const SYNC_META_STORAGE_KEY = 'nutriflow_sync_meta_v1';

export type DayFieldKey = 'water' | 'foods' | 'takenSupplements' | 'workouts';
export type UserFieldKey =
  | 'onboardingCompleted'
  | 'selectedDate'
  | 'profile'
  | 'reminder'
  | 'fasting'
  | 'waterPresets'
  | 'supplements';
export type CollectionKey =
  | 'weightLogs'
  | 'bodyMeasurements'
  | 'customFoods'
  | 'favoriteMeals'
  | 'shoppingList'
  | 'weeklyPlan';

export const DAY_FIELD_KEYS: readonly DayFieldKey[] = [
  'water',
  'foods',
  'takenSupplements',
  'workouts',
];

export const USER_FIELD_KEYS: readonly UserFieldKey[] = [
  'onboardingCompleted',
  'selectedDate',
  'profile',
  'reminder',
  'fasting',
  'waterPresets',
  'supplements',
];

export const COLLECTION_KEYS: readonly CollectionKey[] = [
  'weightLogs',
  'bodyMeasurements',
  'customFoods',
  'favoriteMeals',
  'shoppingList',
  'weeklyPlan',
];

export interface SyncFieldMeta {
  version: number;
  updatedAtMs: number;
  serverUpdatedAtMs: number;
  minExpectedServerMs: number;
  dirty: boolean;
  confirmedDigest?: string;
}

export type DaySyncMeta = Record<DayFieldKey, SyncFieldMeta>;

export interface SyncMetaState {
  user: Record<UserFieldKey, SyncFieldMeta>;
  days: Record<string, DaySyncMeta>;
  collections: Record<CollectionKey, SyncFieldMeta>;
}

export interface CloudTimestamps {
  userMs: number;
  daysMs: Record<string, number>;
  collectionsMs: Record<CollectionKey, number>;
}

export function createEmptyFieldMeta(): SyncFieldMeta {
  return {
    version: 0,
    updatedAtMs: 0,
    serverUpdatedAtMs: 0,
    minExpectedServerMs: 0,
    dirty: false,
  };
}

export function createEmptyDayMeta(): DaySyncMeta {
  return {
    water: createEmptyFieldMeta(),
    foods: createEmptyFieldMeta(),
    takenSupplements: createEmptyFieldMeta(),
    workouts: createEmptyFieldMeta(),
  };
}

export function createEmptySyncMeta(): SyncMetaState {
  return {
    user: {
      onboardingCompleted: createEmptyFieldMeta(),
      selectedDate: createEmptyFieldMeta(),
      profile: createEmptyFieldMeta(),
      reminder: createEmptyFieldMeta(),
      fasting: createEmptyFieldMeta(),
      waterPresets: createEmptyFieldMeta(),
      supplements: createEmptyFieldMeta(),
    },
    days: {},
    collections: {
      weightLogs: createEmptyFieldMeta(),
      bodyMeasurements: createEmptyFieldMeta(),
      customFoods: createEmptyFieldMeta(),
      favoriteMeals: createEmptyFieldMeta(),
      shoppingList: createEmptyFieldMeta(),
      weeklyPlan: createEmptyFieldMeta(),
    },
  };
}

export function createEmptyCloudTimestamps(): CloudTimestamps {
  return {
    userMs: 0,
    daysMs: {},
    collectionsMs: {
      weightLogs: 0,
      bodyMeasurements: 0,
      customFoods: 0,
      favoriteMeals: 0,
      shoppingList: 0,
      weeklyPlan: 0,
    },
  };
}

export function computeSyncDigest(value: unknown): string {
  const serialized = JSON.stringify(value ?? null) ?? 'null';
  let hash = 0x811c9dc5;
  for (let i = 0; i < serialized.length; i += 1) {
    hash ^= serialized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `h:${(hash >>> 0).toString(16)}:${serialized.length}`;
}

export function normalizeDayFieldValue(day: DayData | undefined, field: DayFieldKey): unknown {
  if (!day) {
    return field === 'water' ? 0 : [];
  }
  if (field === 'water') {
    return Math.max(0, Math.round(Number(day.water) || 0));
  }
  if (field === 'foods') {
    return Array.isArray(day.foods) ? day.foods : [];
  }
  if (field === 'takenSupplements') {
    return Array.isArray(day.takenSupplements) ? day.takenSupplements : [];
  }
  return Array.isArray(day.workouts) ? day.workouts : [];
}

function sanitizeFieldMeta(raw: unknown): SyncFieldMeta {
  if (!raw || typeof raw !== 'object') return createEmptyFieldMeta();
  const obj = raw as Partial<SyncFieldMeta>;
  const safeNum = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
  };
  const out: SyncFieldMeta = {
    version: safeNum(obj.version),
    updatedAtMs: safeNum(obj.updatedAtMs),
    serverUpdatedAtMs: safeNum(obj.serverUpdatedAtMs),
    minExpectedServerMs: safeNum(obj.minExpectedServerMs),
    dirty: Boolean(obj.dirty),
  };
  if (typeof obj.confirmedDigest === 'string' && obj.confirmedDigest.length <= 64) {
    out.confirmedDigest = obj.confirmedDigest;
  }
  return out;
}

export function loadSyncMeta(): SyncMetaState {
  const empty = createEmptySyncMeta();
  try {
    const raw = localStorage.getItem(SYNC_META_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<SyncMetaState>;
    if (!parsed || typeof parsed !== 'object') return empty;

    for (const key of USER_FIELD_KEYS) {
      empty.user[key] = sanitizeFieldMeta(parsed.user?.[key]);
    }
    for (const key of COLLECTION_KEYS) {
      empty.collections[key] = sanitizeFieldMeta(parsed.collections?.[key]);
    }
    if (parsed.days && typeof parsed.days === 'object') {
      for (const [dateId, rawDayMeta] of Object.entries(parsed.days)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateId) || !rawDayMeta || typeof rawDayMeta !== 'object') {
          continue;
        }
        const dayMeta = createEmptyDayMeta();
        for (const field of DAY_FIELD_KEYS) {
          dayMeta[field] = sanitizeFieldMeta((rawDayMeta as Partial<DaySyncMeta>)[field]);
        }
        empty.days[dateId] = dayMeta;
      }
    }
    return empty;
  } catch {
    return empty;
  }
}

export function saveSyncMeta(meta: SyncMetaState): void {
  try {
    localStorage.setItem(SYNC_META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function cloneSyncMeta(meta: SyncMetaState): SyncMetaState {
  const copy = createEmptySyncMeta();
  for (const key of USER_FIELD_KEYS) {
    copy.user[key] = { ...meta.user[key] };
  }
  for (const key of COLLECTION_KEYS) {
    copy.collections[key] = { ...meta.collections[key] };
  }
  for (const [dateId, dayMeta] of Object.entries(meta.days)) {
    copy.days[dateId] = {
      water: { ...dayMeta.water },
      foods: { ...dayMeta.foods },
      takenSupplements: { ...dayMeta.takenSupplements },
      workouts: { ...dayMeta.workouts },
    };
  }
  return copy;
}

export function getOrCreateDayMeta(meta: SyncMetaState, dateId: string): DaySyncMeta {
  if (!meta.days[dateId]) {
    meta.days[dateId] = createEmptyDayMeta();
  }
  return meta.days[dateId];
}

function bumpFieldMeta(current: SyncFieldMeta, nowMs: number): SyncFieldMeta {
  return {
    ...current,
    version: current.version + 1,
    updatedAtMs: Math.max(nowMs, current.updatedAtMs + 1),
    dirty: true,
    confirmedDigest: undefined,
  };
}

/**
 * Compara o estado anterior e o próximo estado local e marca como sujos (dirty = true)
 * com nova versão e timestamp apenas os campos/registros realmente alterados pela ação do usuário.
 */
export function markLocalMutationsInMeta(
  meta: SyncMetaState,
  prev: AppState,
  next: AppState,
  nowMs = Date.now(),
): { meta: SyncMetaState; changedCount: number; touchedSupplementsOrDay: boolean } {
  let changed = false;
  let touchedSupplementsOrDay = false;
  const nextMeta = cloneSyncMeta(meta);

  for (const key of USER_FIELD_KEYS) {
    if (key === 'selectedDate') continue;
    const prevDigest = computeSyncDigest(prev[key]);
    const nextDigest = computeSyncDigest(next[key]);
    if (prevDigest !== nextDigest) {
      nextMeta.user[key] = bumpFieldMeta(nextMeta.user[key], nowMs);
      changed = true;
      if (key === 'supplements') touchedSupplementsOrDay = true;
    }
  }

  for (const key of COLLECTION_KEYS) {
    const prevDigest = computeSyncDigest(prev[key]);
    const nextDigest = computeSyncDigest(next[key]);
    if (prevDigest !== nextDigest) {
      nextMeta.collections[key] = bumpFieldMeta(nextMeta.collections[key], nowMs);
      changed = true;
    }
  }

  const allDates = new Set<string>([...Object.keys(prev.days || {}), ...Object.keys(next.days || {})]);
  for (const dateId of allDates) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateId)) continue;
    const prevDay = prev.days?.[dateId];
    const nextDay = next.days?.[dateId];
    if (!prevDay && !nextDay) continue;

    for (const field of DAY_FIELD_KEYS) {
      const prevVal = normalizeDayFieldValue(prevDay, field);
      const nextVal = normalizeDayFieldValue(nextDay, field);
      const prevDigest = computeSyncDigest(prevVal);
      const nextDigest = computeSyncDigest(nextVal);
      if (prevDigest !== nextDigest) {
        const dayMeta = getOrCreateDayMeta(nextMeta, dateId);
        dayMeta[field] = bumpFieldMeta(dayMeta[field], nowMs);
        changed = true;
        if (field === 'takenSupplements') {
          touchedSupplementsOrDay = true;
        }
      }
    }
  }

  let changedCount = 0;
  if (changed) {
    changedCount = countDirtyScopes(nextMeta);
  }
  return { meta: changed ? nextMeta : meta, changedCount, touchedSupplementsOrDay };
}

export function countDirtyScopes(meta: SyncMetaState): number {
  let count = 0;
  for (const key of USER_FIELD_KEYS) {
    if (key === 'selectedDate') continue;
    if (meta.user[key].dirty) count += 1;
  }
  for (const key of COLLECTION_KEYS) {
    if (meta.collections[key].dirty) count += 1;
  }
  for (const dayMeta of Object.values(meta.days)) {
    for (const field of DAY_FIELD_KEYS) {
      if (dayMeta[field].dirty) count += 1;
    }
  }
  return count;
}

export function hasAnyDirtyScope(meta: SyncMetaState): boolean {
  return countDirtyScopes(meta) > 0;
}

export function overlayDirtySyncMeta(
  incomingMeta: SyncMetaState,
  liveMeta: SyncMetaState,
): SyncMetaState {
  const merged = cloneSyncMeta(incomingMeta);
  for (const key of USER_FIELD_KEYS) {
    if (liveMeta.user[key].dirty) {
      merged.user[key] = { ...liveMeta.user[key] };
    }
  }
  for (const key of COLLECTION_KEYS) {
    if (liveMeta.collections[key].dirty) {
      merged.collections[key] = { ...liveMeta.collections[key] };
    }
  }
  for (const [dateId, dayMeta] of Object.entries(liveMeta.days)) {
    for (const field of DAY_FIELD_KEYS) {
      if (dayMeta[field].dirty) {
        const target = getOrCreateDayMeta(merged, dateId);
        target[field] = { ...dayMeta[field] };
      }
    }
  }
  return merged;
}

/**
 * Decide se um valor recebido de snapshot da nuvem pode substituir o estado local.
 * Regra absoluta:
 * - Se há alteração local pendente (dirty === true), NUNCA aceita a versão da nuvem.
 * - Se o snapshot veio apenas do cache local do Firestore (fromCache === true), NUNCA sobrescreve.
 * - Se o snapshot possui timestamp anterior ao último confirmado/esperado após escrita local, ignora.
 */
export function shouldAcceptCloudField(
  meta: SyncFieldMeta | undefined,
  cloudUpdatedAtMs: number,
  cloudValueDigest: string,
  fromCache: boolean,
): boolean {
  if (!meta) {
    return !fromCache;
  }
  if (meta.dirty) {
    return false;
  }
  if (fromCache) {
    return false;
  }

  if (meta.minExpectedServerMs > 0) {
    // Se for o eco exato da escrita que acabamos de confirmar, aceita mesmo no mesmo ms.
    if (meta.confirmedDigest && cloudValueDigest === meta.confirmedDigest) {
      return true;
    }
    // Se o servidor trouxe algo diferente mas com timestamp anterior ao esperado, é snapshot velho.
    if (cloudUpdatedAtMs < meta.minExpectedServerMs) {
      return false;
    }
    // Se o timestamp é igual ao baseline antigo e o digest é diferente, também ignora por segurança.
    if (
      meta.confirmedDigest &&
      cloudValueDigest !== meta.confirmedDigest &&
      cloudUpdatedAtMs <= meta.serverUpdatedAtMs
    ) {
      return false;
    }
    return true;
  }

  if (meta.serverUpdatedAtMs > 0 && cloudUpdatedAtMs < meta.serverUpdatedAtMs) {
    return false;
  }

  return true;
}

export function markFieldMetaConfirmedByWrite(
  current: SyncFieldMeta,
  writtenVersion: number,
  writtenDigest: string,
  previousServerMs: number,
): SyncFieldMeta {
  // Se o usuário já fez outra alteração enquanto essa gravação estava em voo, NÃO limpa dirty!
  if (current.version !== writtenVersion) {
    return current;
  }
  const baseServerMs = Math.max(current.serverUpdatedAtMs, previousServerMs);
  return {
    ...current,
    dirty: false,
    minExpectedServerMs: baseServerMs > 0 ? baseServerMs + 1 : 1,
    confirmedDigest: writtenDigest,
  };
}

export function recordCloudTimestampAccepted(
  current: SyncFieldMeta,
  cloudUpdatedAtMs: number,
  cloudValueDigest: string,
): SyncFieldMeta {
  if (current.dirty) return current;
  const nextServerMs = Math.max(current.serverUpdatedAtMs, cloudUpdatedAtMs);
  const echoedConfirmed =
    Boolean(current.confirmedDigest) && cloudValueDigest === current.confirmedDigest;
  const surpassedBaseline =
    current.minExpectedServerMs > 0 && cloudUpdatedAtMs >= current.minExpectedServerMs;
  const clearGate = echoedConfirmed || surpassedBaseline;

  return {
    ...current,
    serverUpdatedAtMs: nextServerMs,
    minExpectedServerMs: clearGate ? 0 : current.minExpectedServerMs,
    confirmedDigest: clearGate ? undefined : current.confirmedDigest,
  };
}

export function reconcileDayFromCloud(
  localDay: DayData | undefined,
  cloudDay: DayData,
  localDayMeta: DaySyncMeta | undefined,
  cloudUpdatedAtMs: number,
  fromCache: boolean,
): { mergedDay: DayData; nextDayMeta: DaySyncMeta; acceptedAny: boolean } {
  const baseLocal: DayData = localDay || {
    water: 0,
    foods: [],
    takenSupplements: [],
    workouts: [],
  };
  const nextDayMeta: DaySyncMeta = localDayMeta
    ? {
        water: { ...localDayMeta.water },
        foods: { ...localDayMeta.foods },
        takenSupplements: { ...localDayMeta.takenSupplements },
        workouts: { ...localDayMeta.workouts },
      }
    : createEmptyDayMeta();

  let acceptedAny = false;
  const mergedDay: DayData = {
    water: Math.max(0, Math.round(Number(baseLocal.water) || 0)),
    foods: Array.isArray(baseLocal.foods) ? baseLocal.foods : [],
    takenSupplements: Array.isArray(baseLocal.takenSupplements) ? baseLocal.takenSupplements : [],
    workouts: Array.isArray(baseLocal.workouts) ? baseLocal.workouts : [],
  };

  for (const field of DAY_FIELD_KEYS) {
    const cloudVal = normalizeDayFieldValue(cloudDay, field);
    const cloudDigest = computeSyncDigest(cloudVal);
    const fieldMeta = nextDayMeta[field];

    if (shouldAcceptCloudField(fieldMeta, cloudUpdatedAtMs, cloudDigest, fromCache)) {
      if (field === 'water') {
        mergedDay.water = cloudVal as number;
      } else if (field === 'foods') {
        mergedDay.foods = cloudVal as DayData['foods'];
      } else if (field === 'takenSupplements') {
        mergedDay.takenSupplements = cloudVal as string[];
      } else {
        mergedDay.workouts = cloudVal as DayData['workouts'];
      }
      nextDayMeta[field] = recordCloudTimestampAccepted(fieldMeta, cloudUpdatedAtMs, cloudDigest);
      acceptedAny = true;
    }
  }

  return { mergedDay, nextDayMeta, acceptedAny };
}

export function reconcileUserDocFromCloud(
  cloudPatch: Partial<Pick<AppState, UserFieldKey>>,
  localMeta: SyncMetaState,
  cloudUpdatedAtMs: number,
  fromCache: boolean,
): { mergedPatch: Partial<Pick<AppState, UserFieldKey>>; nextUserMeta: SyncMetaState['user']; acceptedAny: boolean } {
  const nextUserMeta: SyncMetaState['user'] = {
    onboardingCompleted: { ...localMeta.user.onboardingCompleted },
    selectedDate: { ...localMeta.user.selectedDate },
    profile: { ...localMeta.user.profile },
    reminder: { ...localMeta.user.reminder },
    fasting: { ...localMeta.user.fasting },
    waterPresets: { ...localMeta.user.waterPresets },
    supplements: { ...localMeta.user.supplements },
  };
  const mergedPatch: Partial<Pick<AppState, UserFieldKey>> = {};
  let acceptedAny = false;

  for (const key of USER_FIELD_KEYS) {
    if (key === 'selectedDate') continue;
    if (!(key in cloudPatch) || cloudPatch[key] === undefined) continue;
    const cloudVal = cloudPatch[key];
    const cloudDigest = computeSyncDigest(cloudVal);
    const fieldMeta = nextUserMeta[key];

    if (shouldAcceptCloudField(fieldMeta, cloudUpdatedAtMs, cloudDigest, fromCache)) {
      (mergedPatch as Record<string, unknown>)[key] = cloudVal;
      nextUserMeta[key] = recordCloudTimestampAccepted(fieldMeta, cloudUpdatedAtMs, cloudDigest);
      acceptedAny = true;
    }
  }

  return { mergedPatch, nextUserMeta, acceptedAny };
}

export function reconcileCollectionFromCloud<K extends CollectionKey>(
  localValue: AppState[K],
  cloudValue: AppState[K],
  localColMeta: SyncFieldMeta | undefined,
  cloudUpdatedAtMs: number,
  fromCache: boolean,
): { mergedValue: AppState[K]; nextMeta: SyncFieldMeta; accepted: boolean } {
  const currentMeta = localColMeta ? { ...localColMeta } : createEmptyFieldMeta();
  const cloudDigest = computeSyncDigest(cloudValue);

  if (shouldAcceptCloudField(currentMeta, cloudUpdatedAtMs, cloudDigest, fromCache)) {
    return {
      mergedValue: cloudValue,
      nextMeta: recordCloudTimestampAccepted(currentMeta, cloudUpdatedAtMs, cloudDigest),
      accepted: true,
    };
  }
  return {
    mergedValue: localValue,
    nextMeta: currentMeta,
    accepted: false,
  };
}

export function readFirestoreTimestampMs(raw: unknown): number {
  if (!raw) return 0;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 0 ? Math.round(raw) : 0;
  }
  if (typeof raw === 'object' && raw !== null) {
    const maybeTs = raw as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof maybeTs.toMillis === 'function') {
      const ms = maybeTs.toMillis();
      return Number.isFinite(ms) && ms > 0 ? Math.round(ms) : 0;
    }
    if (typeof maybeTs.seconds === 'number' && Number.isFinite(maybeTs.seconds)) {
      const ms = maybeTs.seconds * 1000 + Math.round((Number(maybeTs.nanoseconds) || 0) / 1e6);
      return ms > 0 ? Math.round(ms) : 0;
    }
  }
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
  }
  return 0;
}
