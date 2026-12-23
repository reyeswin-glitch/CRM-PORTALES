import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { collection, onSnapshot, doc, setDoc, deleteDoc } from 'firebase/firestore';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { auth, db, testFirestoreConnection, handleFirestoreError, OperationType } from './firebase';
import { resolveClientPhoto } from './utils/clientLogos';
import { resolveSellerAvatar } from './utils/sellerAvatars';
import { isAuthorizedLoginEmail } from './utils/authConfig';
import { LoginScreen } from './components/LoginScreen';
import { 
  INITIAL_SELLERS, 
  INITIAL_CLIENTS, 
  INITIAL_PRODUCTION_LOGS, 
  INITIAL_CALENDAR_EVENTS, 
  INITIAL_WHATSAPP_CONFIG,
  INITIAL_IMPORTACIONES,
  SYNTHETIC_DEMO_LOG_IDS
} from './data/initialData';
import { 
  Seller, 
  Client, 
  DailyProductionLog, 
  CalendarEvent, 
  WhatsAppAlertConfig, 
  SellerId, 
  ClientStage,
  CompanyFilter,
  DealerCompany,
  ClientPurchase,
  ImportacionItem,
  ImportacionRepuestoItem,
  NavigationTab
} from './types';
import { Header } from './components/Header';
import { AlertBanner17 } from './components/AlertBanner17';
import { DashboardMetrics } from './components/DashboardMetrics';
import { SecurityPasswordModal } from './components/SecurityPasswordModal';
import { DeleteApprovalModal } from './components/DeleteApprovalModal';
import { BlockedClientAlertModal } from './components/BlockedClientModal';
import { isClientBlocked, withClientBlockState } from './utils/clientBlock';
// Lazy-loaded secondary views & modals to ensure the primary dashboard renders instantaneously (<100ms)
const DailyProductionReport = React.lazy(() => import('./components/DailyProductionReport').then((m) => ({ default: m.DailyProductionReport })));
const ClientsPipeline = React.lazy(() => import('./components/ClientsPipeline').then((m) => ({ default: m.ClientsPipeline })));
const ImportacionesView = React.lazy(() => import('./components/ImportacionesView').then((m) => ({ default: m.ImportacionesView })));
const CalendarView = React.lazy(() => import('./components/CalendarView').then((m) => ({ default: m.CalendarView })));
const MonthlyQuotaComparison = React.lazy(() => import('./components/MonthlyQuotaComparison').then((m) => ({ default: m.MonthlyQuotaComparison })));
const WeeklySummaryView = React.lazy(() => import('./components/WeeklySummaryView').then((m) => ({ default: m.WeeklySummaryView })));
const LogProductionModal = React.lazy(() => import('./components/LogProductionModal').then((m) => ({ default: m.LogProductionModal })));
const WhatsAppAlertModal = React.lazy(() => import('./components/WhatsAppAlertModal').then((m) => ({ default: m.WhatsAppAlertModal })));
const SimulationAlertNotification = React.lazy(() => import('./components/SimulationAlertNotification').then((m) => ({ default: m.SimulationAlertNotification })));
const ChangeAvatarModal = React.lazy(() => import('./components/ChangeAvatarModal').then((m) => ({ default: m.ChangeAvatarModal })));
const MonthHistoryModal = React.lazy(() => import('./components/MonthHistoryModal').then((m) => ({ default: m.MonthHistoryModal })));
import { playAlertSound, getRepStatusToday, getEcuadorDateTime, getEcuadorDateString } from './utils/whatsapp';
import { getCurrentMonthString } from './utils/calendar';

// Normaliza registros históricos de reagendamiento (incluye recuperación del 1er reagendamiento de GSV1131 previo al control dual)
function normalizeImportacionReagendamientos(imp: ImportacionItem): {
  normalized: ImportacionItem;
  needsPersist: boolean;
} {
  if (!imp.items || imp.items.length === 0) {
    return { normalized: imp, needsPersist: false };
  }

  let changed = false;
  const isGsv1131 = (imp.placa || '').trim().toUpperCase() === 'GSV1131';

  // En GSV1131, el ítem hermano (95720D3000ABP) conservó los datos exactos del 1er reagendamiento conjunto del 2026-11-16
  const gsvFirstReagItem = isGsv1131
    ? imp.items.find((it) => it.nuevaFechaEntrega === '2026-11-17' && it.accionEjecutada)
    : undefined;

  const updatedItems = imp.items.map((it) => {
    // Caso específico GSV1131 (rep-1794522065416-0 / 85740G5000WK): reagendado 1ra vez al 2026-11-17 y 2da vez hoy al 2026-11-30
    // Recupera también la fotografía del correo del 1er reagendamiento desde el ítem hermano del mismo envío conjunto del 2026-11-16
    if (
      isGsv1131 &&
      it.nuevaFechaEntrega === '2026-11-30' &&
      (!it.segundaFechaReagendada || !it.primeraAccionFotoCorreo)
    ) {
      changed = true;
      const primeraFecha = it.primeraFechaReagendada || gsvFirstReagItem?.nuevaFechaEntrega || '2026-11-17';
      const primeraAccion =
        it.primeraAccionEjecutada || gsvFirstReagItem?.accionEjecutada || 'se informó al seguro el retraso de la importación';
      const primeraAt = it.primeraAccionEjecutadaAt || gsvFirstReagItem?.accionEjecutadaAt || '2026-11-16T20:50:59.367Z';
      const primeraPor = it.primeraAccionEjecutadaPor || gsvFirstReagItem?.accionEjecutadaPor || imp.sellerName || 'Juan Carranza';
      const primeraFoto = it.primeraAccionFotoCorreo || gsvFirstReagItem?.accionFotoCorreo;
      const primeraFotoNombre =
        it.primeraAccionFotoCorreoNombre ||
        gsvFirstReagItem?.accionFotoCorreoNombre ||
        'Captura de pantalla 2026-11-16 154940.png';

      return {
        ...it,
        primeraFechaReagendada: primeraFecha,
        primeraAccionEjecutada: primeraAccion,
        primeraAccionEjecutadaAt: primeraAt,
        primeraAccionEjecutadaPor: primeraPor,
        ...(primeraFoto ? { primeraAccionFotoCorreo: primeraFoto } : {}),
        ...(primeraFoto ? { primeraAccionFotoCorreoNombre: primeraFotoNombre } : {}),
        segundaFechaReagendada: it.segundaFechaReagendada || it.nuevaFechaEntrega,
        ...(it.segundaAccionEjecutada || it.accionEjecutada
          ? { segundaAccionEjecutada: it.segundaAccionEjecutada || it.accionEjecutada }
          : {}),
        ...(it.segundaAccionEjecutadaAt || it.accionEjecutadaAt
          ? { segundaAccionEjecutadaAt: it.segundaAccionEjecutadaAt || it.accionEjecutadaAt }
          : {}),
        ...(it.segundaAccionEjecutadaPor || it.accionEjecutadaPor
          ? { segundaAccionEjecutadaPor: it.segundaAccionEjecutadaPor || it.accionEjecutadaPor }
          : {}),
        ...(it.segundaAccionFotoCorreo || it.accionFotoCorreo
          ? { segundaAccionFotoCorreo: it.segundaAccionFotoCorreo || it.accionFotoCorreo }
          : {}),
        ...(it.segundaAccionFotoCorreoNombre || it.accionFotoCorreoNombre
          ? { segundaAccionFotoCorreoNombre: it.segundaAccionFotoCorreoNombre || it.accionFotoCorreoNombre }
          : {}),
        reagendamientoCount: 2,
      };
    }

    // Backfill para ítems reagendados previamente sin campos explícitos de 1er registro y foto
    if (
      it.nuevaFechaEntrega &&
      it.accionEjecutada &&
      (!it.primeraFechaReagendada || (!it.segundaFechaReagendada && it.accionFotoCorreo && !it.primeraAccionFotoCorreo))
    ) {
      changed = true;
      return {
        ...it,
        primeraFechaReagendada: it.primeraFechaReagendada || it.nuevaFechaEntrega,
        primeraAccionEjecutada: it.primeraAccionEjecutada || it.accionEjecutada,
        ...(it.primeraAccionEjecutadaAt || it.accionEjecutadaAt
          ? { primeraAccionEjecutadaAt: it.primeraAccionEjecutadaAt || it.accionEjecutadaAt }
          : {}),
        ...(it.primeraAccionEjecutadaPor || it.accionEjecutadaPor
          ? { primeraAccionEjecutadaPor: it.primeraAccionEjecutadaPor || it.accionEjecutadaPor }
          : {}),
        ...(!it.segundaFechaReagendada && (it.primeraAccionFotoCorreo || it.accionFotoCorreo)
          ? {
              primeraAccionFotoCorreo: it.primeraAccionFotoCorreo || it.accionFotoCorreo,
              ...(it.primeraAccionFotoCorreoNombre || it.accionFotoCorreoNombre
                ? { primeraAccionFotoCorreoNombre: it.primeraAccionFotoCorreoNombre || it.accionFotoCorreoNombre }
                : {}),
            }
          : {}),
        reagendamientoCount: it.reagendamientoCount ?? (it.segundaFechaReagendada ? 2 : 1),
      };
    }

    return it;
  });

  if (!changed) {
    return { normalized: imp, needsPersist: false };
  }

  return {
    normalized: {
      ...imp,
      items: updatedItems,
    },
    needsPersist: true,
  };
}

function isPurgedHistoricalMonth(dateStr?: string): boolean {
  return typeof dateStr === 'string' && (dateStr.startsWith('2026-08') || dateStr.startsWith('2026-09'));
}

function isPurgedHistoricalLog(entry: { id?: string; date?: string } | null | undefined): boolean {
  if (!entry) return false;
  if (isPurgedHistoricalMonth(entry.date)) return true;
  if (typeof entry.id === 'string' && (entry.id.startsWith('log-hist-ago-') || entry.id.startsWith('log-hist-sep-'))) {
    return true;
  }
  return false;
}

export default function App() {
  // Load state with localStorage persistence or fallback to rich initial data
  const [sellers, setSellers] = useState<Seller[]>(() => {
    try {
      const saved = localStorage.getItem('ventassync_v5_sellers');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((s: any) => ({
            ...s,
            avatar: resolveSellerAvatar(s),
            dealerCompany: s.dealerCompany || (s.id === 'rodolfo' ? 'Lanzoty' : 'Surmotor'),
          }));
        }
      }
      return INITIAL_SELLERS;
    } catch {
      return INITIAL_SELLERS;
    }
  });

  const [clients, setClients] = useState<Client[]>(() => {
    try {
      const saved = localStorage.getItem('ventassync_v5_clients');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const hasZurich = parsed.some(
            (c: any) => c?.company?.toLowerCase() === 'zurich' || c?.name?.toLowerCase() === 'zurich'
          );
          let list = parsed;
          if (!hasZurich) {
            const zurich = INITIAL_CLIENTS.find((c) => c.company === 'Zurich');
            if (zurich) {
              list = [...parsed, zurich];
            }
          }
          return list.map((c: any) => ({
            ...c,
            name: c?.name || c?.company || 'Cliente',
            company: c?.company || c?.name || 'Cliente',
            photo: resolveClientPhoto(c),
            ...(Array.isArray(c?.purchaseHistory)
              ? {
                  purchaseHistory: c.purchaseHistory.filter(
                    (p: any) => !isPurgedHistoricalMonth(p?.date)
                  ),
                }
              : {}),
          }));
        }
      }
      return INITIAL_CLIENTS;
    } catch {
      return INITIAL_CLIENTS;
    }
  });

  const [logs, setLogs] = useState<DailyProductionLog[]>(() => {
    try {
      const deletedRaw = localStorage.getItem('ventassync_v5_deleted_logs');
      const deletedParsed = deletedRaw ? JSON.parse(deletedRaw) : [];
      const deletedIds = new Set<string>(Array.isArray(deletedParsed) ? deletedParsed : []);
      const alreadySeeded = localStorage.getItem('ventassync_v5_logs_seeded') === 'true';
      const saved = localStorage.getItem('ventassync_v5_logs');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const cleanParsed = parsed.filter(
            (p: any) => p && !SYNTHETIC_DEMO_LOG_IDS.has(p.id) && !deletedIds.has(p.id) && !isPurgedHistoricalLog(p)
          );
          if (cleanParsed.length > 0 || alreadySeeded) {
            if (alreadySeeded) return cleanParsed;
            const existingIds = new Set(cleanParsed.map((p: any) => p.id));
            const missingHist = INITIAL_PRODUCTION_LOGS.filter(
              (h) => !existingIds.has(h.id) && !SYNTHETIC_DEMO_LOG_IDS.has(h.id) && !deletedIds.has(h.id) && !isPurgedHistoricalLog(h)
            );
            return [...cleanParsed, ...missingHist];
          }
        }
      }
      return INITIAL_PRODUCTION_LOGS.filter((h) => !deletedIds.has(h.id) && !isPurgedHistoricalLog(h));
    } catch {
      return INITIAL_PRODUCTION_LOGS;
    }
  });

  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>(() => {
    try {
      const saved = localStorage.getItem('ventassync_v5_events');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return INITIAL_CALENDAR_EVENTS;
    } catch {
      return INITIAL_CALENDAR_EVENTS;
    }
  });

  const [whatsAppConfig, setWhatsAppConfig] = useState<WhatsAppAlertConfig>(() => {
    try {
      const saved = localStorage.getItem('ventassync_v5_waconfig');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return { ...INITIAL_WHATSAPP_CONFIG, ...parsed };
        }
      }
      return INITIAL_WHATSAPP_CONFIG;
    } catch {
      return INITIAL_WHATSAPP_CONFIG;
    }
  });

  // Active Month (defaults to current month YYYY-MM; resets to 0 on 1st of month)
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthString());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [isMonthHistoryModalOpen, setIsMonthHistoryModalOpen] = useState(false);

  const handleSelectDate = (date: string | null) => {
    setSelectedDate(date);
    if (date && date.length >= 7) {
      setSelectedMonth(date.substring(0, 7));
    }
  };

  // Importaciones state (with localStorage caching and Firestore cloud sync)
  const [importaciones, setImportaciones] = useState<ImportacionItem[]>(() => {
    try {
      const saved = localStorage.getItem('ventassync_v5_importaciones');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((imp) => normalizeImportacionReagendamientos(imp).normalized);
        }
      }
      return [];
    } catch {
      return [];
    }
  });

  // Navigation & selection
  const [activeTab, setActiveTab] = useState<NavigationTab>('metrics');
  const [selectedCompany, setSelectedCompany] = useState<CompanyFilter>('all');
  const [selectedSellerId, setSelectedSellerId] = useState<SellerId | 'all'>('all');

  // Modals state
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [modalSellerId, setModalSellerId] = useState<string | undefined>(undefined);
  const [modalClientId, setModalClientId] = useState<string | undefined>(undefined);
  const [preAuthorizedBlockedClientId, setPreAuthorizedBlockedClientId] = useState<string | undefined>(undefined);
  const [blockedClientAlert, setBlockedClientAlert] = useState<{
    client: Client;
    operationLabel: string;
    onAuthorized: () => void;
  } | null>(null);

  const [isAlertModalOpen, setIsAlertModalOpen] = useState(false);
  const [isSimulationOpen, setIsSimulationOpen] = useState(false);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [avatarModalSellerId, setAvatarModalSellerId] = useState<SellerId | undefined>(undefined);

  const [approvalToDelete, setApprovalToDelete] = useState<DailyProductionLog | null>(null);

  // Modal global de autorización por contraseña de seguridad para cualquier cambio en la app
  const [securityPrompt, setSecurityPrompt] = useState<{
    title: string;
    description: string;
    onResolve: (authorized: boolean) => void;
  } | null>(null);

  const requestSecurityAuth = (title: string, description: string): Promise<boolean> => {
    return new Promise((resolve) => {
      setSecurityPrompt({
        title,
        description,
        onResolve: (authorized: boolean) => {
          setSecurityPrompt(null);
          resolve(authorized);
        },
      });
    });
  };

  // Sync to localStorage safely
  useEffect(() => {
    try {
      localStorage.setItem('ventassync_v5_sellers', JSON.stringify(sellers));
    } catch {
      // Ignored: fallback to memory state in restricted storage contexts
    }
  }, [sellers]);

  useEffect(() => {
    try {
      localStorage.setItem('ventassync_v5_clients', JSON.stringify(clients));
    } catch {
      // Ignored: fallback to memory state in restricted storage contexts
    }
  }, [clients]);

  useEffect(() => {
    try {
      localStorage.setItem('ventassync_v5_logs', JSON.stringify(logs));
    } catch {
      // Ignored: fallback to memory state in restricted storage contexts
    }
  }, [logs]);

  useEffect(() => {
    try {
      localStorage.setItem('ventassync_v5_events', JSON.stringify(calendarEvents));
    } catch {
      // Ignored: fallback to memory state in restricted storage contexts
    }
  }, [calendarEvents]);

  useEffect(() => {
    try {
      localStorage.setItem('ventassync_v5_waconfig', JSON.stringify(whatsAppConfig));
    } catch {
      // Ignored: fallback to memory state in restricted storage contexts
    }
  }, [whatsAppConfig]);

  useEffect(() => {
    try {
      localStorage.setItem('ventassync_v5_importaciones', JSON.stringify(importaciones));
    } catch {
      // Ignored: fallback to memory state in restricted storage contexts
    }
  }, [importaciones]);

  // Firebase Authentication Gate (strict allowlist + verified email)
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [, setAuthRefreshTick] = useState(0);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (user && !isAuthorizedLoginEmail(user.email)) {
        setAuthError(
          'Acceso denegado: este correo electrónico no está autorizado para ingresar a la aplicación.'
        );
        setAuthUser(null);
        setAuthReady(true);
        try {
          await signOut(auth);
        } catch {
          // Ignored
        }
        return;
      }
      setAuthError(null);
      setAuthUser(user);
      setAuthReady(true);
    });
    return () => unsubscribeAuth();
  }, []);

  const isAuthAuthorized = Boolean(
    authReady &&
      authUser &&
      isAuthorizedLoginEmail(authUser.email) &&
      (authUser.emailVerified || auth.currentUser?.emailVerified)
  );

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignored
    }
  };

  // Real-time Firestore Cloud Synchronization across all devices
  const [isCloudConnected, setIsCloudConnected] = useState(false);

  useEffect(() => {
    if (!isAuthAuthorized) {
      setIsCloudConnected(false);
      return;
    }

    testFirestoreConnection();

    // Listen for live sales across all devices
    const unsubscribeLogs = onSnapshot(
      collection(db, 'logs'),
      (snapshot) => {
        setIsCloudConnected(true);
        if (!snapshot.empty) {
          try {
            localStorage.setItem('ventassync_v5_logs_seeded', 'true');
          } catch {
            // Ignored
          }
          const cloudLogs: DailyProductionLog[] = [];
          snapshot.forEach((docSnap) => {
            const rawLog = docSnap.data() as DailyProductionLog;
            if (isPurgedHistoricalLog({ id: docSnap.id, date: rawLog?.date })) {
              deleteDoc(doc(db, 'logs', docSnap.id)).catch((err) =>
                handleFirestoreError(err, OperationType.DELETE, `logs/${docSnap.id}`)
              );
              return;
            }
            if (!SYNTHETIC_DEMO_LOG_IDS.has(docSnap.id)) {
              cloudLogs.push(rawLog);
            }
          });
          // Sort by registeredAt or date+time descending
          cloudLogs.sort((a, b) => ((b.date || '') + (b.time || '')).localeCompare((a.date || '') + (a.time || '')));
          setLogs(cloudLogs);
        } else {
          let alreadySeeded = false;
          try {
            alreadySeeded = localStorage.getItem('ventassync_v5_logs_seeded') === 'true';
          } catch {
            alreadySeeded = false;
          }
          if (alreadySeeded) {
            setLogs([]);
          } else {
            // Seed baseline logs to cloud if completely fresh
            INITIAL_PRODUCTION_LOGS.forEach((initLog) => {
              setDoc(doc(db, 'logs', initLog.id), initLog).catch((err) =>
                handleFirestoreError(err, OperationType.WRITE, `logs/${initLog.id}`)
              );
            });
          }
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'logs');
      }
    );

    // Listen for live clients across all 3 sellers and all devices in real-time
    const unsubscribeClients = onSnapshot(
      collection(db, 'clients'),
      (snapshot) => {
        setIsCloudConnected(true);
        if (!snapshot.empty) {
          const cloudClients: Client[] = [];
          snapshot.forEach((docSnap) => {
            const rawData = docSnap.data() as Client;
            const photoUrl = resolveClientPhoto(rawData);
            const hasPurgedHistoricalPurchase =
              Array.isArray(rawData.purchaseHistory) &&
              rawData.purchaseHistory.some((p) => isPurgedHistoricalMonth(p?.date));
            const cleanedPurchaseHistory = hasPurgedHistoricalPurchase
              ? rawData.purchaseHistory!.filter((p) => !isPurgedHistoricalMonth(p?.date))
              : rawData.purchaseHistory;

            const migratedClient: Client = {
              ...rawData,
              name: rawData.name || rawData.company || 'Cliente',
              company: rawData.company || rawData.name || 'Cliente',
              photo: photoUrl,
              ...(cleanedPurchaseHistory !== undefined ? { purchaseHistory: cleanedPurchaseHistory } : {}),
            };
            cloudClients.push(migratedClient);

            if (hasPurgedHistoricalPurchase && cleanedPurchaseHistory) {
              setDoc(
                doc(db, 'clients', docSnap.id),
                { purchaseHistory: cleanedPurchaseHistory },
                { merge: true }
              ).catch((err) =>
                handleFirestoreError(err, OperationType.WRITE, `clients/${docSnap.id}`)
              );
            }
          });

          // Sync any baseline client (e.g. cli-13 Seguros Equinoccial) if not yet in cloud
          INITIAL_CLIENTS.forEach((initCli) => {
            if (!cloudClients.some((c) => c.id === initCli.id)) {
              cloudClients.push(initCli);
              setDoc(doc(db, 'clients', initCli.id), initCli).catch((err) =>
                handleFirestoreError(err, OperationType.WRITE, `clients/${initCli.id}`)
              );
            }
          });

          setClients(cloudClients);
        } else {
          // Seed baseline clients with designated photos to cloud
          INITIAL_CLIENTS.forEach((initCli) => {
            setDoc(doc(db, 'clients', initCli.id), initCli).catch((err) =>
              handleFirestoreError(err, OperationType.WRITE, `clients/${initCli.id}`)
            );
          });
          setClients(INITIAL_CLIENTS);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'clients');
      }
    );

    // Listen for live sellers across all devices in real-time (photos, phone, targets)
    const unsubscribeSellers = onSnapshot(
      collection(db, 'sellers'),
      (snapshot) => {
        setIsCloudConnected(true);
        if (!snapshot.empty) {
          const cloudSellersMap = new Map<string, Partial<Seller>>();
          snapshot.forEach((docSnap) => {
            cloudSellersMap.set(docSnap.id, docSnap.data() as Partial<Seller>);
          });

          setSellers((prev) =>
            prev.map((s) => {
              const cloudSeller = cloudSellersMap.get(s.id);
              if (cloudSeller) {
                return {
                  ...s,
                  ...cloudSeller,
                  avatar: resolveSellerAvatar({
                    id: s.id,
                    name: cloudSeller.name || s.name,
                    avatar: cloudSeller.avatar || s.avatar,
                  }),
                  phone: cloudSeller.phone || s.phone,
                  whatsappNumber: cloudSeller.whatsappNumber || s.whatsappNumber,
                  dealerCompany: cloudSeller.dealerCompany || s.dealerCompany,
                };
              }
              return s;
            })
          );
        } else {
          // Seed baseline sellers to cloud if collection is empty
          sellers.forEach((initSeller) => {
            setDoc(doc(db, 'sellers', initSeller.id), initSeller).catch((err) =>
              handleFirestoreError(err, OperationType.WRITE, `sellers/${initSeller.id}`)
            );
          });
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'sellers');
      }
    );

    // Auto-migration: If this browser has local custom uploaded avatars (base64 or custom URLs),
    // sync them immediately to Firestore so other devices (home PC, office PC, mobile) receive them!
    sellers.forEach((localSeller) => {
      if (localSeller.avatar && localSeller.avatar.startsWith('data:image')) {
        setDoc(doc(db, 'sellers', localSeller.id), localSeller, { merge: true }).catch(() => {});
      }
    });

    // Listen for live importaciones across all devices in real-time
    const unsubscribeImportaciones = onSnapshot(
      collection(db, 'importaciones'),
      (snapshot) => {
        setIsCloudConnected(true);
        const cloudImports: ImportacionItem[] = [];
        snapshot.forEach((docSnap) => {
          const rawImport = docSnap.data() as ImportacionItem;
          const { normalized, needsPersist } = normalizeImportacionReagendamientos(rawImport);
          cloudImports.push(normalized);
          if (needsPersist) {
            setDoc(doc(db, 'importaciones', normalized.id), normalized, { merge: true }).catch((err) =>
              handleFirestoreError(err, OperationType.WRITE, `importaciones/${normalized.id}`)
            );
          }
        });
        setImportaciones(cloudImports);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'importaciones');
      }
    );

    return () => {
      unsubscribeLogs();
      unsubscribeClients();
      unsubscribeSellers();
      unsubscribeImportaciones();
    };
  }, [isAuthAuthorized]);

  // Protección activa: la aplicación no permite vaciar ni eliminar sus datos globales

  // Monitor 17:00 arrival in real-time in Ecuador (America/Guayaquil UTC-5)
  useEffect(() => {
    const check17Interval = setInterval(() => {
      const ecNow = getEcuadorDateTime();
      const todayStr = ecNow.dateStr;

      // If current hour is 17 and hasn't triggered today in Ecuador
      if (
        ecNow.hours === (whatsAppConfig.targetHour || 17) &&
        whatsAppConfig.lastTriggeredDate !== todayStr &&
        whatsAppConfig.autoCheckEnabled &&
        ecNow.isWorkday
      ) {
        playAlertSound();
        setIsSimulationOpen(true);
        setWhatsAppConfig((prev) => ({
          ...prev,
          lastTriggeredDate: todayStr,
        }));
      }
    }, 15000);

    return () => clearInterval(check17Interval);
  }, [whatsAppConfig]);

  // Count pending reps for 17:00 in Ecuador
  const ecNow = getEcuadorDateTime();
  const todayStr = ecNow.dateStr;
  const pendingCount = sellers.filter((s) => {
    const st = getRepStatusToday(s, logs, todayStr, ecNow);
    return !st.hasReportedToday;
  }).length;

  // Handlers
  const handleOpenLogModal = (sellerId?: string, clientId?: string) => {
    if (clientId) {
      const targetClient = clients.find((c) => c.id === clientId);
      if (targetClient && isClientBlocked(targetClient)) {
        setBlockedClientAlert({
          client: targetClient,
          operationLabel: 'registrar una venta / cotización aprobada',
          onAuthorized: () => {
            setModalSellerId(sellerId);
            setModalClientId(clientId);
            setPreAuthorizedBlockedClientId(clientId);
            setIsLogModalOpen(true);
          },
        });
        return;
      }
    }
    setModalSellerId(sellerId);
    setModalClientId(clientId);
    setPreAuthorizedBlockedClientId(undefined);
    setIsLogModalOpen(true);
  };

  const handleSaveProduction = async (newLog: DailyProductionLog, newEvent?: CalendarEvent): Promise<boolean> => {
    // 1. Optimistic local update
    setLogs((prev) => [newLog, ...prev]);

    // 2. Persist to Firestore in real-time across all devices
    try {
      await setDoc(doc(db, 'logs', newLog.id), newLog);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `logs/${newLog.id}`);
    }

    // 3. If new calendar event was generated, auto-sync it
    if (newEvent) {
      setCalendarEvents((prev) => [newEvent, ...prev]);
    }

    // 3. Update client last interaction date, stage, and purchase history if financial sale
    let updatedClientToSave: Client | undefined;
    setClients((prev) =>
      prev.map((c) => {
        if (c.id === newLog.clientId) {
          const updated: Client = { 
            ...c, 
            lastInteractionDate: newLog.date,
            updatedAt: new Date().toISOString(),
            lastUpdatedBySellerId: newLog.sellerId,
          };
          if (newLog.activityType === 'venta_cerrada' || newLog.activityType === 'cotizacion_aprobada') {
            updated.stage = 'cerrado_ganado';
            updated.probability = 100;
          }
          if (newLog.nextFollowUpDate) {
            updated.nextFollowUpDate = newLog.nextFollowUpDate;
          }
          if (newLog.amount > 0) {
            const sellerObj = sellers.find((s) => s.id === newLog.sellerId);
            const newPurchase: ClientPurchase = {
              id: `pur-log-${newLog.id}`,
              date: newLog.date,
              amount: newLog.amount,
              productService: newLog.productService || 'Venta de producción diaria',
              sellerId: newLog.sellerId,
              sellerName: sellerObj?.name || newLog.sellerId,
              status: 'completado',
              invoiceOrRefNumber: `LOG-${newLog.id.slice(-6)}`,
              notes: newLog.notes || 'Registro de producción diaria',
            };
            updated.purchaseHistory = [newPurchase, ...(c.purchaseHistory || [])];
          }
          updatedClientToSave = updated;
          return updated;
        }
        return c;
      })
    );

    if (updatedClientToSave) {
      try {
        await setDoc(doc(db, 'clients', newLog.clientId), updatedClientToSave);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `clients/${newLog.clientId}`);
      }
    }
    return true;
  };

  const handleConfirmDeleteApproval = async (supervisorCode: string): Promise<void> => {
    if (supervisorCode.trim() !== '2222') {
      throw new Error('Contraseña de supervisor incorrecta. La aprobación no fue eliminada.');
    }

    const target = approvalToDelete;
    if (!target) return;

    // Registrar ID eliminado localmente y marcar colección como inicializada para evitar re-siembra automática
    try {
      const deletedRaw = localStorage.getItem('ventassync_v5_deleted_logs');
      const deletedList: string[] = deletedRaw ? JSON.parse(deletedRaw) : [];
      if (!deletedList.includes(target.id)) {
        deletedList.push(target.id);
      }
      localStorage.setItem('ventassync_v5_deleted_logs', JSON.stringify(deletedList));
      localStorage.setItem('ventassync_v5_logs_seeded', 'true');
    } catch {
      // Ignored
    }

    // 1. Optimistic local removal
    setLogs((prev) => prev.filter((l) => l.id !== target.id));

    // 2. Delete from Firestore logs collection
    try {
      await deleteDoc(doc(db, 'logs', target.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `logs/${target.id}`);
    }

    // 3. Remove synced purchase entry (pur-log-{id}) from client if present
    const linkedPurchaseId = `pur-log-${target.id}`;
    const clientsToUpdate: Client[] = [];
    setClients((prev) =>
      prev.map((c) => {
        const hasLinkedPurchase = (c.purchaseHistory || []).some((p) => p.id === linkedPurchaseId);
        if (!hasLinkedPurchase) return c;
        const updatedClient: Client = {
          ...c,
          purchaseHistory: (c.purchaseHistory || []).filter((p) => p.id !== linkedPurchaseId),
          updatedAt: new Date().toISOString(),
        };
        clientsToUpdate.push(updatedClient);
        return updatedClient;
      })
    );

    for (const updatedClient of clientsToUpdate) {
      try {
        await setDoc(doc(db, 'clients', updatedClient.id), updatedClient);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `clients/${updatedClient.id}`);
      }
    }

    setApprovalToDelete(null);
  };

  const handleUpdateClient = async (
    updatedClient: Client,
    options?: { skipAuth?: boolean }
  ): Promise<boolean> => {
    if (!options?.skipAuth) {
      const authorized = await requestSecurityAuth(
        'Autorizar Cambio en Cliente',
        'Ingresa la contraseña de seguridad para guardar cambios en la ficha de este cliente.'
      );
      if (!authorized) return false;
    }

    setClients((prev) => prev.map((c) => (c.id === updatedClient.id ? updatedClient : c)));
    try {
      await setDoc(doc(db, 'clients', updatedClient.id), updatedClient);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `clients/${updatedClient.id}`);
    }
    return true;
  };

  const handleUpdateClientStage = async (clientId: string, newStage: ClientStage): Promise<boolean> => {
    const authorized = await requestSecurityAuth(
      'Autorizar Cambio de Etapa',
      'Ingresa la contraseña de seguridad para modificar la etapa del cliente.'
    );
    if (!authorized) return false;

    let clientToSave: Client | undefined;
    setClients((prev) =>
      prev.map((c) => {
        if (c.id === clientId) {
          clientToSave = { 
            ...c, 
            stage: newStage, 
            probability: newStage === 'cerrado_ganado' ? 100 : newStage === 'negociacion' ? 80 : c.probability,
            updatedAt: new Date().toISOString() 
          };
          return clientToSave;
        }
        return c;
      })
    );
    if (clientToSave) {
      try {
        await setDoc(doc(db, 'clients', clientId), clientToSave);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `clients/${clientId}`);
      }
    }
    return true;
  };

  const handleAddNewClient = async (newClient: Client): Promise<boolean> => {
    setClients((prev) => [newClient, ...prev]);
    try {
      await setDoc(doc(db, 'clients', newClient.id), newClient);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `clients/${newClient.id}`);
    }
    return true;
  };

  const handleDeleteClient = async (clientId: string): Promise<boolean> => {
    const authorized = await requestSecurityAuth(
      'Autorizar Eliminación de Cliente',
      'Ingresa la contraseña de seguridad para eliminar este cliente del directorio CRM.'
    );
    if (!authorized) return false;

    setClients((prev) => prev.filter((c) => c.id !== clientId));
    try {
      await deleteDoc(doc(db, 'clients', clientId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `clients/${clientId}`);
    }
    return true;
  };

  const handleToggleClientBlock = async (
    clientId: string,
    shouldBlock: boolean,
    reason: string,
    adminCode: string
  ): Promise<boolean> => {
    if (adminCode.trim() !== '2222') {
      throw new Error('Contraseña de ADMINISTRADOR incorrecta. No se realizó ningún cambio.');
    }

    const existingClient = clients.find((c) => c.id === clientId);
    if (!existingClient) return false;

    const actorName = authUser?.displayName || authUser?.email || 'Administrador';
    const updatedClient = withClientBlockState(existingClient, shouldBlock, {
      reason,
      by: actorName,
    });

    setClients((prev) => prev.map((c) => (c.id === clientId ? updatedClient : c)));
    try {
      await setDoc(doc(db, 'clients', clientId), updatedClient);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `clients/${clientId}`);
    }
    return true;
  };

  const handleAddCalendarEvent = async (newEvent: CalendarEvent): Promise<boolean> => {
    setCalendarEvents((prev) => [newEvent, ...prev]);
    return true;
  };

  const handleToggleEventStatus = async (eventId: string): Promise<boolean> => {
    const authorized = await requestSecurityAuth(
      'Autorizar Cambio de Estado',
      'Ingresa la contraseña de seguridad para modificar el estado de este evento.'
    );
    if (!authorized) return false;

    setCalendarEvents((prev) =>
      prev.map((evt) =>
        evt.id === eventId
          ? {
              ...evt,
              status: evt.status === 'completado' ? 'programado' : 'completado',
            }
          : evt
      )
    );
    return true;
  };

  const handleUpdateWhatsAppConfig = async (newConfig: WhatsAppAlertConfig): Promise<boolean> => {
    const authorized = await requestSecurityAuth(
      'Autorizar Configuración de Alertas',
      'Ingresa la contraseña de seguridad para guardar los cambios en las alertas de WhatsApp.'
    );
    if (!authorized) return false;

    setWhatsAppConfig(newConfig);
    return true;
  };

  const handleUpdateSellerPhone = async (sellerId: string, newPhone: string): Promise<boolean> => {
    const authorized = await requestSecurityAuth(
      'Autorizar Cambio de Teléfono',
      'Ingresa la contraseña de seguridad para actualizar el número de contacto del asesor.'
    );
    if (!authorized) return false;

    setSellers((prev) =>
      prev.map((s) => (s.id === sellerId ? { ...s, phone: newPhone, whatsappNumber: newPhone } : s))
    );
    try {
      await setDoc(doc(db, 'sellers', sellerId), {
        phone: newPhone,
        whatsappNumber: newPhone,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `sellers/${sellerId}`);
    }
    return true;
  };

  const handleSaveWhatsAppSettings = async (
    newConfig: WhatsAppAlertConfig,
    updatedPhones: Record<string, string>
  ): Promise<boolean> => {
    const authorized = await requestSecurityAuth(
      'Autorizar Configuración WhatsApp',
      'Ingresa la contraseña de seguridad para guardar la configuración y los números de los asesores.'
    );
    if (!authorized) return false;

    setWhatsAppConfig(newConfig);
    setSellers((prev) =>
      prev.map((s) => {
        const nextPhone = updatedPhones[s.id];
        return nextPhone !== undefined ? { ...s, phone: nextPhone, whatsappNumber: nextPhone } : s;
      })
    );

    for (const [sellerId, phone] of Object.entries(updatedPhones)) {
      const existing = sellers.find((s) => s.id === sellerId);
      if (!existing || existing.phone !== phone) {
        try {
          await setDoc(doc(db, 'sellers', sellerId), {
            phone,
            whatsappNumber: phone,
            updatedAt: new Date().toISOString(),
          }, { merge: true });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `sellers/${sellerId}`);
        }
      }
    }
    return true;
  };

  const handleUpdateSellerAvatar = async (sellerId: SellerId, newAvatarUrl: string): Promise<boolean> => {
    const authorized = await requestSecurityAuth(
      'Autorizar Cambio de Fotografía',
      'Ingresa la contraseña de seguridad para actualizar la foto del asesor.'
    );
    if (!authorized) return false;

    // 1. Optimistic local update
    setSellers((prev) =>
      prev.map((s) => (s.id === sellerId ? { ...s, avatar: newAvatarUrl } : s))
    );

    // 2. Persist to Cloud Firestore in real time across all devices
    try {
      const targetSeller = sellers.find((s) => s.id === sellerId);
      await setDoc(doc(db, 'sellers', sellerId), {
        ...(targetSeller || {}),
        id: sellerId,
        avatar: newAvatarUrl,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `sellers/${sellerId}`);
    }
    return true;
  };

  const handleAddImportacion = async (itemData: Omit<ImportacionItem, 'id' | 'createdAt' | 'status'>) => {
    const nowIso = new Date().toISOString();
    const normalizedPlaca = (itemData.placa || '').trim().toUpperCase();
    const existingActiveOrder = normalizedPlaca
      ? importaciones.find((i) => {
          if ((i.placa || '').trim().toUpperCase() !== normalizedPlaca) return false;
          const items = i.items && i.items.length > 0 ? i.items : [];
          if (items.length > 0) {
            return items.some((it) => it.status !== 'entregado' && it.status !== 'cancelado');
          }
          return i.status !== 'entregado' && i.status !== 'cancelado';
        })
      : undefined;

    if (existingActiveOrder) {
      const existingBaseItems: ImportacionRepuestoItem[] =
        existingActiveOrder.items && existingActiveOrder.items.length > 0
          ? existingActiveOrder.items
          : existingActiveOrder.codigo
          ? [
              {
                id: `legacy-${existingActiveOrder.id}`,
                codigo: existingActiveOrder.codigo || existingActiveOrder.item || 'N/A',
                descripcion: existingActiveOrder.descripcion || '',
                fechaOfrecida: existingActiveOrder.fechaEntregaOfrecida || '',
                fechaEntrega: existingActiveOrder.fechaEntregaReal,
                status: existingActiveOrder.status,
                createdAt: existingActiveOrder.createdAt || nowIso,
              },
            ]
          : [];

      const incomingItems = (itemData.items || []).map((it, idx) => ({
        ...it,
        id: it.id || `rep-${Date.now()}-${idx}`,
        createdAt: it.createdAt || nowIso,
      }));

      const updatedRecord: ImportacionItem = {
        ...existingActiveOrder,
        createdAt: existingActiveOrder.createdAt || nowIso,
        items: [...existingBaseItems, ...incomingItems],
        status: 'pendiente',
      };

      setImportaciones((prev) =>
        prev.map((item) => (item.id === existingActiveOrder.id ? updatedRecord : item))
      );

      try {
        await setDoc(doc(db, 'importaciones', existingActiveOrder.id), updatedRecord, { merge: true });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `importaciones/${existingActiveOrder.id}`);
      }
      return;
    }

    const newId = `imp-${Date.now()}`;
    const stampedItems = (itemData.items || []).map((it, idx) => ({
      ...it,
      id: it.id || `rep-${Date.now()}-${idx}`,
      createdAt: it.createdAt || nowIso,
    }));

    const newImportItem: ImportacionItem = {
      ...itemData,
      items: stampedItems,
      id: newId,
      status: 'pendiente',
      createdAt: nowIso,
    };

    // 1. Optimistic local update
    setImportaciones((prev) => [newImportItem, ...prev]);

    // 2. Persist to Cloud Firestore across all devices
    try {
      await setDoc(doc(db, 'importaciones', newId), newImportItem);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `importaciones/${newId}`);
    }
  };

  const handleMarkItemDelivered = async (
    importacionId: string,
    itemId: string,
    fechaEntregaReal: string,
    notasEntrega?: string
  ) => {
    const target = importaciones.find((i) => i.id === importacionId);
    if (!target) return;

    const baseItems: ImportacionRepuestoItem[] =
      target.items && target.items.length > 0
        ? target.items
        : target.codigo
        ? [
            {
              id: `legacy-${target.id}`,
              codigo: target.codigo || target.item || 'N/A',
              descripcion: target.descripcion || '',
              fechaOfrecida: target.fechaEntregaOfrecida || '',
              fechaEntrega: target.fechaEntregaReal,
              status: target.status,
            },
          ]
        : [];

    const updatedItems = baseItems.map((it) => {
      if (it.id === itemId) {
        if (it.status === 'cancelado') {
          throw new Error('Este ítem fue cancelado y no puede marcarse como entregado.');
        }
        let diffDays = 0;
        const effectiveFechaOfrecida = it.nuevaFechaEntrega || it.fechaOfrecida;
        if (effectiveFechaOfrecida && fechaEntregaReal) {
          const [oy, om, od] = effectiveFechaOfrecida.split('-').map(Number);
          const [dy, dm, dd] = fechaEntregaReal.split('-').map(Number);
          const dOfrecida = new Date(oy, om - 1, od);
          const dEntrega = new Date(dy, dm - 1, dd);
          diffDays = Math.round((dEntrega.getTime() - dOfrecida.getTime()) / (1000 * 60 * 60 * 24));
        }
        return {
          ...it,
          status: 'entregado' as const,
          fechaEntrega: fechaEntregaReal,
          diasDiferencia: diffDays,
          ...(notasEntrega ? { notasEntrega } : {}),
        };
      }
      return it;
    });

    const activeItems = updatedItems.filter((it) => it.status !== 'cancelado');
    const allDelivered = activeItems.length > 0 && activeItems.every((it) => it.status === 'entregado');
    const allCancelled = updatedItems.length > 0 && activeItems.length === 0;

    const updatedRecord: ImportacionItem = {
      ...target,
      items: updatedItems,
      status: allCancelled ? 'cancelado' : allDelivered ? 'entregado' : 'pendiente',
      fechaEntregaReal,
      ...(allDelivered ? { deliveredAt: new Date().toISOString() } : {}),
    };

    // 1. Optimistic local update
    setImportaciones((prev) =>
      prev.map((item) => (item.id === importacionId ? updatedRecord : item))
    );

    // 2. Persist update in Cloud Firestore
    try {
      await setDoc(doc(db, 'importaciones', importacionId), updatedRecord, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `importaciones/${importacionId}`);
    }
  };

  const handleSaveItemAccionEjecutada = async (
    importacionId: string,
    itemId: string,
    accionEjecutada: string,
    nuevaFechaEntrega: string,
    accionFotoCorreo: string,
    accionFotoCorreoNombre?: string,
    accionEjecutadaPor?: string,
    adminCode?: string
  ) => {
    if (!accionEjecutada.trim() || !nuevaFechaEntrega.trim() || !accionFotoCorreo.trim()) {
      throw new Error('La ACCIÓN EJECUTADA, la NUEVA FECHA DE ENTREGA y la fotografía del correo enviado al seguro son obligatorias.');
    }

    const target = importaciones.find((i) => i.id === importacionId);
    if (!target) return;

    const baseItems: ImportacionRepuestoItem[] =
      target.items && target.items.length > 0
        ? target.items
        : target.codigo
        ? [
            {
              id: `legacy-${target.id}`,
              codigo: target.codigo || target.item || 'N/A',
              descripcion: target.descripcion || '',
              fechaOfrecida: target.fechaEntregaOfrecida || '',
              fechaEntrega: target.fechaEntregaReal,
              status: target.status,
            },
          ]
        : [];

    const existingItem = baseItems.find((it) => it.id === itemId);
    if (existingItem?.status === 'cancelado') {
      throw new Error('Este ítem fue cancelado y ya no forma parte de los semáforos ni puede reagendarse.');
    }
    const hasExistingData = Boolean(
      existingItem && (existingItem.accionEjecutada || existingItem.nuevaFechaEntrega || existingItem.accionFotoCorreo)
    );
    const todayEcuador = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date());
    const effectiveItemDate = existingItem
      ? (existingItem.nuevaFechaEntrega || existingItem.segundaFechaReagendada || existingItem.fechaOfrecida || '')
      : '';
    const isOverdueNotManagedSameDay = Boolean(effectiveItemDate && effectiveItemDate < todayEcuador);

    if ((hasExistingData || isOverdueNotManagedSameDay) && adminCode?.trim() !== '2222') {
      throw new Error(
        hasExistingData
          ? 'Las órdenes reagendadas no pueden volver a reagendarse sin la contraseña de administrador.'
          : 'Esta importación no se gestionó el mismo día de su fecha ofrecida. Se requiere contraseña de administrador para registrar el reagendamiento.'
      );
    }

    const nowIso = new Date().toISOString();
    const trimmedAccion = accionEjecutada.trim();
    const trimmedNuevaFecha = nuevaFechaEntrega.trim();

    const updatedItems = baseItems.map((it) => {
      if (it.id === itemId) {
        let recalculatedDiff = it.diasDiferencia;
        if (it.status === 'entregado' && it.fechaEntrega) {
          const [oy, om, od] = trimmedNuevaFecha.split('-').map(Number);
          const [dy, dm, dd] = it.fechaEntrega.split('-').map(Number);
          const dOfrecida = new Date(oy, om - 1, od);
          const dEntrega = new Date(dy, dm - 1, dd);
          recalculatedDiff = Math.round((dEntrega.getTime() - dOfrecida.getTime()) / (1000 * 60 * 60 * 24));
        }

        const wasAlreadyReagendado = Boolean(it.nuevaFechaEntrega && it.accionEjecutada);
        const trimmedFoto = accionFotoCorreo.trim();
        const resolvedFotoNombre = accionFotoCorreoNombre || 'correo-seguro.jpg';

        // Conservar registro completo del 1er reagendamiento (fecha, acción, responsable y fotografía)
        const primeraFechaReagendada = wasAlreadyReagendado
          ? (it.primeraFechaReagendada || it.nuevaFechaEntrega)
          : trimmedNuevaFecha;

        const primeraAccionEjecutada = wasAlreadyReagendado
          ? (it.primeraAccionEjecutada || it.accionEjecutada)
          : trimmedAccion;

        const primeraAccionEjecutadaAt = wasAlreadyReagendado
          ? (it.primeraAccionEjecutadaAt || it.accionEjecutadaAt || nowIso)
          : nowIso;

        const primeraAccionEjecutadaPor = wasAlreadyReagendado
          ? (it.primeraAccionEjecutadaPor || it.accionEjecutadaPor || accionEjecutadaPor)
          : accionEjecutadaPor;

        const primeraAccionFotoCorreo = wasAlreadyReagendado
          ? (it.primeraAccionFotoCorreo || it.accionFotoCorreo)
          : trimmedFoto;

        const primeraAccionFotoCorreoNombre = wasAlreadyReagendado
          ? (it.primeraAccionFotoCorreoNombre || it.accionFotoCorreoNombre)
          : resolvedFotoNombre;

        // Cuando ya existía un primer reagendamiento, este guardado registra la 2da fecha, acción y fotografía
        const isSecondOrMore = wasAlreadyReagendado;
        const prevCount = it.reagendamientoCount ?? (it.segundaFechaReagendada ? 2 : wasAlreadyReagendado ? 1 : 0);
        const nextCount = isSecondOrMore
          ? (it.segundaFechaReagendada && trimmedNuevaFecha === it.nuevaFechaEntrega ? Math.max(prevCount, 2) : Math.max(prevCount + 1, 2))
          : 1;

        const segundaFechaReagendada = isSecondOrMore
          ? trimmedNuevaFecha
          : it.segundaFechaReagendada;

        const segundaAccionEjecutada = isSecondOrMore
          ? trimmedAccion
          : it.segundaAccionEjecutada;

        const segundaAccionEjecutadaAt = isSecondOrMore
          ? nowIso
          : it.segundaAccionEjecutadaAt;

        const segundaAccionEjecutadaPor = isSecondOrMore
          ? (accionEjecutadaPor || it.accionEjecutadaPor)
          : it.segundaAccionEjecutadaPor;

        const segundaAccionFotoCorreo = isSecondOrMore
          ? trimmedFoto
          : it.segundaAccionFotoCorreo;

        const segundaAccionFotoCorreoNombre = isSecondOrMore
          ? resolvedFotoNombre
          : it.segundaAccionFotoCorreoNombre;

        return {
          ...it,
          accionEjecutada: trimmedAccion,
          nuevaFechaEntrega: trimmedNuevaFecha,
          primeraFechaReagendada,
          ...(primeraAccionEjecutada ? { primeraAccionEjecutada } : {}),
          ...(primeraAccionEjecutadaAt ? { primeraAccionEjecutadaAt } : {}),
          ...(primeraAccionEjecutadaPor ? { primeraAccionEjecutadaPor } : {}),
          ...(primeraAccionFotoCorreo ? { primeraAccionFotoCorreo } : {}),
          ...(primeraAccionFotoCorreoNombre ? { primeraAccionFotoCorreoNombre } : {}),
          ...(segundaFechaReagendada ? { segundaFechaReagendada } : {}),
          ...(segundaAccionEjecutada ? { segundaAccionEjecutada } : {}),
          ...(segundaAccionEjecutadaAt ? { segundaAccionEjecutadaAt } : {}),
          ...(segundaAccionEjecutadaPor ? { segundaAccionEjecutadaPor } : {}),
          ...(segundaAccionFotoCorreo ? { segundaAccionFotoCorreo } : {}),
          ...(segundaAccionFotoCorreoNombre ? { segundaAccionFotoCorreoNombre } : {}),
          reagendamientoCount: nextCount,
          accionFotoCorreo: trimmedFoto,
          accionFotoCorreoNombre: resolvedFotoNombre,
          accionEjecutadaAt: nowIso,
          ...(recalculatedDiff !== undefined ? { diasDiferencia: recalculatedDiff } : {}),
          ...(accionEjecutadaPor ? { accionEjecutadaPor } : {}),
        };
      }
      return it;
    });

    const updatedRecord: ImportacionItem = {
      ...target,
      items: updatedItems,
    };

    // 1. Optimistic local update
    setImportaciones((prev) =>
      prev.map((item) => (item.id === importacionId ? updatedRecord : item))
    );

    // 2. Persist update in Cloud Firestore
    try {
      await setDoc(doc(db, 'importaciones', importacionId), updatedRecord, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `importaciones/${importacionId}`);
    }
  };

  const handleCancelImportacionItem = async (
    importacionId: string,
    itemId: string,
    motivoCancelacion: string,
    supervisorCode: string
  ) => {
    if (supervisorCode.trim() !== '2222') {
      throw new Error('Contraseña de supervisor incorrecta. No se pudo cancelar el ítem.');
    }
    if (!motivoCancelacion.trim()) {
      throw new Error('El motivo de cancelación del ítem es obligatorio.');
    }

    const target = importaciones.find((i) => i.id === importacionId);
    if (!target) return;

    const baseItems: ImportacionRepuestoItem[] =
      target.items && target.items.length > 0
        ? target.items
        : target.codigo
        ? [
            {
              id: `legacy-${target.id}`,
              codigo: target.codigo || target.item || 'N/A',
              descripcion: target.descripcion || '',
              fechaOfrecida: target.fechaEntregaOfrecida || '',
              fechaEntrega: target.fechaEntregaReal,
              status: target.status,
            },
          ]
        : [];

    const todayEcuador = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date());
    const nowIso = new Date().toISOString();

    const updatedItems = baseItems.map((it) => {
      if (it.id === itemId) {
        return {
          ...it,
          status: 'cancelado' as const,
          fechaCancelacion: todayEcuador,
          canceladoAt: nowIso,
          motivoCancelacion: motivoCancelacion.trim(),
        };
      }
      return it;
    });

    const activeItems = updatedItems.filter((it) => it.status !== 'cancelado');
    const allCancelled = updatedItems.length > 0 && activeItems.length === 0;
    const allActiveDelivered = activeItems.length > 0 && activeItems.every((it) => it.status === 'entregado');

    const updatedRecord: ImportacionItem = {
      ...target,
      items: updatedItems,
      status: allCancelled ? 'cancelado' : allActiveDelivered ? 'entregado' : 'pendiente',
    };

    // 1. Optimistic local update
    setImportaciones((prev) =>
      prev.map((item) => (item.id === importacionId ? updatedRecord : item))
    );

    // 2. Persist update in Cloud Firestore
    try {
      await setDoc(doc(db, 'importaciones', importacionId), updatedRecord, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `importaciones/${importacionId}`);
    }
  };

  const handleDeleteImportacionItem = async (
    importacionId: string,
    itemId: string,
    supervisorCode: string
  ) => {
    if (supervisorCode.trim() !== '2222') {
      throw new Error('Contraseña de supervisor incorrecta. No se pudo eliminar el ítem.');
    }

    const target = importaciones.find((i) => i.id === importacionId);
    if (!target) return;

    const baseItems: ImportacionRepuestoItem[] =
      target.items && target.items.length > 0
        ? target.items
        : target.codigo
        ? [
            {
              id: `legacy-${target.id}`,
              codigo: target.codigo || target.item || 'N/A',
              descripcion: target.descripcion || '',
              fechaOfrecida: target.fechaEntregaOfrecida || '',
              fechaEntrega: target.fechaEntregaReal,
              status: target.status,
            },
          ]
        : [];

    const updatedItems = baseItems.filter((it) => it.id !== itemId);

    if (updatedItems.length === 0) {
      setImportaciones((prev) => prev.filter((item) => item.id !== importacionId));
      try {
        await deleteDoc(doc(db, 'importaciones', importacionId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `importaciones/${importacionId}`);
      }
      return;
    }

    const activeItems = updatedItems.filter((it) => it.status !== 'cancelado');
    const allCancelled = activeItems.length === 0;
    const allActiveDelivered = activeItems.length > 0 && activeItems.every((it) => it.status === 'entregado');

    const updatedRecord: ImportacionItem = {
      ...target,
      items: updatedItems,
      status: allCancelled ? 'cancelado' : allActiveDelivered ? 'entregado' : 'pendiente',
    };

    setImportaciones((prev) =>
      prev.map((item) => (item.id === importacionId ? updatedRecord : item))
    );

    try {
      await setDoc(doc(db, 'importaciones', importacionId), updatedRecord, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `importaciones/${importacionId}`);
    }
  };

  const handleUpdateImportacionSellerAndCompany = async (
    importacionIds: string[],
    sellerId: SellerId,
    dealerCompany: DealerCompany,
    supervisorCode: string
  ) => {
    if (supervisorCode.trim() !== '2222') {
      throw new Error('Contraseña de supervisor incorrecta. No se pudo actualizar vendedor y empresa.');
    }

    const sellerObj = sellers.find((s) => s.id === sellerId);
    if (!sellerObj) {
      throw new Error('Vendedor seleccionado no válido.');
    }

    const idSet = new Set(importacionIds);
    const updatedTargets: ImportacionItem[] = [];

    setImportaciones((prev) =>
      prev.map((item) => {
        if (!idSet.has(item.id)) return item;
        const updated: ImportacionItem = {
          ...item,
          sellerId,
          sellerName: sellerObj.name,
          dealerCompany,
        };
        updatedTargets.push(updated);
        return updated;
      })
    );

    for (const updated of updatedTargets) {
      try {
        await setDoc(doc(db, 'importaciones', updated.id), {
          sellerId: updated.sellerId,
          sellerName: updated.sellerName,
          dealerCompany: updated.dealerCompany,
        }, { merge: true });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `importaciones/${updated.id}`);
      }
    }
  };

  const handleMarkAsDelivered = async (id: string, fechaEntregaReal: string, notasEntrega?: string) => {
    const target = importaciones.find((i) => i.id === id);
    if (!target) return;

    const updatedItem: ImportacionItem = {
      ...target,
      status: 'entregado',
      fechaEntregaReal,
      deliveredAt: new Date().toISOString(),
      ...(notasEntrega ? { notasEntrega } : {}),
    };

    // 1. Optimistic local update
    setImportaciones((prev) =>
      prev.map((item) => (item.id === id ? updatedItem : item))
    );

    // 2. Persist update in Cloud Firestore (preserves history permanently)
    try {
      await setDoc(doc(db, 'importaciones', id), updatedItem, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `importaciones/${id}`);
    }
  };

  const handleDeleteImportacion = async (id: string, adminCode?: string) => {
    if (adminCode?.trim() !== '2222') {
      const authorized = await requestSecurityAuth(
        'Autorizar Eliminación de Orden',
        'Ingresa la contraseña de seguridad para eliminar esta orden.'
      );
      if (!authorized) {
        throw new Error('Eliminación cancelada: se requiere contraseña de seguridad.');
      }
    }

    // 1. Optimistic local update
    setImportaciones((prev) => prev.filter((item) => item.id !== id));

    // 2. Persist deletion in Cloud Firestore across all devices
    try {
      await deleteDoc(doc(db, 'importaciones', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `importaciones/${id}`);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-blue-950 flex items-center justify-center p-6 text-white">
        <div className="flex flex-col items-center gap-3">
          <span className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-500 via-blue-500 to-cyan-400 flex items-center justify-center font-black text-base shadow-lg">
            VS
          </span>
          <p className="text-xs font-semibold text-indigo-200 tracking-wide">
            Verificando sesión...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthAuthorized) {
    return (
      <LoginScreen
        authUser={authUser}
        externalError={authError}
        onVerificationConfirmed={() => {
          setAuthUser(auth.currentUser);
          setAuthRefreshTick((t) => t + 1);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans w-full max-w-full">
      
      {/* Top Header Contract */}
      <Header
        sellers={sellers}
        selectedSellerId={selectedSellerId}
        onSelectSeller={setSelectedSellerId}
        selectedCompany={selectedCompany}
        isCloudConnected={isCloudConnected}
        userEmail={authUser?.email || null}
        onSignOut={handleSignOut}
        selectedMonth={selectedMonth}
        selectedDate={selectedDate}
        onSelectDate={handleSelectDate}
        onOpenMonthModal={() => setIsMonthHistoryModalOpen(true)}
        onSelectCompany={(company) => {
          setSelectedCompany(company);
          setSelectedSellerId('all');
        }}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenLogModal={() => handleOpenLogModal(selectedSellerId === 'all' ? undefined : selectedSellerId)}
        onOpenAlertModal={() => setIsAlertModalOpen(true)}
        pendingCount={pendingCount}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
        
        {/* Dynamic View Tabs with instant responsive mount */}
        <AnimatePresence>
          <motion.div
            key={activeTab}
            initial={false}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
          >
            {activeTab === 'metrics' && (
              <DashboardMetrics
                sellers={sellers}
                clients={clients}
                logs={logs}
                selectedSellerId={selectedSellerId}
                onSelectSeller={setSelectedSellerId}
                selectedCompany={selectedCompany}
                selectedMonth={selectedMonth}
                selectedDate={selectedDate}
                onSelectMonth={setSelectedMonth}
                onOpenMonthModal={() => setIsMonthHistoryModalOpen(true)}
                onSelectCompany={setSelectedCompany}
                onOpenLogModal={(sellerId) => handleOpenLogModal(sellerId)}
                onNavigateToGoals={() => setActiveTab('goals')}
                onOpenAvatarModal={(sellerId) => {
                  setAvatarModalSellerId(sellerId);
                  setIsAvatarModalOpen(true);
                }}
                whatsAppConfig={whatsAppConfig}
                onOpenAlertModal={() => setIsAlertModalOpen(true)}
                onTriggerSimulation={() => setIsSimulationOpen(true)}
                onDeleteApproval={setApprovalToDelete}
              />
            )}

            <React.Suspense fallback={
              <div className="flex flex-col items-center justify-center py-24 text-slate-400 space-y-3">
                <div className="w-7 h-7 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                <span className="text-xs font-semibold text-slate-500">Cargando vista...</span>
              </div>
            }>
              {activeTab === 'goals' && (
                <MonthlyQuotaComparison
                  sellers={sellers}
                  clients={clients}
                  logs={logs}
                  selectedSellerId={selectedSellerId}
                  onFilterSeller={setSelectedSellerId}
                  selectedCompany={selectedCompany}
                  selectedMonth={selectedMonth}
                  selectedDate={selectedDate}
                  onSelectMonth={setSelectedMonth}
                  onOpenLogModal={(sellerId) => handleOpenLogModal(sellerId)}
                  onOpenAvatarModal={(sellerId) => {
                    setAvatarModalSellerId(sellerId);
                    setIsAvatarModalOpen(true);
                  }}
                  onSelectSeller={(id) => {
                    setSelectedSellerId(id);
                    setActiveTab('metrics');
                  }}
                />
              )}

              {activeTab === 'weekly' && (
                <WeeklySummaryView
                  logs={logs}
                  clients={clients}
                  sellers={sellers}
                  selectedCompany={selectedCompany}
                  selectedMonth={selectedMonth}
                  selectedDate={selectedDate}
                  selectedSellerId={selectedSellerId}
                  onOpenLogModalWithClient={(clientId, sellerId) => handleOpenLogModal(sellerId, clientId)}
                />
              )}

              {activeTab === 'reports' && (
                <DailyProductionReport
                  logs={logs}
                  sellers={sellers}
                  clients={clients}
                  selectedCompany={selectedCompany}
                  onSelectCompany={(company) => {
                    setSelectedCompany(company);
                    setSelectedSellerId('all');
                  }}
                  selectedSellerId={selectedSellerId}
                  selectedMonth={selectedMonth}
                  onSelectMonth={setSelectedMonth}
                  selectedDate={selectedDate}
                  onSelectDate={handleSelectDate}
                  onOpenLogModal={(sellerId) => handleOpenLogModal(sellerId)}
                  onNavigateToMetrics={() => setActiveTab('metrics')}
                  onDeleteApproval={setApprovalToDelete}
                />
              )}

              {activeTab === 'pipeline' && (
                <ClientsPipeline
                  clients={clients}
                  sellers={sellers}
                  logs={logs}
                  selectedCompany={selectedCompany}
                  selectedMonth={selectedMonth}
                  selectedDate={selectedDate}
                  selectedSellerId={selectedSellerId}
                  onUpdateClient={handleUpdateClient}
                  onUpdateClientStage={handleUpdateClientStage}
                  onOpenLogModalWithClient={(clientId, sellerId) => handleOpenLogModal(sellerId, clientId)}
                  onAddNewClient={handleAddNewClient}
                  onDeleteClient={handleDeleteClient}
                  onToggleClientBlock={handleToggleClientBlock}
                />
              )}

              {activeTab === 'importaciones' && (
                <ImportacionesView
                  importaciones={importaciones}
                  sellers={sellers}
                  clients={clients}
                  selectedCompany={selectedCompany}
                  onSelectCompany={(company) => {
                    setSelectedCompany(company);
                    setSelectedSellerId('all');
                  }}
                  selectedSellerId={selectedSellerId}
                  onSelectSeller={setSelectedSellerId}
                  selectedMonth={selectedMonth}
                  selectedDate={selectedDate}
                  onAddImportacion={handleAddImportacion}
                  onMarkAsDelivered={handleMarkAsDelivered}
                  onMarkItemDelivered={handleMarkItemDelivered}
                  onCancelItem={handleCancelImportacionItem}
                  onDeleteItem={handleDeleteImportacionItem}
                  onUpdateOrderSellerCompany={handleUpdateImportacionSellerAndCompany}
                  onSaveItemAccionEjecutada={handleSaveItemAccionEjecutada}
                  onDeleteImportacion={handleDeleteImportacion}
                />
              )}

              {activeTab === 'calendar' && (
                <CalendarView
                  events={calendarEvents}
                  sellers={sellers}
                  clients={clients}
                  onAddEvent={handleAddCalendarEvent}
                  onToggleEventStatus={handleToggleEventStatus}
                />
              )}
            </React.Suspense>
          </motion.div>
        </AnimatePresence>

      </main>

      {/* Global Modals loaded lazily on demand */}
      <React.Suspense fallback={null}>
        {isMonthHistoryModalOpen && (
          <MonthHistoryModal
            isOpen={isMonthHistoryModalOpen}
            onClose={() => setIsMonthHistoryModalOpen(false)}
            selectedMonth={selectedMonth}
            onSelectMonth={(month, isDateFilter) => {
              setSelectedMonth(month);
              if (!isDateFilter) {
                setSelectedDate(null);
              }
              setActiveTab('metrics');
            }}
            onSelectDate={(date) => {
              handleSelectDate(date);
              setActiveTab('metrics');
            }}
            logs={logs}
            sellers={sellers}
          />
        )}

        {isLogModalOpen && (
          <LogProductionModal
            sellers={sellers}
            clients={clients}
            logs={logs}
            initialSellerId={modalSellerId}
            initialClientId={modalClientId}
            preAuthorizedBlockedClientId={preAuthorizedBlockedClientId}
            isOpen={isLogModalOpen}
            onClose={() => {
              setIsLogModalOpen(false);
              setPreAuthorizedBlockedClientId(undefined);
            }}
            onSaveProduction={handleSaveProduction}
          />
        )}

        {isAlertModalOpen && (
          <WhatsAppAlertModal
            isOpen={isAlertModalOpen}
            onClose={() => setIsAlertModalOpen(false)}
            sellers={sellers}
            logs={logs}
            config={whatsAppConfig}
            onUpdateConfig={handleUpdateWhatsAppConfig}
            onUpdateSellerPhone={handleUpdateSellerPhone}
            onSaveSettings={handleSaveWhatsAppSettings}
            onTriggerSimulation={() => setIsSimulationOpen(true)}
          />
        )}

        {isSimulationOpen && (
          <SimulationAlertNotification
            isOpen={isSimulationOpen}
            onClose={() => setIsSimulationOpen(false)}
            sellers={sellers}
            logs={logs}
            config={whatsAppConfig}
            onOpenLogModal={(sellerId) => handleOpenLogModal(sellerId)}
          />
        )}

        {isAvatarModalOpen && (
          <ChangeAvatarModal
            isOpen={isAvatarModalOpen}
            onClose={() => setIsAvatarModalOpen(false)}
            sellers={sellers}
            initialSellerId={avatarModalSellerId}
            onUpdateAvatar={handleUpdateSellerAvatar}
          />
        )}
      </React.Suspense>

      <SecurityPasswordModal
        isOpen={Boolean(securityPrompt)}
        title={securityPrompt?.title}
        description={securityPrompt?.description}
        onCancel={() => securityPrompt?.onResolve(false)}
        onConfirm={() => securityPrompt?.onResolve(true)}
      />

      <DeleteApprovalModal
        log={approvalToDelete}
        seller={approvalToDelete ? sellers.find((s) => s.id === approvalToDelete.sellerId) : undefined}
        onCancel={() => setApprovalToDelete(null)}
        onConfirm={handleConfirmDeleteApproval}
      />

      <BlockedClientAlertModal
        client={blockedClientAlert?.client || null}
        operationLabel={blockedClientAlert?.operationLabel}
        onCancel={() => setBlockedClientAlert(null)}
        onAuthorizeAdmin={() => {
          const action = blockedClientAlert?.onAuthorized;
          setBlockedClientAlert(null);
          if (action) action();
        }}
      />

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-white py-4 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-800">VentasSync CRM</span>
            <span>·</span>
            <span>Control de Fuerza de Ventas & Productividad Diaria</span>
          </div>
          <div className="flex items-center gap-4 text-slate-400">
            <span>Equipo: 3 Vendedores</span>
            <span>·</span>
            <span>Hora de corte: 17:00 hrs</span>
            <span>·</span>
            <span className="text-xs text-emerald-700 font-semibold">
              Protección de cambios y bloqueo anti-borrado activos
            </span>
          </div>
        </div>
      </footer>

    </div>
  );
}
