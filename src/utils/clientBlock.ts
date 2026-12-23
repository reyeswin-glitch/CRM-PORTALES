import { Client, ClientBlockHistoryEntry, ClientPreferences } from '../types';

export interface ClientBlockInfo {
  isBlocked: boolean;
  blockedAt?: string;
  blockedBy?: string;
  blockedReason?: string;
  lastUnblockedAt?: string;
  lastUnblockedBy?: string;
  historyCount: number;
}

export const isClientBlocked = (client?: Client | null): boolean => {
  return Boolean(client?.preferences?.isBlocked);
};

/**
 * Devuelve el historial completo de bloqueos y desbloqueos (ordenado del más reciente al más antiguo).
 * Si un cliente fue bloqueado antes de existir `blockHistory`, sintetiza el registro inicial a partir de `blockedAt`.
 */
export const getClientBlockHistory = (client?: Client | null): ClientBlockHistoryEntry[] => {
  const prefs = client?.preferences;
  const stored = Array.isArray(prefs?.blockHistory) ? prefs.blockHistory : [];

  if (stored.length > 0) {
    return [...stored].sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  }

  if (prefs?.isBlocked && prefs.blockedAt) {
    const legacyEntry: ClientBlockHistoryEntry = {
      id: `legacy-blk-${prefs.blockedAt}`,
      action: 'blocked',
      at: prefs.blockedAt,
      ...(prefs.blockedBy ? { by: prefs.blockedBy } : {}),
      ...(prefs.blockedReason ? { reason: prefs.blockedReason } : {}),
    };
    return [legacyEntry];
  }

  return [];
};

export const getClientBlockInfo = (client?: Client | null): ClientBlockInfo => {
  const prefs = client?.preferences;
  const history = getClientBlockHistory(client);
  const lastUnblocked = history.find((entry) => entry.action === 'unblocked');

  if (!prefs?.isBlocked) {
    return {
      isBlocked: false,
      lastUnblockedAt: lastUnblocked?.at,
      lastUnblockedBy: lastUnblocked?.by,
      historyCount: history.length,
    };
  }

  return {
    isBlocked: true,
    blockedAt: prefs.blockedAt,
    blockedBy: prefs.blockedBy,
    blockedReason: prefs.blockedReason,
    lastUnblockedAt: lastUnblocked?.at,
    lastUnblockedBy: lastUnblocked?.by,
    historyCount: history.length,
  };
};

export const formatBlockedDateEcuador = (isoStr?: string): string => {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return new Intl.DateTimeFormat('es-EC', {
    timeZone: 'America/Guayaquil',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
};

const DEFAULT_PREFS: ClientPreferences = {
  preferredChannel: 'whatsapp',
  preferredSchedule: 'Mañanas (09:00 - 12:00)',
  productInterests: [],
  commercialConditions: '',
  decisionProfile: 'orientado_calidad',
};

/**
 * Devuelve una copia del cliente con el estado de bloqueo actualizado dentro de `preferences`
 * y agrega el movimiento al historial `blockHistory`, conservando intactos todos los registros históricos.
 */
export const withClientBlockState = (
  client: Client,
  blocked: boolean,
  meta?: { reason?: string; by?: string }
): Client => {
  const nowIso = new Date().toISOString();
  const currentPrefs: ClientPreferences = {
    ...DEFAULT_PREFS,
    ...(client.preferences || {}),
  };

  // Preservar historial previo (incluyendo el bloqueo inicial si existía antes del historial)
  const existingHistory = getClientBlockHistory(client);
  const trimmedReason = meta?.reason?.trim();
  const trimmedBy = meta?.by?.trim();

  const newEntry: ClientBlockHistoryEntry = {
    id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action: blocked ? 'blocked' : 'unblocked',
    at: nowIso,
    ...(trimmedBy ? { by: trimmedBy } : {}),
    ...(trimmedReason ? { reason: trimmedReason } : {}),
  };

  // Guardar ordenado del más reciente al más antiguo, evitando valores undefined para Firestore
  currentPrefs.blockHistory = [newEntry, ...existingHistory].map((entry) => ({
    id: entry.id,
    action: entry.action,
    at: entry.at,
    ...(entry.by ? { by: entry.by } : {}),
    ...(entry.reason ? { reason: entry.reason } : {}),
  }));

  if (blocked) {
    currentPrefs.isBlocked = true;
    currentPrefs.blockedAt = nowIso;
    if (trimmedReason) {
      currentPrefs.blockedReason = trimmedReason;
    } else {
      delete currentPrefs.blockedReason;
    }
    if (trimmedBy) {
      currentPrefs.blockedBy = trimmedBy;
    } else {
      delete currentPrefs.blockedBy;
    }
  } else {
    delete currentPrefs.isBlocked;
    delete currentPrefs.blockedAt;
    delete currentPrefs.blockedBy;
    delete currentPrefs.blockedReason;
  }

  return {
    ...client,
    preferences: currentPrefs,
    updatedAt: nowIso,
  };
};
