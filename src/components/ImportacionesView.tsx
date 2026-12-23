import React, { useState, useMemo, useEffect } from 'react';
import { 
  AlertTriangle, 
  Calendar, 
  CheckCircle2, 
  Clock, 
  Lock, 
  Package, 
  Plus, 
  Search, 
  User, 
  X, 
  FileCheck2, 
  Trash2, 
  Car, 
  Sparkles,
  KeyRound,
  AlertCircle,
  BellRing,
  CheckCircle,
  ClipboardCheck,
  ChevronDown,
  ChevronUp,
  Camera,
  Image as ImageIcon,
  RefreshCw,
  Ban,
  Pencil,
  ZoomIn,
  ZoomOut,
  RotateCcw
} from 'lucide-react';
import { 
  ImportacionItem, 
  ImportacionRepuestoItem, 
  ImportacionStatus, 
  Seller, 
  SellerId, 
  DealerCompany, 
  CompanyFilter,
  Client 
} from '../types';
import { resolveClientPhoto } from '../utils/clientLogos';
import { formatMonthSpanish, getCurrentMonthString, isCurrentMonth } from '../utils/calendar';
import { getClientBlockInfo, isClientBlocked } from '../utils/clientBlock';
import { BlockedClientAlertModal } from './BlockedClientModal';

interface ImportacionesViewProps {
  importaciones: ImportacionItem[];
  sellers: Seller[];
  clients: Client[];
  selectedCompany?: CompanyFilter;
  onSelectCompany?: (company: CompanyFilter) => void;
  selectedSellerId?: SellerId | 'all';
  onSelectSeller?: (id: SellerId | 'all') => void;
  selectedMonth?: string;
  selectedDate?: string | null;
  onAddImportacion: (item: Omit<ImportacionItem, 'id' | 'createdAt'>) => Promise<void>;
  onMarkItemDelivered: (importacionId: string, itemId: string, fechaEntrega: string, notasEntrega?: string) => Promise<void>;
  onCancelItem?: (importacionId: string, itemId: string, motivoCancelacion: string, supervisorCode: string) => Promise<void>;
  onDeleteItem?: (importacionId: string, itemId: string, supervisorCode: string) => Promise<void>;
  onUpdateOrderSellerCompany?: (
    importacionIds: string[],
    sellerId: SellerId,
    dealerCompany: DealerCompany,
    supervisorCode: string
  ) => Promise<void>;
  onSaveItemAccionEjecutada?: (
    importacionId: string,
    itemId: string,
    accionEjecutada: string,
    nuevaFechaEntrega: string,
    accionFotoCorreo: string,
    accionFotoCorreoNombre?: string,
    asesorNombre?: string,
    adminCode?: string
  ) => Promise<void>;
  onMarkAsDelivered?: (id: string, fechaEntregaReal: string, notasEntrega?: string) => Promise<void>;
  onDeleteImportacion: (id: string, adminCode?: string) => Promise<void>;
}

type ConsolidatedRepuestoItem = ImportacionRepuestoItem & {
  _sourceImportacionId?: string;
};

type ConsolidatedImportacionItem = ImportacionItem & {
  _sourceIds?: string[];
  items?: ConsolidatedRepuestoItem[];
};

// Compresión segura de fotografía de correo enviado al seguro (Data URL optimizada para Firestore <1MB)
const compressEmailImage = (file: File): Promise<{ dataUrl: string; name: string }> => {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('El archivo debe ser una imagen (JPG, PNG, WEBP).'));
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      reject(new Error('La imagen supera el límite máximo permitido de 15 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Formato de imagen inválido o dañado.'));
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: String(reader.result), name: file.name });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.78);
        resolve({ dataUrl: compressed, name: file.name });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
};

// Fecha actual en zona horaria oficial de Ecuador (America/Guayaquil UTC-5)
export const getTodayEcuador = (): string => {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date());
};

// Convierte una fecha YYYY-MM-DD o timestamp ISO a fecha YYYY-MM-DD en zona horaria de Ecuador
const toEcuadorDateStr = (value?: string): string => {
  if (!value) return '';
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return trimmed.slice(0, 10);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(d);
};

const formatDateTimeEcuador = (value?: string): string => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('es-EC', {
    timeZone: 'America/Guayaquil',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(d);
};

const itemHasMovementOnDate = (item: ImportacionRepuestoItem, targetDate: string): boolean => {
  const candidates = [
    item.createdAt,
    item.fechaOfrecida,
    item.nuevaFechaEntrega,
    item.primeraFechaReagendada,
    item.segundaFechaReagendada,
    item.fechaEntrega,
    item.accionEjecutadaAt,
    item.primeraAccionEjecutadaAt,
    item.segundaAccionEjecutadaAt,
    item.fechaCancelacion,
    item.canceladoAt,
  ];
  return candidates.some((val) => Boolean(val) && toEcuadorDateStr(val) === targetDate);
};

const importacionHasMovementOnDate = (imp: ConsolidatedImportacionItem, targetDate: string): boolean => {
  const orderDates = [
    imp.createdAt,
    imp.fechaEntregaOfrecida,
    imp.fechaEntregaReal,
    imp.deliveredAt,
  ];
  if (orderDates.some((val) => Boolean(val) && toEcuadorDateStr(val) === targetDate)) {
    return true;
  }
  return (imp.items || []).some((it) => itemHasMovementOnDate(it, targetDate));
};

// Formato legible e inmutable de la fecha/hora en que el asesor subió el registro (Ecuador UTC-5)
export const formatUploadDateEcuador = (isoStr?: string): string => {
  if (!isoStr) return 'Sin fecha registrada';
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

// Fecha mínima para nueva fecha de entrega (mañana en Ecuador, para salir del semáforo rojo)
export const getTomorrowEcuador = (): string => {
  const todayStr = getTodayEcuador();
  const [y, m, d] = todayStr.split('-').map(Number);
  const tomorrow = new Date(y, m - 1, d + 1, 12, 0, 0, 0);
  const ty = tomorrow.getFullYear();
  const tm = String(tomorrow.getMonth() + 1).padStart(2, '0');
  const td = String(tomorrow.getDate()).padStart(2, '0');
  return `${ty}-${tm}-${td}`;
};

// Fecha efectiva para cálculo de semáforo y días de entrega (prioriza la última fecha ofrecida/reprogramada)
export const getEffectiveTargetDate = (
  item: Pick<ImportacionRepuestoItem, 'fechaOfrecida' | 'nuevaFechaEntrega' | 'segundaFechaReagendada'>
): string => {
  return item.nuevaFechaEntrega || item.segundaFechaReagendada || item.fechaOfrecida;
};

// Cálculo de días restantes de una fecha objetivo contra hoy en Ecuador
export const getDiffDaysFromToday = (targetDateStr: string): number => {
  if (!targetDateStr) return 0;
  const [y, m, d] = targetDateStr.split('-').map(Number);
  const target = new Date(y, m - 1, d, 0, 0, 0, 0);

  const [ey, em, ed] = getTodayEcuador().split('-').map(Number);
  const today = new Date(ey, em - 1, ed, 0, 0, 0, 0);

  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
};

// Cálculo de días entre Fecha Ofrecida y Fecha de Entrega Real
export const calculateDaysDifference = (fechaOfrecida: string, fechaEntrega?: string): number | null => {
  if (!fechaOfrecida || !fechaEntrega) return null;
  const [oy, om, od] = fechaOfrecida.split('-').map(Number);
  const [ey, em, ed] = fechaEntrega.split('-').map(Number);
  const dOfrecida = new Date(oy, om - 1, od, 0, 0, 0, 0);
  const dEntrega = new Date(ey, em - 1, ed, 0, 0, 0, 0);
  const diffMs = dEntrega.getTime() - dOfrecida.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
};

// Tipos de estado de semáforo (y filtro aparte de ítems cancelados)
export type SemaforoFilterType = 'todos' | 'rojo_hoy' | 'amarillo' | 'verde' | 'reagendado' | 'reagendado_2da' | 'entregados' | 'cancelados';

export interface ItemSemaforoInfo {
  nivel: 'rojo_hoy' | 'rojo_vencido' | 'amarillo' | 'verde' | 'reagendado' | 'entregado' | 'cancelado';
  isReagendado: boolean;
  isReagendado2da: boolean;
  reagendamientoCount: number;
  isRojo: boolean;
  remainingDays: number | null;
  label: string;
  shortLabel: string;
  badgeClass: string;
  dotColor: string;
}

export const isItemReagendado = (item: ImportacionRepuestoItem): boolean => {
  return item.status !== 'entregado' && item.status !== 'cancelado' && Boolean(item.nuevaFechaEntrega && item.accionEjecutada);
};

export const isItemReagendado2da = (item: ImportacionRepuestoItem): boolean => {
  return (
    item.status !== 'entregado' &&
    item.status !== 'cancelado' &&
    Boolean(item.nuevaFechaEntrega && item.accionEjecutada) &&
    Boolean(item.segundaFechaReagendada || (item.reagendamientoCount ?? 0) >= 2)
  );
};

export const isItemRojo = (item: ImportacionRepuestoItem): boolean => {
  if (item.status === 'entregado' || item.status === 'cancelado') return false;
  const effectiveDate = getEffectiveTargetDate(item);
  return getDiffDaysFromToday(effectiveDate) <= 0;
};

// Determinación del Semáforo para un repuesto / ítem.
// Todo reagendamiento (1ra o 2da vez) entra en el semáforo correspondiente (Rojo, Alerta 5 Días o A Tiempo)
// calculado con su última fecha ofrecida, manteniendo además las banderas de reagendamiento.
// Los ítems cancelados salen completamente de todos los semáforos.
export const getItemSemaforo = (item: ImportacionRepuestoItem): ItemSemaforoInfo => {
  const effectiveDate = getEffectiveTargetDate(item);
  const isReag = Boolean(item.nuevaFechaEntrega && item.accionEjecutada);
  const reagCount = item.reagendamientoCount ?? (item.segundaFechaReagendada ? 2 : (isReag ? 1 : 0));

  if (item.status === 'cancelado') {
    return {
      nivel: 'cancelado',
      isReagendado: false,
      isReagendado2da: false,
      reagendamientoCount: reagCount,
      isRojo: false,
      remainingDays: null,
      label: item.fechaCancelacion ? `Cancelado (${item.fechaCancelacion})` : 'Ítem Cancelado',
      shortLabel: 'Cancelado',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300 font-bold',
      dotColor: 'bg-slate-500',
    };
  }

  const is2da = item.status !== 'entregado' && isReag && (Boolean(item.segundaFechaReagendada) || reagCount >= 2);
  const effectiveReagCount = isReag ? Math.max(reagCount, 1) : 0;

  if (item.status === 'entregado') {
    const diff = item.diasDiferencia !== undefined 
      ? item.diasDiferencia 
      : calculateDaysDifference(effectiveDate, item.fechaEntrega);

    return {
      nivel: 'entregado',
      isReagendado: false,
      isReagendado2da: false,
      reagendamientoCount: reagCount,
      isRojo: false,
      remainingDays: diff,
      label: diff !== null && diff !== undefined 
        ? (diff > 0 ? `+${diff} d demora` : diff === 0 ? '0 d (a tiempo)' : `${Math.abs(diff)} d anticipado`)
        : 'Entregado',
      shortLabel: 'Entregado',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      dotColor: 'bg-emerald-500',
    };
  }

  // Pendiente (normal, 1er o 2do reagendamiento): calculamos contra la última fecha ofrecida (Ecuador UTC-5)
  const remainingDays = getDiffDaysFromToday(effectiveDate);

  if (remainingDays === 0) {
    // Se cumple HOY: Semáforo ROJO
    return {
      nivel: 'rojo_hoy',
      isReagendado: isReag,
      isReagendado2da: is2da,
      reagendamientoCount: effectiveReagCount,
      isRojo: true,
      remainingDays: 0,
      label: is2da ? '🔴 Reag. 2da vez • ¡Vence HOY!' : isReag ? '🔴 Reagendada • ¡Vence HOY!' : '¡Vence HOY!',
      shortLabel: is2da ? 'Reag.2ª HOY' : isReag ? 'Reag. HOY' : 'HOY',
      badgeClass: isReag
        ? 'bg-rose-600 text-white border-purple-700 ring-2 ring-purple-400/60 shadow-xs animate-pulse font-black'
        : 'bg-rose-600 text-white border-rose-700 shadow-xs animate-pulse font-black',
      dotColor: 'bg-white',
    };
  }

  if (remainingDays < 0) {
    // Ya vencido: Semáforo ROJO
    const overdue = Math.abs(remainingDays);
    return {
      nivel: 'rojo_vencido',
      isReagendado: isReag,
      isReagendado2da: is2da,
      reagendamientoCount: effectiveReagCount,
      isRojo: true,
      remainingDays,
      label: is2da
        ? `🔴 Reag. 2da vez • Vencida (${overdue}d)`
        : isReag
          ? `🔴 Reagendada • Vencida (${overdue}d)`
          : `Vencido (${overdue}d atrás)`,
      shortLabel: is2da ? `Reag.2ª -${overdue}d` : isReag ? `Reag. -${overdue}d` : `Atrasado ${overdue}d`,
      badgeClass: isReag
        ? 'bg-rose-100 text-rose-900 border-rose-400 ring-1 ring-purple-400 font-bold'
        : 'bg-rose-100 text-rose-900 border-rose-300 font-bold',
      dotColor: 'bg-rose-600',
    };
  }

  if (remainingDays >= 1 && remainingDays <= 5) {
    // A 5 días o menos de la última fecha ofrecida: Semáforo AMARILLO (Alerta 5 Días)
    return {
      nivel: 'amarillo',
      isReagendado: isReag,
      isReagendado2da: is2da,
      reagendamientoCount: effectiveReagCount,
      isRojo: false,
      remainingDays,
      label: is2da
        ? `Alerta ${remainingDays}d • Reag. 2da vez`
        : isReag
          ? `Alerta ${remainingDays}d • Reagendada`
          : `Alerta: faltan ${remainingDays} día${remainingDays > 1 ? 's' : ''}`,
      shortLabel: is2da ? `${remainingDays}d Reag.2ª` : isReag ? `${remainingDays}d Reag.` : `${remainingDays}d alerta`,
      badgeClass: is2da
        ? 'bg-amber-100 text-amber-900 border-amber-400 ring-1 ring-fuchsia-400 font-bold'
        : isReag
          ? 'bg-amber-100 text-amber-900 border-amber-400 ring-1 ring-purple-400 font-bold'
          : 'bg-amber-100 text-amber-900 border-amber-300 font-bold',
      dotColor: 'bg-amber-500',
    };
  }

  // Más de 5 días de margen respecto a la última fecha ofrecida: Semáforo VERDE
  return {
    nivel: 'verde',
    isReagendado: isReag,
    isReagendado2da: is2da,
    reagendamientoCount: effectiveReagCount,
    isRojo: false,
    remainingDays,
    label: is2da
      ? `A tiempo (${remainingDays}d) • Reag. 2da vez`
      : isReag
        ? `A tiempo (${remainingDays}d) • Reagendada`
        : `A tiempo (${remainingDays}d)`,
    shortLabel: is2da ? `${remainingDays}d Reag.2ª` : isReag ? `${remainingDays}d Reag.` : `${remainingDays}d a tiempo`,
    badgeClass: is2da
      ? 'bg-emerald-50 text-emerald-900 border-emerald-300 ring-1 ring-fuchsia-400 font-semibold'
      : isReag
        ? 'bg-emerald-50 text-emerald-900 border-emerald-300 ring-1 ring-purple-400 font-semibold'
        : 'bg-emerald-50 text-emerald-800 border-emerald-200 font-medium',
    dotColor: 'bg-emerald-500',
  };
};

// Verifica si un ítem individual coincide con la pestaña/estado de semáforo seleccionado
export const itemMatchesSemaforoFilter = (
  item: ImportacionRepuestoItem,
  filter: SemaforoFilterType
): boolean => {
  if (filter === 'todos') return true;
  if (filter === 'cancelados') return item.status === 'cancelado';
  // Los ítems cancelados salen completamente de los semáforos y de entregados
  if (item.status === 'cancelado') return false;

  const itemSem = getItemSemaforo(item);
  if (filter === 'rojo_hoy') {
    return itemSem.isRojo;
  }
  if (filter === 'amarillo') return itemSem.nivel === 'amarillo';
  if (filter === 'verde') return itemSem.nivel === 'verde';
  if (filter === 'reagendado') return itemSem.isReagendado;
  if (filter === 'reagendado_2da') return itemSem.isReagendado2da;
  if (filter === 'entregados') return itemSem.nivel === 'entregado';
  return true;
};

// Determinación del Semáforo general para una ORDEN (Placa completa)
export interface CasoSemaforoInfo {
  nivel: 'rojo_hoy' | 'rojo_vencido' | 'amarillo' | 'verde' | 'reagendado' | 'entregado' | 'cancelado';
  badgeTitle: string;
  badgeClass: string;
  lightClass: string;
  pendingCount: number;
  urgentText: string;
}

export const getCasoSemaforo = (
  items: ImportacionRepuestoItem[],
  activeFilter: SemaforoFilterType = 'todos'
): CasoSemaforoInfo => {
  if (items.length === 0) {
    return {
      nivel: 'entregado',
      badgeTitle: 'ORDEN VACÍA',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
      lightClass: 'bg-slate-400',
      pendingCount: 0,
      urgentText: 'Sin repuestos',
    };
  }

  const cancelledItems = items.filter((it) => it.status === 'cancelado');
  const activeItems = items.filter((it) => it.status !== 'cancelado');

  if (activeFilter === 'cancelados' && cancelledItems.length > 0) {
    return {
      nivel: 'cancelado',
      badgeTitle: `ÍTEMS CANCELADOS (${cancelledItems.length})`,
      badgeClass: 'bg-slate-100 text-slate-800 border-slate-300 font-bold',
      lightClass: 'bg-slate-500',
      pendingCount: 0,
      urgentText: 'Ítems cancelados por supervisor (fuera de semáforos)',
    };
  }

  if (activeItems.length === 0 && cancelledItems.length > 0) {
    return {
      nivel: 'cancelado',
      badgeTitle: 'SOLO ÍTEMS CANCELADOS',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300 font-bold',
      lightClass: 'bg-slate-500',
      pendingCount: 0,
      urgentText: 'Todos los ítems de esta orden fueron cancelados',
    };
  }

  const pendingItems = activeItems.filter((it) => it.status !== 'entregado');
  if (pendingItems.length === 0) {
    return {
      nivel: 'entregado',
      badgeTitle: 'ORDEN ENTREGADA',
      badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300 font-bold',
      lightClass: 'bg-emerald-500',
      pendingCount: 0,
      urgentText: cancelledItems.length > 0
        ? 'Todos los repuestos activos entregados'
        : 'Todos los repuestos entregados',
    };
  }

  const itemsSem = pendingItems.map(getItemSemaforo);

  // Cuando se visualiza específicamente la pestaña Reagendadas 2da vez
  if (activeFilter === 'reagendado_2da') {
    const reag2da = itemsSem.filter((s) => s.isReagendado2da);
    if (reag2da.length > 0) {
      const minDays = Math.min(...reag2da.map((s) => s.remainingDays ?? 0));
      const isAlert5 = minDays >= 1 && minDays <= 5;
      return {
        nivel: minDays <= 0 ? 'rojo_vencido' : isAlert5 ? 'amarillo' : 'reagendado',
        badgeTitle:
          minDays === 0
            ? 'REAGENDADA 2DA VEZ • 🔴 VENCE HOY'
            : minDays < 0
              ? `REAGENDADA 2DA VEZ • 🔴 VENCIDA (${Math.abs(minDays)}d)`
              : isAlert5
                ? `REAGENDADA 2DA VEZ • 🟡 ALERTA 5 DÍAS (${minDays}d)`
                : `REAGENDADA 2DA VEZ • 🟢 A TIEMPO (${minDays}d)`,
        badgeClass:
          minDays <= 0
            ? 'bg-rose-600 text-white border-fuchsia-700 ring-2 ring-fuchsia-300 shadow-sm font-black'
            : isAlert5
              ? 'bg-amber-100 text-amber-950 border-amber-400 ring-1 ring-fuchsia-400 font-bold'
              : 'bg-fuchsia-100 text-fuchsia-950 border-fuchsia-300 font-bold',
        lightClass: minDays <= 0 ? 'bg-white' : isAlert5 ? 'bg-amber-500' : 'bg-fuchsia-600',
        pendingCount: pendingItems.length,
        urgentText:
          minDays <= 0
            ? 'Orden reagendada por 2da vez cuya fecha ya se cumplió (gestión en Semáforo Rojo)'
            : isAlert5
              ? `Orden reagendada por 2da vez en Alerta 5 Días (${minDays}d para entrega)`
              : 'Orden reagendada por 2da vez (conserva registro de 1ra y 2da fecha)',
      };
    }
  }

  // Cuando se visualiza específicamente la pestaña Reagendadas
  if (activeFilter === 'reagendado') {
    const reagendados = itemsSem.filter((s) => s.isReagendado);
    if (reagendados.length > 0) {
      const has2da = reagendados.some((s) => s.isReagendado2da);
      const minDays = Math.min(...reagendados.map((s) => s.remainingDays ?? 0));
      const isAlert5 = minDays >= 1 && minDays <= 5;
      const tag = has2da ? 'REAGENDADA 2DA VEZ' : 'REAGENDADA';
      return {
        nivel: minDays <= 0 ? 'rojo_vencido' : isAlert5 ? 'amarillo' : 'reagendado',
        badgeTitle:
          minDays === 0
            ? `${tag} • 🔴 VENCE HOY`
            : minDays < 0
              ? `${tag} • 🔴 VENCIDA (${Math.abs(minDays)}d)`
              : isAlert5
                ? `${tag} • 🟡 ALERTA 5 DÍAS (${minDays}d)`
                : `${tag} • 🟢 A TIEMPO (${minDays}d)`,
        badgeClass:
          minDays <= 0
            ? 'bg-rose-600 text-white border-purple-700 ring-2 ring-purple-300 shadow-sm font-black'
            : isAlert5
              ? 'bg-amber-100 text-amber-950 border-amber-400 ring-1 ring-purple-400 font-bold'
              : has2da
                ? 'bg-fuchsia-100 text-fuchsia-950 border-fuchsia-300 font-bold'
                : 'bg-purple-100 text-purple-900 border-purple-300 font-bold',
        lightClass: minDays <= 0 ? 'bg-white' : isAlert5 ? 'bg-amber-500' : has2da ? 'bg-fuchsia-600' : 'bg-purple-600',
        pendingCount: pendingItems.length,
        urgentText:
          minDays <= 0
            ? 'Orden reagendada cuya nueva fecha ya se cumplió (gestión en Semáforo Rojo)'
            : isAlert5
              ? `Orden reagendada en Alerta 5 Días (${minDays}d para entrega)`
              : 'Orden reagendada (bloqueada para asesores)',
      };
    }
  }

  // 1. Si algún ítem pendiente (normal o reagendado) vence HOY -> ROJO prioritario
  const rojosHoy = itemsSem.filter((s) => s.isRojo && s.remainingDays === 0);
  if (rojosHoy.length > 0) {
    const includesReag = rojosHoy.some((s) => s.isReagendado);
    const includes2da = rojosHoy.some((s) => s.isReagendado2da);
    return {
      nivel: 'rojo_hoy',
      badgeTitle: includes2da
        ? 'SEMÁFORO ROJO • REAG. 2DA HOY'
        : includesReag
          ? 'SEMÁFORO ROJO • REAGENDADA HOY'
          : 'SEMÁFORO ROJO: ¡VENCE HOY!',
      badgeClass: 'bg-rose-600 text-white border-rose-700 shadow-md animate-pulse font-black',
      lightClass: 'bg-white',
      pendingCount: pendingItems.length,
      urgentText: 'Repuesto(s) con fecha de entrega para HOY',
    };
  }

  // 2. Si algún ítem pendiente (normal o reagendado) ya está vencido -> ROJO vencido
  const rojosVencidos = itemsSem.filter((s) => s.isRojo && (s.remainingDays ?? 0) < 0);
  if (rojosVencidos.length > 0) {
    const includesReag = rojosVencidos.some((s) => s.isReagendado);
    const includes2da = rojosVencidos.some((s) => s.isReagendado2da);
    const maxOverdue = Math.max(...rojosVencidos.map((s) => Math.abs(s.remainingDays ?? 0)));
    return {
      nivel: 'rojo_vencido',
      badgeTitle: includes2da
        ? `SEMÁFORO ROJO • REAG. 2DA VENCIDA (${maxOverdue}d)`
        : includesReag
          ? `SEMÁFORO ROJO • REAG. VENCIDA (${maxOverdue}d)`
          : 'SEMÁFORO ROJO: ATRASADA',
      badgeClass: includesReag
        ? 'bg-rose-100 text-rose-900 border-rose-400 ring-1 ring-purple-400 font-bold'
        : 'bg-rose-100 text-rose-900 border-rose-300 font-bold',
      lightClass: 'bg-rose-600',
      pendingCount: pendingItems.length,
      urgentText: 'Repuesto(s) con fecha ofrecida o reagendada expirada',
    };
  }

  // 3. Si algún ítem (normal, 1er o 2do reagendamiento) está a 5 días o menos -> AMARILLO (ALERTA 5 DÍAS)
  const amarillos = itemsSem.filter((s) => s.nivel === 'amarillo');
  if (amarillos.length > 0) {
    const minDays = Math.min(...amarillos.map((s) => s.remainingDays || 5));
    const includesReag = amarillos.some((s) => s.isReagendado);
    const includes2da = amarillos.some((s) => s.isReagendado2da);
    return {
      nivel: 'amarillo',
      badgeTitle: includes2da
        ? `SEMÁFORO AMARILLO: ALERTA (${minDays}d) • REAG. 2DA`
        : includesReag
          ? `SEMÁFORO AMARILLO: ALERTA (${minDays}d) • REAG.`
          : `SEMÁFORO AMARILLO: ALERTA (${minDays}d)`,
      badgeClass: includes2da
        ? 'bg-amber-100 text-amber-950 border-amber-400 ring-1 ring-fuchsia-400 font-bold'
        : includesReag
          ? 'bg-amber-100 text-amber-950 border-amber-400 ring-1 ring-purple-400 font-bold'
          : 'bg-amber-100 text-amber-900 border-amber-300 font-bold',
      lightClass: 'bg-amber-500',
      pendingCount: pendingItems.length,
      urgentText: `Alerta: fecha ofrecida o reagendada a ${minDays} día(s)`,
    };
  }

  // 4. Todos los ítems pendientes tienen más de 5 días de margen -> VERDE (A TIEMPO)
  const minDays = Math.min(...itemsSem.map((s) => s.remainingDays || 99));
  const includesReag = itemsSem.some((s) => s.isReagendado);
  const includes2da = itemsSem.some((s) => s.isReagendado2da);
  return {
    nivel: 'verde',
    badgeTitle: includes2da
      ? `SEMÁFORO VERDE: A TIEMPO (${minDays}d) • REAG. 2DA`
      : includesReag
        ? `SEMÁFORO VERDE: A TIEMPO (${minDays}d) • REAG.`
        : `SEMÁFORO VERDE: A TIEMPO (${minDays}d)`,
    badgeClass: includes2da
      ? 'bg-emerald-50 text-emerald-900 border-emerald-300 ring-1 ring-fuchsia-400 font-semibold'
      : includesReag
        ? 'bg-emerald-50 text-emerald-900 border-emerald-300 ring-1 ring-purple-400 font-semibold'
        : 'bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold',
    lightClass: 'bg-emerald-500',
    pendingCount: pendingItems.length,
    urgentText: `A tiempo (${minDays} días de margen)`,
  };
};

// Formulario temporal de fila de repuesto dentro de un caso (SIN fecha de entrega en registro inicial)
interface FormRepuestoRow {
  tempId: string;
  codigo: string;
  descripcion: string;
  fechaOfrecida: string;
}

export const ImportacionesView: React.FC<ImportacionesViewProps> = React.memo(({
  importaciones,
  sellers,
  clients,
  selectedCompany = 'all',
  onSelectCompany,
  selectedSellerId = 'all',
  onSelectSeller,
  selectedMonth = getCurrentMonthString(),
  selectedDate = null,
  onAddImportacion,
  onMarkItemDelivered,
  onCancelItem,
  onDeleteItem,
  onUpdateOrderSellerCompany,
  onSaveItemAccionEjecutada,
  onDeleteImportacion,
}) => {
  // Filtro principal por Semáforo / Estado
  const [semaforoFilter, setSemaforoFilter] = useState<SemaforoFilterType>('todos');
  const [localSellerFilter, setLocalSellerFilter] = useState<SellerId | 'all'>(selectedSellerId);
  const [localCompanyFilter, setLocalCompanyFilter] = useState<CompanyFilter>(selectedCompany);
  const [searchQuery, setSearchQuery] = useState('');
  const [clientFilter, setClientFilter] = useState('all');

  // Sincronizar filtros locales cuando cambian los filtros globales del menú superior
  useEffect(() => {
    setLocalCompanyFilter(selectedCompany);
  }, [selectedCompany]);

  useEffect(() => {
    setLocalSellerFilter(selectedSellerId);
  }, [selectedSellerId]);

  // Modal 1: Registrar Nuevo Caso de Importación
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Campos principales del Formulario: 1.- Asesor, 2.- Aseguradora (Base CRM), 3.- PLACA del Caso
  const [formSellerId, setFormSellerId] = useState<SellerId>('jorge');
  const [formClientId, setFormClientId] = useState<string>(() => clients.find((c) => !isClientBlocked(c))?.id || '');
  const [authorizedBlockedClientIds, setAuthorizedBlockedClientIds] = useState<string[]>([]);
  const [pendingBlockedClient, setPendingBlockedClient] = useState<Client | null>(null);
  const [formPlaca, setFormPlaca] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    setAuthorizedBlockedClientIds([]);
    setPendingBlockedClient(null);
    if (isCreateModalOpen) {
      setFormClientId((prev) => {
        const current = clients.find((c) => c.id === prev);
        if (current && !isClientBlocked(current)) return prev;
        return clients.find((c) => !isClientBlocked(c))?.id || '';
      });
    }
  }, [isCreateModalOpen]);

  // Filas desplegables de repuestos para el caso (sin fecha de entrega inicial)
  const [repuestoRows, setRepuestoRows] = useState<FormRepuestoRow[]>([
    {
      tempId: 'row-1',
      codigo: '',
      descripcion: '',
      fechaOfrecida: (() => {
        const d = new Date();
        d.setDate(d.getDate() + 7);
        return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(d);
      })(),
    },
  ]);

  // Modal 2: Registrar Fecha de Entrega Real POR ÍTEM individual
  const [deliveryTarget, setDeliveryTarget] = useState<{
    importacionId: string;
    item: ImportacionRepuestoItem;
    placa: string;
    aseguradora: string;
  } | null>(null);
  const [deliveryDate, setDeliveryDate] = useState(getTodayEcuador());
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [deliveryError, setDeliveryError] = useState('');
  const [isSavingDelivery, setIsSavingDelivery] = useState(false);

  // Modal 2B: Cancelar ÍTEM Individual (Protegido con Contraseña de Supervisor)
  const [cancelTarget, setCancelTarget] = useState<{
    importacionId: string;
    item: ImportacionRepuestoItem;
    placa: string;
    aseguradora: string;
  } | null>(null);
  const [cancelMotivo, setCancelMotivo] = useState('');
  const [cancelSupervisorCode, setCancelSupervisorCode] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [isSavingCancel, setIsSavingCancel] = useState(false);

  // Modal 2C: Eliminar ÍTEM Individual (Protegido con Contraseña de Supervisor)
  const [itemToDeleteSingle, setItemToDeleteSingle] = useState<{
    importacionId: string;
    item: ImportacionRepuestoItem;
    placa: string;
    aseguradora: string;
    isLastItem: boolean;
  } | null>(null);
  const [deleteItemSupervisorCode, setDeleteItemSupervisorCode] = useState('');
  const [deleteItemError, setDeleteItemError] = useState('');
  const [isDeletingSingleItem, setIsDeletingSingleItem] = useState(false);

  // Modal 2D: Modificar Vendedor y Empresa de Orden (Protegido con Contraseña de Supervisor)
  const [orderToEditSeller, setOrderToEditSeller] = useState<ConsolidatedImportacionItem | null>(null);
  const [editSellerId, setEditSellerId] = useState<SellerId>('jorge');
  const [editDealerCompany, setEditDealerCompany] = useState<DealerCompany>('Surmotor');
  const [editOrderSupervisorCode, setEditOrderSupervisorCode] = useState('');
  const [editOrderError, setEditOrderError] = useState('');
  const [isSavingOrderEdit, setIsSavingOrderEdit] = useState(false);

  // Modal 3: Eliminación Protegida de Caso con Código de Administrador
  const [itemToDelete, setItemToDelete] = useState<ConsolidatedImportacionItem | null>(null);
  const [adminCodeInput, setAdminCodeInput] = useState('');
  const [adminCodeError, setAdminCodeError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  // Control de órdenes desplegadas (repuestos colapsados por defecto hasta que el usuario los despliegue)
  const [expandedOrders, setExpandedOrders] = useState<Record<string, boolean>>({});
  const toggleOrderExpanded = (ordenId: string) => {
    setExpandedOrders((prev) => ({ ...prev, [ordenId]: !prev[ordenId] }));
  };

  // Modal 5: Registrar / Editar (Admin) ACCIÓN EJECUTADA, NUEVA FECHA y FOTO CORREO por ítem
  const [accionTarget, setAccionTarget] = useState<{
    importacionId: string;
    item: ImportacionRepuestoItem;
    placa: string;
    aseguradora: string;
    sellerName: string;
    semLabel: string;
    isEditMode: boolean;
  } | null>(null);
  const [accionText, setAccionText] = useState('');
  const [accionNuevaFecha, setAccionNuevaFecha] = useState(getTomorrowEcuador());
  const [accionAdvisorName, setAccionAdvisorName] = useState('');
  const [accionFotoCorreo, setAccionFotoCorreo] = useState('');
  const [accionFotoCorreoNombre, setAccionFotoCorreoNombre] = useState('');
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [accionAdminCode, setAccionAdminCode] = useState('');
  const [accionError, setAccionError] = useState('');
  const [isSavingAccion, setIsSavingAccion] = useState(false);

  // Lightbox para ver fotografía del correo enviado al seguro en tamaño completo
  const [photoPreview, setPhotoPreview] = useState<{ src: string; title: string; subtitle?: string } | null>(null);
  const [photoZoomIndex, setPhotoZoomIndex] = useState(0);
  const [photoLoadError, setPhotoLoadError] = useState(false);

  const openPhotoPreview = (preview: { src: string; title: string; subtitle?: string }) => {
    setPhotoZoomIndex(0);
    setPhotoLoadError(false);
    setPhotoPreview(preview);
  };

  // Cliente seleccionado en el formulario para mostrar su foto como guía
  const selectedFormClient = useMemo(() => {
    return formClientId ? clients.find((c) => c.id === formClientId) || null : null;
  }, [clients, formClientId]);

  const handleFormClientChange = (nextClientId: string) => {
    if (!nextClientId) {
      setFormClientId('');
      setFormError('');
      return;
    }
    const target = clients.find((c) => c.id === nextClientId);
    if (target && isClientBlocked(target) && !authorizedBlockedClientIds.includes(target.id)) {
      setPendingBlockedClient(target);
      return;
    }
    setFormError('');
    setFormClientId(nextClientId);
  };

  // Placa normalizada y validada (exactamente 7 caracteres)
  const isPlacaValid = formPlaca.trim().length === 7;

  // Manejo de cambio en campo PLACA (máximo 7 caracteres, mayúsculas, sin espacios ni símbolos)
  const handlePlacaChange = (val: string) => {
    const cleaned = val.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
    setFormPlaca(cleaned);
  };

  // Agregar fila adicional de repuesto al caso
  const handleAddRepuestoRow = () => {
    const defaultOfrecida = new Date();
    defaultOfrecida.setDate(defaultOfrecida.getDate() + 7);
    const dateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(defaultOfrecida);

    setRepuestoRows((prev) => [
      ...prev,
      {
        tempId: `row-${Date.now()}-${Math.random()}`,
        codigo: '',
        descripcion: '',
        fechaOfrecida: dateStr,
      },
    ]);
  };

  // Eliminar fila de repuesto antes de guardar
  const handleRemoveRepuestoRow = (tempId: string) => {
    if (repuestoRows.length <= 1) {
      setFormError('Debe existir al menos un ítem o repuesto para registrar el caso.');
      return;
    }
    setRepuestoRows((prev) => prev.filter((r) => r.tempId !== tempId));
  };

  // Actualizar un campo de una fila de repuesto
  const handleUpdateRepuestoRow = (tempId: string, field: keyof FormRepuestoRow, value: string) => {
    setRepuestoRows((prev) =>
      prev.map((row) => (row.tempId === tempId ? { ...row, [field]: value } : row))
    );
  };

  // Envío del Formulario de Registro de Caso (SIN fecha de entrega)
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (formPlaca.length !== 7) {
      setFormError('La PLACA del caso debe contener exactamente 7 caracteres alfanuméricos (ej: PCH1234).');
      return;
    }

    if (!formClientId) {
      setFormError('Por favor selecciona una Aseguradora / Cliente de la base compartida del CRM.');
      return;
    }

    // Validar filas de repuestos
    for (let i = 0; i < repuestoRows.length; i++) {
      const row = repuestoRows[i];
      if (!row.codigo.trim()) {
        setFormError(`Por favor completa el CÓDIGO en el ítem #${i + 1}.`);
        return;
      }
      if (!row.descripcion.trim()) {
        setFormError(`Por favor completa la DESCRIPCIÓN en el ítem #${i + 1}.`);
        return;
      }
      if (!row.fechaOfrecida) {
        setFormError(`Por favor selecciona la FECHA OFRECIDA en el ítem #${i + 1}.`);
        return;
      }
    }

    const sellerObj = sellers.find((s) => s.id === formSellerId) || sellers[0];
    const clientObj = clients.find((c) => c.id === formClientId);
    if (!clientObj) {
      setFormError('Por favor selecciona una Aseguradora / Cliente válida del CRM.');
      return;
    }
    if (isClientBlocked(clientObj) && !authorizedBlockedClientIds.includes(clientObj.id)) {
      setPendingBlockedClient(clientObj);
      return;
    }
    const dealerCompany: DealerCompany = sellerObj.dealerCompany || (sellerObj.id === 'rodolfo' ? 'Lanzoty' : 'Surmotor');

    const nowIso = new Date().toISOString();

    // Todos los ítems inician como 'pendiente' sin fecha de entrega y con fecha de registro automática no editable
    const mappedItems: ImportacionRepuestoItem[] = repuestoRows.map((r, idx) => ({
      id: `rep-${Date.now()}-${idx}`,
      codigo: r.codigo.trim(),
      descripcion: r.descripcion.trim(),
      fechaOfrecida: r.fechaOfrecida,
      status: 'pendiente',
      createdAt: nowIso,
    }));

    setIsSubmitting(true);
    try {
      await onAddImportacion({
        sellerId: formSellerId,
        sellerName: sellerObj.name,
        dealerCompany,
        clientId: clientObj.id,
        aseguradora: clientObj.company || clientObj.name,
        clientPhoto: clientObj.photo || resolveClientPhoto(clientObj),
        placa: formPlaca,
        items: mappedItems,
        // Compatibilidad retroactiva
        codigo: mappedItems[0]?.codigo,
        descripcion: mappedItems[0]?.descripcion,
        fechaEntregaOfrecida: mappedItems[0]?.fechaOfrecida,
        status: 'pendiente',
      });

      // Limpiar formulario
      setFormPlaca('');
      const defaultOfrecida = new Date();
      defaultOfrecida.setDate(defaultOfrecida.getDate() + 7);
      const dateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(defaultOfrecida);
      setRepuestoRows([
        {
          tempId: 'row-1',
          codigo: '',
          descripcion: '',
          fechaOfrecida: dateStr,
        },
      ]);
      setIsCreateModalOpen(false);
    } catch (err: any) {
      setFormError(err.message || 'Error al guardar el caso de importación.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Envío de Registro de Entrega Real POR ÍTEM individual
  const handleSaveDeliverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveryTarget) return;
    setDeliveryError('');

    if (!deliveryDate) {
      setDeliveryError('Por favor selecciona la fecha de entrega de este ítem.');
      return;
    }

    // Regla estricta: NO puede ser inferior a la fecha del día en curso
    const today = getTodayEcuador();
    if (deliveryDate < today) {
      setDeliveryError(`La fecha de entrega no puede ser inferior a la fecha del día en curso (${today}).`);
      return;
    }

    setIsSavingDelivery(true);
    try {
      await onMarkItemDelivered(
        deliveryTarget.importacionId,
        deliveryTarget.item.id,
        deliveryDate,
        deliveryNotes.trim()
      );
      setDeliveryTarget(null);
      setDeliveryNotes('');
      setDeliveryError('');
    } catch (err: any) {
      setDeliveryError(err.message || 'Error al registrar la fecha de entrega del ítem.');
    } finally {
      setIsSavingDelivery(false);
    }
  };

  // Envío de Cancelación de ÍTEM Individual (con contraseña de supervisor y fecha automática de hoy)
  const handleCancelItemSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget || !onCancelItem) return;
    setCancelError('');

    if (!cancelMotivo.trim()) {
      setCancelError('Por favor ingresa el motivo de cancelación de este ítem.');
      return;
    }

    if (cancelSupervisorCode.trim() !== '2222') {
      setCancelError('Contraseña de supervisor incorrecta. Solo un supervisor autorizado puede cancelar ítems.');
      return;
    }

    setIsSavingCancel(true);
    try {
      await onCancelItem(
        cancelTarget.importacionId,
        cancelTarget.item.id,
        cancelMotivo.trim(),
        cancelSupervisorCode.trim()
      );
      setCancelTarget(null);
      setCancelMotivo('');
      setCancelSupervisorCode('');
      setCancelError('');
    } catch (err: any) {
      setCancelError(err.message || 'Error al cancelar el ítem.');
    } finally {
      setIsSavingCancel(false);
    }
  };

  // Envío de Eliminación de ÍTEM Individual (con contraseña de supervisor)
  const handleDeleteSingleItemSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemToDeleteSingle || !onDeleteItem) return;
    setDeleteItemError('');

    if (deleteItemSupervisorCode.trim() !== '2222') {
      setDeleteItemError('Contraseña de supervisor incorrecta. Solo un supervisor autorizado puede eliminar ítems.');
      return;
    }

    setIsDeletingSingleItem(true);
    try {
      await onDeleteItem(
        itemToDeleteSingle.importacionId,
        itemToDeleteSingle.item.id,
        deleteItemSupervisorCode.trim()
      );
      setItemToDeleteSingle(null);
      setDeleteItemSupervisorCode('');
      setDeleteItemError('');
    } catch (err: any) {
      setDeleteItemError(err.message || 'Error al eliminar el ítem.');
    } finally {
      setIsDeletingSingleItem(false);
    }
  };

  // Envío de Modificación de Vendedor y Empresa de la Orden (con contraseña de supervisor)
  const handleEditOrderSellerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderToEditSeller || !onUpdateOrderSellerCompany) return;
    setEditOrderError('');

    if (editOrderSupervisorCode.trim() !== '2222') {
      setEditOrderError('Contraseña de supervisor incorrecta. Solo un supervisor autorizado puede modificar vendedor y empresa.');
      return;
    }

    setIsSavingOrderEdit(true);
    try {
      const targetIds =
        orderToEditSeller._sourceIds && orderToEditSeller._sourceIds.length > 0
          ? orderToEditSeller._sourceIds
          : [orderToEditSeller.id];
      await onUpdateOrderSellerCompany(
        targetIds,
        editSellerId,
        editDealerCompany,
        editOrderSupervisorCode.trim()
      );
      setOrderToEditSeller(null);
      setEditOrderSupervisorCode('');
      setEditOrderError('');
    } catch (err: any) {
      setEditOrderError(err.message || 'Error al actualizar vendedor y empresa.');
    } finally {
      setIsSavingOrderEdit(false);
    }
  };

  // Manejo de carga y compresión de fotografía del correo enviado al seguro
  const handleEmailPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAccionError('');
    setIsProcessingPhoto(true);
    try {
      const { dataUrl, name } = await compressEmailImage(file);
      setAccionFotoCorreo(dataUrl);
      setAccionFotoCorreoNombre(name);
    } catch (err: any) {
      setAccionError(err.message || 'No se pudo procesar la fotografía del correo.');
    } finally {
      setIsProcessingPhoto(false);
      e.target.value = '';
    }
  };

  // Envío de Registro o Edición (con contraseña de administrador para reagendadas)
  const handleSaveAccionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accionTarget || !onSaveItemAccionEjecutada) return;
    setAccionError('');

    const hasExistingData = Boolean(
      accionTarget.isEditMode ||
      accionTarget.item.accionEjecutada ||
      accionTarget.item.nuevaFechaEntrega ||
      accionTarget.item.accionFotoCorreo
    );

    const targetEffectiveDate = getEffectiveTargetDate(accionTarget.item);
    const isOverdueNotManagedSameDay = Boolean(targetEffectiveDate && getDiffDaysFromToday(targetEffectiveDate) < 0);
    const requiresAdmin = hasExistingData || isOverdueNotManagedSameDay;

    if (requiresAdmin) {
      if (accionAdminCode.trim() !== '2222') {
        setAccionError(
          hasExistingData
            ? 'Contraseña de administrador incorrecta. Las órdenes reagendadas no pueden volver a reagendarse sin autorización.'
            : 'Contraseña de administrador incorrecta. Al no gestionarse el mismo día de su fecha ofrecida, requiere clave de administrador.'
        );
        return;
      }
    } else {
      // Primer registro: habilitado cuando el semáforo rojo o amarillo está encendido para el ítem
      const semCheck = getItemSemaforo(accionTarget.item);
      if (semCheck.nivel !== 'rojo_hoy' && semCheck.nivel !== 'rojo_vencido' && semCheck.nivel !== 'amarillo') {
        setAccionError('Esta actividad solo está habilitada cuando el semáforo rojo o amarillo está encendido para el ítem.');
        return;
      }
    }

    if (!accionText.trim()) {
      setAccionError('El campo ACCIÓN EJECUTADA es obligatorio.');
      return;
    }

    const today = getTodayEcuador();
    if (!accionNuevaFecha) {
      setAccionError('La NUEVA FECHA DE ENTREGA es obligatoria.');
      return;
    }

    if (accionNuevaFecha <= today) {
      setAccionError(`La NUEVA FECHA DE ENTREGA debe ser posterior al día de hoy (${today}) para salir de la alerta del semáforo y reiniciar el conteo.`);
      return;
    }

    if (!accionFotoCorreo.trim()) {
      setAccionError('Es obligatorio subir la fotografía del correo electrónico enviado al seguro.');
      return;
    }

    setIsSavingAccion(true);
    try {
      await onSaveItemAccionEjecutada(
        accionTarget.importacionId,
        accionTarget.item.id,
        accionText.trim(),
        accionNuevaFecha,
        accionFotoCorreo,
        accionFotoCorreoNombre || 'correo-seguro.jpg',
        accionAdvisorName.trim() || accionTarget.sellerName,
        requiresAdmin ? accionAdminCode.trim() : undefined
      );
      setAccionTarget(null);
      setAccionText('');
      setAccionNuevaFecha(getTomorrowEcuador());
      setAccionFotoCorreo('');
      setAccionFotoCorreoNombre('');
      setAccionAdminCode('');
      setAccionError('');
    } catch (err: any) {
      setAccionError(err.message || 'Error al registrar la acción ejecutada.');
    } finally {
      setIsSavingAccion(false);
    }
  };

  // Confirmar Eliminación de Orden con Código de Administrador
  const handleConfirmAdminDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminCodeError('');

    if (adminCodeInput.trim() !== '2222') {
      setAdminCodeError('Código de administrador incorrecto. Solo el administrador autorizado puede eliminar órdenes.');
      return;
    }

    if (!itemToDelete) return;

    setIsDeleting(true);
    try {
      const idsToDelete = itemToDelete._sourceIds && itemToDelete._sourceIds.length > 0
        ? itemToDelete._sourceIds
        : [itemToDelete.id];
      for (const docId of idsToDelete) {
        await onDeleteImportacion(docId, adminCodeInput.trim());
      }
      setItemToDelete(null);
      setAdminCodeInput('');
    } catch (err: any) {
      setAdminCodeError(err.message || 'Error al eliminar la orden.');
    } finally {
      setIsDeleting(false);
    }
  };

  // 0) Consolidar órdenes activas con la misma PLACA para evitar duplicidad de órdenes por placa
  const consolidatedImportaciones = useMemo<ConsolidatedImportacionItem[]>(() => {
    const sorted = [...importaciones].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    const activeByPlaca = new Map<string, ConsolidatedImportacionItem>();
    const result: ConsolidatedImportacionItem[] = [];

    sorted.forEach((imp) => {
      const rawItems: ImportacionRepuestoItem[] =
        imp.items && imp.items.length > 0
          ? imp.items
          : imp.codigo
          ? [
              {
                id: `legacy-${imp.id}`,
                codigo: imp.codigo || imp.item || 'N/A',
                descripcion: imp.descripcion || '',
                fechaOfrecida: imp.fechaEntregaOfrecida || getTodayEcuador(),
                fechaEntrega: imp.fechaEntregaReal,
                diasDiferencia: calculateDaysDifference(imp.fechaEntregaOfrecida || '', imp.fechaEntregaReal) || undefined,
                status: imp.status,
              },
            ]
          : [];

      const taggedItems: ConsolidatedRepuestoItem[] = rawItems.map((it) => ({
        ...it,
        _sourceImportacionId: imp.id,
      }));

      const placaKey = (imp.placa || '').trim().toUpperCase();
      const hasPending = taggedItems.length > 0
        ? taggedItems.some((it) => it.status !== 'entregado' && it.status !== 'cancelado')
        : imp.status !== 'entregado' && imp.status !== 'cancelado';

      if (placaKey && hasPending) {
        const existing = activeByPlaca.get(placaKey);
        if (existing) {
          const existingIds = new Set((existing.items || []).map((x) => x.id));
          const mergedItems = [
            ...(existing.items || []),
            ...taggedItems.filter((x) => !existingIds.has(x.id)),
          ];
          existing.items = mergedItems;
          existing._sourceIds = [...(existing._sourceIds || [existing.id]), imp.id];
        } else {
          const entry: ConsolidatedImportacionItem = {
            ...imp,
            items: taggedItems,
            _sourceIds: [imp.id],
          };
          activeByPlaca.set(placaKey, entry);
          result.push(entry);
        }
      } else {
        result.push({
          ...imp,
          items: taggedItems,
          _sourceIds: [imp.id],
        });
      }
    });

    return result;
  }, [importaciones]);

  const existingActiveForPlaca = useMemo(() => {
    if (!isPlacaValid) return undefined;
    const key = formPlaca.trim().toUpperCase();
    return consolidatedImportaciones.find((imp) => {
      if ((imp.placa || '').trim().toUpperCase() !== key) return false;
      const items = imp.items || [];
      return items.length > 0
        ? items.some((it) => it.status !== 'entregado' && it.status !== 'cancelado')
        : imp.status !== 'entregado' && imp.status !== 'cancelado';
    });
  }, [consolidatedImportaciones, formPlaca, isPlacaValid]);

  const isHistoricalMonthFilter = Boolean(selectedMonth && selectedMonth !== 'all' && !isCurrentMonth(selectedMonth));

  // 1) Filtros base (Placa, Código, Descripción, Asesor, Empresa, Cliente/Aseguradora, Mes histórico o Día específico)
  // Se aplican a TODO, incluyendo todos los cuadros de Contadores y la lista de Órdenes
  const baseFilteredImportaciones = useMemo(() => {
    return consolidatedImportaciones.filter((imp) => {
      // Filtro de Día Específico (cualquier movimiento ocurrido ese día)
      if (selectedDate) {
        if (!importacionHasMovementOnDate(imp, selectedDate)) return false;
      } else if (isHistoricalMonthFilter && selectedMonth) {
        // Filtro de Mes Histórico (solo cuando el usuario consulta un mes pasado específico)
        const matchesMonth =
          (imp.createdAt && imp.createdAt.startsWith(selectedMonth)) ||
          (imp.fechaEntregaOfrecida && imp.fechaEntregaOfrecida.startsWith(selectedMonth)) ||
          (imp.fechaEntregaReal && imp.fechaEntregaReal.startsWith(selectedMonth)) ||
          (imp.items || []).some(
            (it) =>
              (it.fechaOfrecida && it.fechaOfrecida.startsWith(selectedMonth)) ||
              (it.createdAt && it.createdAt.startsWith(selectedMonth)) ||
              (it.fechaEntrega && it.fechaEntrega.startsWith(selectedMonth)) ||
              (it.fechaCancelacion && it.fechaCancelacion.startsWith(selectedMonth))
          );
        if (!matchesMonth) return false;
      }

      // Filtro de Asesor
      if (localSellerFilter !== 'all' && imp.sellerId !== localSellerFilter) return false;

      // Filtro de Empresa
      if (localCompanyFilter !== 'all' && imp.dealerCompany !== localCompanyFilter) return false;

      // Filtro de Aseguradora / Cliente
      if (clientFilter !== 'all') {
        const matchesClient = imp.clientId === clientFilter || imp.aseguradora.toLowerCase().includes(clientFilter.toLowerCase());
        if (!matchesClient) return false;
      }

      // Buscador libre (Placa, Orden, Código, Descripción, Aseguradora, Asesor)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchPlaca = (imp.placa || '').toLowerCase().includes(q);
        const matchAseg = (imp.aseguradora || '').toLowerCase().includes(q);
        const matchSeller = (imp.sellerName || '').toLowerCase().includes(q);
        const matchItems = (imp.items || []).some(
          (it) => it.codigo.toLowerCase().includes(q) || it.descripcion.toLowerCase().includes(q)
        );
        const matchOldCodigo = (imp.codigo || imp.item || '').toLowerCase().includes(q);
        const matchOldDesc = (imp.descripcion || '').toLowerCase().includes(q);

        if (!matchPlaca && !matchAseg && !matchSeller && !matchItems && !matchOldCodigo && !matchOldDesc) {
          return false;
        }
      }

      return true;
    });
  }, [consolidatedImportaciones, selectedDate, isHistoricalMonthFilter, selectedMonth, localSellerFilter, localCompanyFilter, clientFilter, searchQuery]);

  // 2) Métricas y Estadísticas Dinámicas (sobre los filtros activos) con ÓRDENES y REPUESTOS en cada cuadro
  // Los ítems CANCELADOS se registran en su contador aparte y NO forman parte de los contadores ni semáforos activos.
  const stats = useMemo(() => {
    const totalOrdenes = baseFilteredImportaciones.length;
    let totalItems = 0; // Ítems activos (excluye cancelados)
    let itemsPendientes = 0;
    let itemsEntregados = 0;
    let itemsCancelados = 0;
    let ordenesConCancelados = 0;
    let totalDiasDemoraEntregados = 0;
    let contadorEntregadosConCalculo = 0;

    let ordenesVencenHoy = 0;
    let repuestosOrdenesVencenHoy = 0;

    let ordenesAlertas5Dias = 0;
    let repuestosOrdenesAlertas5Dias = 0;

    let ordenesATiempo = 0;
    let repuestosOrdenesATiempo = 0;

    let ordenesReagendadas = 0;
    let repuestosOrdenesReagendadas = 0;

    let ordenesReagendadas2da = 0;
    let repuestosOrdenesReagendadas2da = 0;

    let ordenesEntregadas = 0;
    let repuestosOrdenesEntregadas = 0;

    baseFilteredImportaciones.forEach((imp) => {
      const itemsList = imp.items && imp.items.length > 0 ? imp.items : (
        imp.codigo ? [{
          id: imp.id,
          codigo: imp.codigo || imp.item || 'N/A',
          descripcion: imp.descripcion || '',
          fechaOfrecida: imp.fechaEntregaOfrecida || '',
          fechaEntrega: imp.fechaEntregaReal,
          diasDiferencia: calculateDaysDifference(imp.fechaEntregaOfrecida || '', imp.fechaEntregaReal) || undefined,
          status: imp.status,
        }] : []
      );

      let hasRojoHoy = false;
      let countRojoHoy = 0;
      let hasAlerta5 = false;
      let countAlerta5 = 0;
      let hasATiempo = false;
      let countATiempo = 0;
      let hasReagendado = false;
      let countReagendado = 0;
      let hasReagendado2da = false;
      let countReagendado2da = 0;
      let hasEntregado = false;
      let countEntregado = 0;
      let hasCancelado = false;

      // Evaluar el semáforo por CADA ÍTEM individual.
      // Si un ítem está CANCELADO, suma únicamente al contador aparte de cancelados y sale de contadores/semáforos.
      itemsList.forEach((it) => {
        if (it.status === 'cancelado') {
          itemsCancelados++;
          hasCancelado = true;
          return;
        }

        totalItems++;
        const itemSem = getItemSemaforo(it);

        if (itemSem.isReagendado) {
          hasReagendado = true;
          countReagendado++;
        }

        if (itemSem.isReagendado2da) {
          hasReagendado2da = true;
          countReagendado2da++;
        }

        if (itemSem.isRojo) {
          hasRojoHoy = true;
          countRojoHoy++;
        } else if (itemSem.nivel === 'amarillo') {
          hasAlerta5 = true;
          countAlerta5++;
        } else if (itemSem.nivel === 'verde') {
          hasATiempo = true;
          countATiempo++;
        } else if (itemSem.nivel === 'entregado') {
          hasEntregado = true;
          countEntregado++;
        }

        if (it.status === 'entregado') {
          itemsEntregados++;
          const diff = it.diasDiferencia !== undefined ? it.diasDiferencia : calculateDaysDifference(getEffectiveTargetDate(it), it.fechaEntrega);
          if (diff !== null && diff !== undefined) {
            totalDiasDemoraEntregados += diff;
            contadorEntregadosConCalculo++;
          }
        } else {
          itemsPendientes++;
        }
      });

      if (hasRojoHoy) {
        ordenesVencenHoy++;
        repuestosOrdenesVencenHoy += countRojoHoy;
      }
      if (hasReagendado) {
        ordenesReagendadas++;
        repuestosOrdenesReagendadas += countReagendado;
      }
      if (hasReagendado2da) {
        ordenesReagendadas2da++;
        repuestosOrdenesReagendadas2da += countReagendado2da;
      }
      if (hasAlerta5) {
        ordenesAlertas5Dias++;
        repuestosOrdenesAlertas5Dias += countAlerta5;
      }
      if (hasATiempo) {
        ordenesATiempo++;
        repuestosOrdenesATiempo += countATiempo;
      }
      if (hasEntregado) {
        ordenesEntregadas++;
        repuestosOrdenesEntregadas += countEntregado;
      }
      if (hasCancelado) {
        ordenesConCancelados++;
      }
    });

    const promedioGlobalDemora = contadorEntregadosConCalculo > 0 
      ? Number((totalDiasDemoraEntregados / contadorEntregadosConCalculo).toFixed(1))
      : 0;

    return {
      totalOrdenes,
      totalItems,
      itemsPendientes,
      itemsEntregados,
      itemsCancelados,
      ordenesConCancelados,
      ordenesVencenHoy,
      repuestosOrdenesVencenHoy,
      ordenesAlertas5Dias,
      repuestosOrdenesAlertas5Dias,
      ordenesATiempo,
      repuestosOrdenesATiempo,
      ordenesReagendadas,
      repuestosOrdenesReagendadas,
      ordenesReagendadas2da,
      repuestosOrdenesReagendadas2da,
      ordenesEntregadas,
      repuestosOrdenesEntregadas,
      promedioGlobalDemora,
      entregadosCalculados: contadorEntregadosConCalculo,
    };
  }, [baseFilteredImportaciones]);

  // 3) Lista final de Órdenes filtrada por ítems que coinciden con la pestaña de Semáforo activa
  const filteredImportaciones = useMemo(() => {
    return baseFilteredImportaciones.filter((imp) => {
      if (semaforoFilter === 'todos') return true;

      const itemsList = imp.items && imp.items.length > 0 ? imp.items : (
        imp.codigo ? [{
          id: imp.id,
          codigo: imp.codigo || imp.item || 'N/A',
          descripcion: imp.descripcion || '',
          fechaOfrecida: imp.fechaEntregaOfrecida || '',
          fechaEntrega: imp.fechaEntregaReal,
          diasDiferencia: calculateDaysDifference(imp.fechaEntregaOfrecida || '', imp.fechaEntregaReal) || undefined,
          status: imp.status,
        }] : []
      );

      return itemsList.some((it) => itemMatchesSemaforoFilter(it, semaforoFilter));
    }).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [baseFilteredImportaciones, semaforoFilter]);

  return (
    <div className="space-y-4 sm:space-y-6 w-full min-w-0">
      {/* FILTROS Y CONTROLES (UBICADOS SOBRE LOS CUADROS DE CONTADORES Y APLICADOS A TODO) */}
      <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3.5">
        
        {/* Buscador, Filtros Secundarios y Botón REGISTRAR IMPORTACION */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[minmax(200px,1.4fr)_minmax(140px,1fr)_minmax(150px,1fr)_minmax(160px,1fr)_auto] items-center gap-2.5">
          
          {/* Búsqueda por Placa, Orden, Código, Repuesto */}
          <div className="relative min-w-0 sm:col-span-2 lg:col-span-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar placa, código, repuesto..."
              className="w-full min-h-[42px] sm:min-h-[38px] pl-9 pr-9 py-2 text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-slate-50/50"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filtro por Asesor */}
          <select
            value={localSellerFilter}
            onChange={(e) => {
              const next = e.target.value as SellerId | 'all';
              setLocalSellerFilter(next);
              if (onSelectSeller) onSelectSeller(next);
            }}
            className="w-full min-w-0 min-h-[42px] sm:min-h-[38px] px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white cursor-pointer"
          >
            <option value="all">👤 Todos los Asesores ({sellers.length})</option>
            {sellers
              .filter((s) => localCompanyFilter === 'all' || s.dealerCompany === localCompanyFilter)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.dealerCompany})
                </option>
              ))}
          </select>

          {/* Filtro por Empresa */}
          <select
            value={localCompanyFilter}
            onChange={(e) => {
              const next = e.target.value as CompanyFilter;
              setLocalCompanyFilter(next);
              setLocalSellerFilter('all');
              if (onSelectCompany) onSelectCompany(next);
            }}
            className="w-full min-w-0 min-h-[42px] sm:min-h-[38px] px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white cursor-pointer"
          >
            <option value="all">🏢 Todas las Empresas (Surmotor & Lanzoty)</option>
            <option value="Surmotor">🚗 Surmotor</option>
            <option value="Lanzoty">🚀 Lanzoty</option>
          </select>

          {/* Filtro por Aseguradora (Tomada de la base compartida de clientes con fotos) */}
          <select
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            className="w-full min-w-0 min-h-[42px] sm:min-h-[38px] px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white cursor-pointer font-medium sm:col-span-2 lg:col-span-1"
          >
            <option value="all">🛡️ Todas las Aseguradoras ({clients.length} Clientes CRM)</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.company || c.name}
              </option>
            ))}
          </select>

          {/* Botón Sombreado REGISTRAR IMPORTACION */}
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setIsCreateModalOpen(true);
            }}
            className="w-full sm:col-span-2 lg:col-span-1 lg:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-700 via-blue-600 to-cyan-600 hover:from-indigo-600 hover:via-blue-500 hover:to-cyan-500 text-white text-xs font-extrabold tracking-wide flex items-center justify-center gap-1.5 shadow-lg shadow-indigo-700/35 ring-2 ring-indigo-300/70 transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-98"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>REGISTRAR IMPORTACION</span>
          </button>

        </div>

        {selectedDate && (
          <div className="flex items-start sm:items-center gap-2 px-3 py-2 rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-900 text-xs font-semibold">
            <Calendar className="w-3.5 h-3.5 text-cyan-700 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              Filtrado por movimientos del día {selectedDate}: creación, fecha ofrecida, reagendamiento, entrega o cancelación
            </span>
          </div>
        )}

        {!selectedDate && isHistoricalMonthFilter && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
            <Calendar className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span>Filtrado por periodo histórico: {formatMonthSpanish(selectedMonth)}</span>
          </div>
        )}

        {/* Pestañas de Semáforo: Grid 2 columnas en celular para no desbordarse, flex-wrap en pantallas grandes */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 border-t border-slate-100 pt-3">
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-1.5 p-1.5 bg-slate-100 rounded-xl w-full lg:w-auto">
            <button
              type="button"
              onClick={() => setSemaforoFilter('todos')}
              className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-1 text-center ${
                semaforoFilter === 'todos' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Todas ({stats.totalOrdenes})</span>
            </button>
            <button
              type="button"
              onClick={() => setSemaforoFilter('rojo_hoy')}
              className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-1 text-center ${
                stats.ordenesVencenHoy > 0 ? 'animate-pulse ' : ''
              }${
                semaforoFilter === 'rojo_hoy' 
                  ? 'bg-rose-600 text-white shadow-xs font-black' 
                  : stats.ordenesVencenHoy > 0 
                    ? 'bg-rose-50 text-rose-700 font-bold hover:bg-rose-100' 
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className={`w-2 h-2 rounded-full inline-block shrink-0 ${semaforoFilter === 'rojo_hoy' ? 'bg-white' : 'bg-rose-500'}`}></span>
              <span>🔴 Vencen HOY ({stats.ordenesVencenHoy})</span>
            </button>
            <button
              type="button"
              onClick={() => setSemaforoFilter('amarillo')}
              className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-1 text-center ${
                stats.ordenesAlertas5Dias > 0 ? 'animate-pulse ' : ''
              }${
                semaforoFilter === 'amarillo'
                  ? 'bg-amber-500 text-slate-950 shadow-xs font-black'
                  : stats.ordenesAlertas5Dias > 0
                    ? 'bg-amber-50 text-amber-800 font-bold hover:bg-amber-100'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className={`w-2 h-2 rounded-full inline-block shrink-0 ${semaforoFilter === 'amarillo' ? 'bg-slate-950' : 'bg-amber-500'}`}></span>
              <span>🟡 Alerta 5 Días ({stats.ordenesAlertas5Dias})</span>
            </button>
            <button
              type="button"
              onClick={() => setSemaforoFilter('verde')}
              className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-1 text-center ${
                semaforoFilter === 'verde' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block shrink-0"></span>
              <span>🟢 A Tiempo ({stats.ordenesATiempo})</span>
            </button>
            <button
              type="button"
              onClick={() => setSemaforoFilter('reagendado')}
              className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-1 text-center ${
                semaforoFilter === 'reagendado' ? 'bg-purple-600 text-white shadow-xs font-black' : 'text-purple-800 hover:bg-purple-100'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-purple-600 inline-block shrink-0"></span>
              <span>🟣 Reagendadas ({stats.ordenesReagendadas})</span>
            </button>
            <button
              type="button"
              onClick={() => setSemaforoFilter('reagendado_2da')}
              className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-1 text-center ${
                semaforoFilter === 'reagendado_2da' ? 'bg-fuchsia-700 text-white shadow-xs font-black' : 'text-fuchsia-800 hover:bg-fuchsia-100'
              }`}
            >
              <span className={`w-2 h-2 rounded-full inline-block shrink-0 ${semaforoFilter === 'reagendado_2da' ? 'bg-white' : 'bg-fuchsia-600'}`}></span>
              <span>Reag. 2da vez ({stats.ordenesReagendadas2da})</span>
            </button>
            <button
              type="button"
              onClick={() => setSemaforoFilter('entregados')}
              className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-1 text-center ${
                semaforoFilter === 'entregados' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CheckCircle2 className="w-3 h-3 shrink-0" />
              <span>✓ Entregadas ({stats.ordenesEntregadas})</span>
            </button>
            <button
              type="button"
              onClick={() => setSemaforoFilter('cancelados')}
              className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-1 text-center ${
                semaforoFilter === 'cancelados'
                  ? 'bg-slate-800 text-white shadow-xs font-black'
                  : stats.itemsCancelados > 0
                    ? 'bg-slate-200/70 text-slate-800 hover:bg-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Ban className="w-3 h-3 shrink-0" />
              <span>Cancelados ({stats.itemsCancelados})</span>
            </button>
          </div>

          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 shrink-0">
            <Lock className="w-3 h-3 text-amber-600 shrink-0" />
            <span>Eliminación y cancelación protegidas por supervisor/admin</span>
          </div>
        </div>

      </div>

      {/* KPI METRICS BAR: 8 CUADROS DE SEMÁFOROS/CONTADORES ACTIVOS + CONTADOR APARTE DE ÍTEMS CANCELADOS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 xl:grid-cols-9 gap-2">
        
        {/* 1. Total ÓRDENES */}
        <button 
          type="button"
          onClick={() => setSemaforoFilter('todos')}
          className={`p-2.5 xl:p-2.5 rounded-xl border bg-white shadow-xs cursor-pointer transition-all hover:shadow-md flex flex-col justify-between min-w-0 text-left ${
            semaforoFilter === 'todos' ? 'border-indigo-500 ring-2 ring-indigo-500/20' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-slate-600 text-[10px] xl:text-[11px] font-bold gap-1 w-full">
            <span className="truncate">Total ÓRDENES</span>
            <Car className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-base xl:text-lg font-black font-mono text-slate-900 leading-none">{stats.totalOrdenes}</span>
            <span className="text-[9px] xl:text-[10px] text-slate-500 uppercase font-bold">Órd.</span>
          </div>
          <span className="text-[10px] text-slate-600 mt-1 block font-semibold truncate w-full">
            {stats.totalItems} {stats.totalItems === 1 ? 'repuesto' : 'repuestos'}
          </span>
        </button>

        {/* 2. Semáforo Rojo: Órdenes que se cumplen HOY / Atrasadas */}
        <button 
          type="button"
          onClick={() => setSemaforoFilter('rojo_hoy')}
          className={`p-2.5 xl:p-2.5 rounded-xl border cursor-pointer transition-all hover:shadow-md flex flex-col justify-between min-w-0 text-left ${
            stats.ordenesVencenHoy > 0 ? 'animate-pulse ' : ''
          }${
            semaforoFilter === 'rojo_hoy' 
              ? 'border-rose-500 ring-2 ring-rose-500/20 bg-rose-100/80' 
              : stats.ordenesVencenHoy > 0 
                ? 'border-rose-300 bg-rose-50/80' 
                : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between text-rose-800 text-[10px] xl:text-[11px] font-bold gap-1 w-full">
            <div className="flex items-center gap-1 min-w-0">
              <span className="w-2 h-2 rounded-full bg-rose-600 inline-block shrink-0"></span>
              <span className="truncate">Vencen HOY</span>
            </div>
            <BellRing className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-base xl:text-lg font-black font-mono text-rose-900 leading-none">{stats.ordenesVencenHoy}</span>
            <span className="text-[9px] xl:text-[10px] text-rose-700 uppercase font-bold">Órd.</span>
          </div>
          <span className="text-[10px] text-rose-700 mt-1 block font-semibold truncate w-full">
            {stats.repuestosOrdenesVencenHoy} {stats.repuestosOrdenesVencenHoy === 1 ? 'repuesto' : 'repuestos'}
          </span>
        </button>

        {/* 3. Semáforo Amarillo: Órdenes a 5 días del ofrecimiento */}
        <button 
          type="button"
          onClick={() => setSemaforoFilter('amarillo')}
          className={`p-2.5 xl:p-2.5 rounded-xl border cursor-pointer transition-all hover:shadow-md flex flex-col justify-between min-w-0 text-left ${
            stats.ordenesAlertas5Dias > 0 ? 'animate-pulse ' : ''
          }${
            semaforoFilter === 'amarillo' 
              ? 'border-amber-500 ring-2 ring-amber-500/20 bg-amber-100/80' 
              : stats.ordenesAlertas5Dias > 0 
                ? 'border-amber-300 bg-amber-50/80' 
                : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between text-amber-800 text-[10px] xl:text-[11px] font-bold gap-1 w-full">
            <div className="flex items-center gap-1 min-w-0">
              <span className="w-2 h-2 rounded-full bg-amber-500 inline-block shrink-0"></span>
              <span className="truncate">Alerta 5 Días</span>
            </div>
            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-base xl:text-lg font-black font-mono text-amber-900 leading-none">{stats.ordenesAlertas5Dias}</span>
            <span className="text-[9px] xl:text-[10px] text-amber-800 uppercase font-bold">Órd.</span>
          </div>
          <span className="text-[10px] text-amber-800 mt-1 block font-semibold truncate w-full">
            {stats.repuestosOrdenesAlertas5Dias} {stats.repuestosOrdenesAlertas5Dias === 1 ? 'repuesto' : 'repuestos'}
          </span>
        </button>

        {/* 4. Semáforo Verde: Órdenes A Tiempo (> 5 días) */}
        <button 
          type="button"
          onClick={() => setSemaforoFilter('verde')}
          className={`p-2.5 xl:p-2.5 rounded-xl border bg-white shadow-xs cursor-pointer transition-all hover:shadow-md flex flex-col justify-between min-w-0 text-left ${
            semaforoFilter === 'verde' ? 'border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-50/60' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-emerald-800 text-[10px] xl:text-[11px] font-bold gap-1 w-full">
            <div className="flex items-center gap-1 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block shrink-0"></span>
              <span className="truncate">A Tiempo</span>
            </div>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-base xl:text-lg font-black font-mono text-emerald-900 leading-none">{stats.ordenesATiempo}</span>
            <span className="text-[9px] xl:text-[10px] text-emerald-700 uppercase font-bold">Órd.</span>
          </div>
          <span className="text-[10px] text-emerald-700 mt-1 block font-semibold truncate w-full">
            {stats.repuestosOrdenesATiempo} {stats.repuestosOrdenesATiempo === 1 ? 'repuesto' : 'repuestos'}
          </span>
        </button>

        {/* 5. Semáforo Morado: Órdenes Reagendadas */}
        <button 
          type="button"
          onClick={() => setSemaforoFilter('reagendado')}
          className={`p-2.5 xl:p-2.5 rounded-xl border cursor-pointer transition-all hover:shadow-md flex flex-col justify-between min-w-0 text-left ${
            semaforoFilter === 'reagendado'
              ? 'border-purple-600 ring-2 ring-purple-500/25 bg-purple-100/80'
              : stats.ordenesReagendadas > 0
                ? 'border-purple-300 bg-purple-50/70'
                : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between text-purple-900 text-[10px] xl:text-[11px] font-bold gap-1 w-full">
            <div className="flex items-center gap-1 min-w-0">
              <span className="w-2 h-2 rounded-full bg-purple-600 inline-block shrink-0"></span>
              <span className="truncate">Reagendadas</span>
            </div>
            <RefreshCw className="w-3.5 h-3.5 text-purple-600 shrink-0" />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-base xl:text-lg font-black font-mono text-purple-950 leading-none">{stats.ordenesReagendadas}</span>
            <span className="text-[9px] xl:text-[10px] text-purple-700 uppercase font-bold">Órd.</span>
          </div>
          <span className="text-[10px] text-purple-800 mt-1 block font-semibold truncate w-full">
            {stats.repuestosOrdenesReagendadas} {stats.repuestosOrdenesReagendadas === 1 ? 'repuesto' : 'repuestos'}
          </span>
        </button>

        {/* 6. Reagendadas por 2da vez */}
        <button 
          type="button"
          onClick={() => setSemaforoFilter('reagendado_2da')}
          className={`p-2.5 xl:p-2.5 rounded-xl border cursor-pointer transition-all hover:shadow-md flex flex-col justify-between min-w-0 text-left ${
            semaforoFilter === 'reagendado_2da'
              ? 'border-fuchsia-600 ring-2 ring-fuchsia-500/25 bg-fuchsia-100/80'
              : stats.ordenesReagendadas2da > 0
                ? 'border-fuchsia-300 bg-fuchsia-50/70'
                : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between text-fuchsia-950 text-[10px] xl:text-[11px] font-bold gap-1 w-full">
            <div className="flex items-center gap-1 min-w-0">
              <span className="w-2 h-2 rounded-full bg-fuchsia-600 inline-block shrink-0"></span>
              <span className="truncate" title="Reagendadas por 2da vez">Reag. 2da vez</span>
            </div>
            <RefreshCw className="w-3.5 h-3.5 text-fuchsia-600 shrink-0" />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-base xl:text-lg font-black font-mono text-fuchsia-950 leading-none">{stats.ordenesReagendadas2da}</span>
            <span className="text-[9px] xl:text-[10px] text-fuchsia-700 uppercase font-bold">Órd.</span>
          </div>
          <span className="text-[10px] text-fuchsia-800 mt-1 block font-semibold truncate w-full">
            {stats.repuestosOrdenesReagendadas2da} {stats.repuestosOrdenesReagendadas2da === 1 ? 'repuesto' : 'repuestos'}
          </span>
        </button>

        {/* 7. Órdenes Entregadas */}
        <button 
          type="button"
          onClick={() => setSemaforoFilter('entregados')}
          className={`p-2.5 xl:p-2.5 rounded-xl border bg-white shadow-xs cursor-pointer transition-all hover:shadow-md flex flex-col justify-between min-w-0 text-left ${
            semaforoFilter === 'entregados' ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/50' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-indigo-800 text-[10px] xl:text-[11px] font-bold gap-1 w-full">
            <div className="flex items-center gap-1 min-w-0">
              <CheckCircle className="w-3 h-3 text-indigo-600 shrink-0" />
              <span className="truncate">Entregadas</span>
            </div>
            <FileCheck2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-base xl:text-lg font-black font-mono text-indigo-900 leading-none">{stats.ordenesEntregadas}</span>
            <span className="text-[9px] xl:text-[10px] text-indigo-700 uppercase font-bold">Órd.</span>
          </div>
          <span className="text-[10px] text-indigo-700 mt-1 block font-semibold truncate w-full">
            {stats.repuestosOrdenesEntregadas} {stats.repuestosOrdenesEntregadas === 1 ? 'repuesto' : 'repuestos'}
          </span>
        </button>

        {/* 8. Promedio Global de Demora (Puntualidad) */}
        <div className="p-2.5 xl:p-2.5 rounded-xl border border-indigo-200 bg-indigo-50/40 shadow-xs flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between text-indigo-900 text-[10px] xl:text-[11px] font-bold gap-1">
            <span className="truncate">Demora Prom.</span>
            <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className={`text-base xl:text-lg font-black font-mono leading-none ${
              stats.promedioGlobalDemora <= 0 ? 'text-emerald-700' : stats.promedioGlobalDemora <= 3 ? 'text-amber-800' : 'text-rose-700'
            }`}>
              {stats.promedioGlobalDemora > 0 ? `+${stats.promedioGlobalDemora}` : stats.promedioGlobalDemora}
            </span>
            <span className="text-[9px] xl:text-[10px] font-bold text-slate-600">días</span>
          </div>
          <span className="text-[10px] text-indigo-700 mt-1 block font-semibold truncate">
            {stats.totalOrdenes} órd. · {stats.totalItems} rep.
          </span>
        </div>

        {/* 9. Contador Aparte: Ítems Cancelados (Fuera de semáforos y contadores activos) */}
        <button
          type="button"
          onClick={() => setSemaforoFilter('cancelados')}
          title="Contador aparte de ítems cancelados por supervisor (excluidos de semáforos y contadores activos)"
          className={`col-span-2 sm:col-span-1 p-2.5 xl:p-2.5 rounded-xl border cursor-pointer transition-all hover:shadow-md flex flex-col justify-between min-w-0 text-left ${
            semaforoFilter === 'cancelados'
              ? 'border-slate-700 ring-2 ring-slate-600/25 bg-slate-200/80'
              : stats.itemsCancelados > 0
                ? 'border-slate-300 bg-slate-100/80'
                : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between text-slate-800 text-[10px] xl:text-[11px] font-bold gap-1 w-full">
            <div className="flex items-center gap-1 min-w-0">
              <Ban className="w-3 h-3 text-slate-600 shrink-0" />
              <span className="truncate">Cancelados</span>
            </div>
            <Lock className="w-3 h-3 text-slate-500 shrink-0" />
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-base xl:text-lg font-black font-mono text-slate-900 leading-none">{stats.itemsCancelados}</span>
            <span className="text-[9px] xl:text-[10px] text-slate-600 uppercase font-bold">Ítems</span>
          </div>
          <span className="text-[10px] text-slate-600 mt-1 block font-semibold truncate w-full">
            {stats.ordenesConCancelados} {stats.ordenesConCancelados === 1 ? 'orden' : 'órdenes'} (aparte)
          </span>
        </button>

      </div>

      {/* LISTADO DE ÓRDENES DE IMPORTACIÓN POR PLACA */}
      <div className="space-y-4">
        {filteredImportaciones.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center flex flex-col items-center justify-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600">
              <Car className="w-7 h-7" />
            </div>
            <p className="text-base font-bold text-slate-800">No hay ÓRDENES de importación en esta vista</p>
            <p className="text-xs text-slate-500 max-w-md">
              {searchQuery || clientFilter !== 'all' || localSellerFilter !== 'all' || localCompanyFilter !== 'all' || semaforoFilter !== 'todos'
                ? 'No se encontraron resultados para los filtros seleccionados. Intenta restablecer los filtros de búsqueda o semáforo.'
                : 'Aún no se han registrado órdenes de importación. Haz clic en "REGISTRAR IMPORTACION" para ingresar la primera orden.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSemaforoFilter('todos');
                setClientFilter('all');
                setLocalSellerFilter('all');
                setLocalCompanyFilter('all');
                setSearchQuery('');
              }}
              className="min-h-[42px] px-4 py-2 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors cursor-pointer"
            >
              Restablecer filtros
            </button>
          </div>
        ) : (
          filteredImportaciones.map((importacion) => {
            // Resolver lista de ítems (con compatibilidad retroactiva)
            const itemsList: ImportacionRepuestoItem[] = (importacion.items && importacion.items.length > 0)
              ? importacion.items
              : (importacion.codigo ? [{
                  id: `legacy-${importacion.id}`,
                  codigo: importacion.codigo || importacion.item || 'N/A',
                  descripcion: importacion.descripcion || '',
                  fechaOfrecida: importacion.fechaEntregaOfrecida || getTodayEcuador(),
                  fechaEntrega: importacion.fechaEntregaReal,
                  diasDiferencia: calculateDaysDifference(importacion.fechaEntregaOfrecida || '', importacion.fechaEntregaReal) || undefined,
                  status: importacion.status,
                  createdAt: importacion.createdAt,
                }] : []);

            // Ítems que pertenecen específicamente al estado del semáforo seleccionado
            const visibleItems: ImportacionRepuestoItem[] = semaforoFilter === 'todos'
              ? itemsList
              : itemsList.filter((it) => itemMatchesSemaforoFilter(it, semaforoFilter));

            // Estado Semáforo de la Orden en la vista actual
            const casoSem = getCasoSemaforo(visibleItems, semaforoFilter);
            const isExpanded = Boolean(expandedOrders[importacion.id]);

            // Contadores y cálculo de demora de esta orden (excluyendo ítems cancelados de contadores y semáforos)
            const activeItemsList = itemsList.filter((it) => it.status !== 'cancelado');
            const canceladosPlaca = itemsList.length - activeItemsList.length;
            let sumaDiasPlaca = 0;
            let entregadosPlaca = 0;
            activeItemsList.forEach((it) => {
              if (it.status === 'entregado') {
                const diff = it.diasDiferencia !== undefined ? it.diasDiferencia : calculateDaysDifference(getEffectiveTargetDate(it), it.fechaEntrega);
                if (diff !== null && diff !== undefined) {
                  sumaDiasPlaca += diff;
                  entregadosPlaca++;
                }
              }
            });
            const pendingActivePlaca = activeItemsList.length - entregadosPlaca;
            const promedioCaso = entregadosPlaca > 0 ? Number((sumaDiasPlaca / entregadosPlaca).toFixed(1)) : null;

            // Foto del cliente tomada de la base compartida de clientes CRM
            const matchedClient = clients.find((c) => c.id === importacion.clientId || c.company === importacion.aseguradora || c.name === importacion.aseguradora);
            const clientPhoto = importacion.clientPhoto || (matchedClient ? (matchedClient.photo || resolveClientPhoto(matchedClient)) : resolveClientPhoto({ name: importacion.aseguradora }));

            return (
              <div 
                key={importacion.id}
                className={`bg-white rounded-2xl border shadow-xs overflow-hidden transition-all hover:shadow-md ${
                  casoSem.nivel === 'rojo_hoy' || casoSem.nivel === 'rojo_vencido'
                    ? 'border-rose-400 ring-2 ring-rose-400/20' 
                    : casoSem.nivel === 'reagendado'
                      ? 'border-purple-300 ring-1 ring-purple-300/30'
                      : casoSem.nivel === 'amarillo' 
                        ? 'border-amber-300' 
                        : 'border-slate-200'
                }`}
              >
                {/* CABECERA DE LA ORDEN: COMPILADA, ESTÉTICA Y RESPONSIVA */}
                <div className={`p-3.5 sm:px-5 sm:py-4 bg-slate-50/70 ${isExpanded ? 'border-b border-slate-200' : ''} space-y-2.5`}>
                  
                  {/* Fila superior: Placa + Aseguradora + Semáforo */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                      {/* Badge destacado de PLACA de la ORDEN */}
                      <div className="flex items-center gap-2 bg-slate-900 text-white px-3 py-1.5 rounded-xl shadow-xs shrink-0">
                        <Car className="w-4 h-4 text-cyan-400 shrink-0" />
                        <div className="flex flex-col">
                          <span className="text-[9px] uppercase font-bold tracking-widest text-slate-400 leading-none">ORDEN PLACA</span>
                          <span className="font-mono font-black text-sm text-cyan-300 tracking-wider leading-tight">
                            {importacion.placa || 'SIN-PLACA'}
                          </span>
                        </div>
                      </div>

                      {/* FOTO / LOGO DE LA ASEGURADORA (Base CRM compartida) */}
                      <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200/90 min-w-0 flex-1 sm:flex-initial">
                        <img 
                          src={clientPhoto} 
                          alt={importacion.aseguradora} 
                          className="w-7 h-7 rounded-lg object-contain bg-slate-50 p-0.5 border border-slate-100 shrink-0"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="text-[9px] uppercase font-bold text-slate-400 leading-none">Aseguradora / Cliente</span>
                          <span className="font-bold text-xs text-slate-900 leading-tight truncate">
                            {importacion.aseguradora}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* BADGE DE SEMÁFORO DE LA ORDEN */}
                    <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs w-full sm:w-auto justify-center sm:justify-start shrink-0 ${casoSem.badgeClass}`}>
                      <span className={`w-2 h-2 rounded-full ${casoSem.lightClass} inline-block shrink-0`}></span>
                      <span className="font-extrabold tracking-tight text-center sm:text-left whitespace-nowrap">{casoSem.badgeTitle}</span>
                    </div>
                  </div>

                  {/* Fila inferior: Metadatos unificados sin ruido visual + Acciones */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-1">
                    
                    {/* Metadatos compilados en línea limpia con separadores */}
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600 min-w-0">
                      {/* Asesor Comercial y Empresa */}
                      <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 min-w-0">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="font-semibold text-slate-800 truncate">{importacion.sellerName}</span>
                        <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                          importacion.dealerCompany === 'Surmotor' ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {importacion.dealerCompany}
                        </span>
                        {onUpdateOrderSellerCompany && (
                          <button
                            type="button"
                            onClick={() => {
                              setOrderToEditSeller(importacion);
                              setEditSellerId(importacion.sellerId);
                              setEditDealerCompany(importacion.dealerCompany);
                              setEditOrderSupervisorCode('');
                              setEditOrderError('');
                            }}
                            className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg text-slate-400 hover:text-indigo-700 hover:bg-indigo-50 transition-colors cursor-pointer shrink-0"
                            title="Modificar vendedor y empresa (requiere clave de supervisor)"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span className="sr-only">Modificar vendedor y empresa</span>
                          </button>
                        )}
                      </div>

                      <span className="hidden sm:inline text-slate-300" aria-hidden="true">·</span>

                      {/* Fecha en que el asesor subió el registro (Inmutable) */}
                      <div
                        className="flex items-center gap-1 text-[11px] text-slate-600 min-w-0"
                        title="Fecha automática de subida del registro (dato fijo, no editable)"
                      >
                        <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="text-slate-500 shrink-0">Subido:</span>
                        <span className="font-mono font-semibold text-slate-800 tabular-nums truncate">
                          {formatUploadDateEcuador(importacion.createdAt)}
                        </span>
                      </div>

                      <span className="hidden sm:inline text-slate-300" aria-hidden="true">·</span>

                      {/* Promedio de días de demora */}
                      <div className="flex items-center gap-1 text-[11px] font-semibold min-w-0">
                        <span className="text-slate-500 shrink-0">Demora:</span>
                        {promedioCaso !== null ? (
                          <span className={`font-mono font-bold tabular-nums ${
                            promedioCaso <= 0 ? 'text-emerald-700' : promedioCaso <= 3 ? 'text-amber-800' : 'text-rose-700'
                          }`}>
                            {promedioCaso > 0 ? `+${promedioCaso}d` : `${promedioCaso}d`}
                          </span>
                        ) : activeItemsList.length === 0 ? (
                          <span className="font-semibold text-slate-500">Sin activos</span>
                        ) : (
                          <span className="font-semibold text-amber-700">En tránsito</span>
                        )}
                      </div>

                      <span className="hidden sm:inline text-slate-300" aria-hidden="true">·</span>

                      {/* Contador de Ítems Activos Entregados o Filtrados */}
                      <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 text-[11px] font-semibold flex-wrap">
                        <Package className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span className="text-slate-500">Repuestos:</span>
                        {semaforoFilter !== 'todos' && visibleItems.length !== itemsList.length ? (
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {visibleItems.length}/{semaforoFilter === 'cancelados' ? itemsList.length : activeItemsList.length}{' '}
                            <span className="font-sans font-semibold text-indigo-700">
                              ({visibleItems.length} {semaforoFilter === 'cancelados' ? 'cancel.' : 'en estado'})
                            </span>
                          </span>
                        ) : (
                          <span className="font-mono font-bold text-slate-900 tabular-nums flex items-center gap-1.5 flex-wrap">
                            <span>{entregadosPlaca}/{activeItemsList.length}</span>
                            <span className={`font-sans text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              activeItemsList.length === 0
                                ? 'bg-slate-200/70 text-slate-700'
                                : entregadosPlaca === activeItemsList.length
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : entregadosPlaca > 0
                                    ? 'bg-amber-100 text-amber-900'
                                    : 'bg-slate-200/70 text-slate-700'
                            }`}>
                              {activeItemsList.length === 0
                                ? 'Sin activos'
                                : entregadosPlaca === activeItemsList.length
                                  ? '✓ Completo'
                                  : `${pendingActivePlaca} pend.`}
                            </span>
                            {canceladosPlaca > 0 && (
                              <span
                                className="font-sans text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-700"
                                title="Ítems cancelados (contabilizados aparte, fuera de semáforos)"
                              >
                                {canceladosPlaca} cancel.
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Botones Desplegar y Eliminar */}
                    <div className="flex items-center gap-2 w-full lg:w-auto justify-end shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleOrderExpanded(importacion.id)}
                        className={`flex-1 lg:flex-initial min-h-[40px] sm:min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border transition-all cursor-pointer active:scale-95 whitespace-nowrap ${
                          isExpanded
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'bg-white hover:bg-indigo-50 text-indigo-700 border-indigo-200'
                        }`}
                      >
                        <span>{isExpanded ? `Ocultar Repuestos (${visibleItems.length})` : `Ver Repuestos (${visibleItems.length})`}</span>
                        {isExpanded ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setItemToDelete(importacion);
                          setAdminCodeInput('');
                          setAdminCodeError('');
                        }}
                        className="min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 bg-white border border-slate-200 hover:border-rose-300 transition-all cursor-pointer flex items-center justify-center shrink-0 active:scale-95"
                        title="Eliminar esta orden (requiere código de administrador)"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span className="sr-only">Eliminar Orden</span>
                      </button>
                    </div>

                  </div>

                </div>

                {/* DETALLE DE ÍTEMS DESPLEGABLES POR ORDEN: TARJETAS EN MÓVIL/TABLET + TABLA UNIFICADA EN ESCRITORIO */}
                {isExpanded && (
                  <>
                    {/* VISTA MÓVIL Y TABLET (< lg): SIN SCROLL HORIZONTAL Y CON LÍNEA DE TIEMPO UNIFICADA */}
                    <div className="lg:hidden divide-y divide-slate-200">
                      {visibleItems.map((item, idx) => {
                        const isCancelled = item.status === 'cancelado';
                        const isDelivered = item.status === 'entregado';
                        const semInfo = getItemSemaforo(item);
                        const isRedAlert = !isDelivered && !isCancelled && semInfo.isRojo;
                        const isYellowAlert = !isDelivered && !isCancelled && semInfo.nivel === 'amarillo';
                        const hasRecordedAction = !isCancelled && Boolean(item.accionEjecutada && item.nuevaFechaEntrega);
                        const canRegisterAccion = (isRedAlert || isYellowAlert) && !hasRecordedAction && Boolean(onSaveItemAccionEjecutada);
                        const effectiveDate = getEffectiveTargetDate(item);
                        const daysDiff = isDelivered 
                          ? (item.diasDiferencia !== undefined ? item.diasDiferencia : calculateDaysDifference(effectiveDate, item.fechaEntrega))
                          : null;
                        const hasSubRow = isCancelled || hasRecordedAction || isRedAlert || isYellowAlert;

                        const firstDate = item.primeraFechaReagendada || item.nuevaFechaEntrega;
                        const firstAction = semInfo.isReagendado2da
                          ? (item.primeraAccionEjecutada || item.accionEjecutada)
                          : item.accionEjecutada;
                        const firstActor = semInfo.isReagendado2da
                          ? item.primeraAccionEjecutadaPor
                          : (item.primeraAccionEjecutadaPor || item.accionEjecutadaPor);
                        const firstAt = semInfo.isReagendado2da
                          ? item.primeraAccionEjecutadaAt
                          : (item.primeraAccionEjecutadaAt || item.accionEjecutadaAt);
                        const firstPhoto = semInfo.isReagendado2da
                          ? item.primeraAccionFotoCorreo
                          : (item.primeraAccionFotoCorreo || item.accionFotoCorreo);
                        const firstPhotoName = semInfo.isReagendado2da
                          ? item.primeraAccionFotoCorreoNombre
                          : (item.primeraAccionFotoCorreoNombre || item.accionFotoCorreoNombre);

                        const secondDate = item.segundaFechaReagendada || item.nuevaFechaEntrega;
                        const secondAction = item.segundaAccionEjecutada || item.accionEjecutada;
                        const secondActor = item.segundaAccionEjecutadaPor || item.accionEjecutadaPor;
                        const secondAt = item.segundaAccionEjecutadaAt || item.accionEjecutadaAt;
                        const secondPhoto = item.segundaAccionFotoCorreo || item.accionFotoCorreo;
                        const secondPhotoName = item.segundaAccionFotoCorreoNombre || item.accionFotoCorreoNombre;

                        const openRescheduleEdit = () => {
                          const todayEc = getTodayEcuador();
                          const defaultNextDate = item.nuevaFechaEntrega && item.nuevaFechaEntrega > todayEc
                            ? item.nuevaFechaEntrega
                            : getTomorrowEcuador();
                          setAccionTarget({
                            importacionId: (item as ConsolidatedRepuestoItem)._sourceImportacionId || importacion.id,
                            item,
                            placa: importacion.placa,
                            aseguradora: importacion.aseguradora,
                            sellerName: importacion.sellerName,
                            semLabel: semInfo.label,
                            isEditMode: true,
                          });
                          setAccionText(item.accionEjecutada || '');
                          setAccionNuevaFecha(defaultNextDate);
                          const isEditingExisting2da = Boolean(item.segundaFechaReagendada || (item.reagendamientoCount ?? 0) >= 2);
                          setAccionFotoCorreo(isEditingExisting2da ? (item.segundaAccionFotoCorreo || item.accionFotoCorreo || '') : '');
                          setAccionFotoCorreoNombre(isEditingExisting2da ? (item.segundaAccionFotoCorreoNombre || item.accionFotoCorreoNombre || '') : '');
                          setAccionAdvisorName(item.accionEjecutadaPor || importacion.sellerName || '');
                          setAccionAdminCode('');
                          setAccionError('');
                        };

                        const openRescheduleCreate = () => {
                          const alreadyHasPartial = Boolean(item.accionEjecutada || item.nuevaFechaEntrega || item.accionFotoCorreo);
                          setAccionTarget({
                            importacionId: (item as ConsolidatedRepuestoItem)._sourceImportacionId || importacion.id,
                            item,
                            placa: importacion.placa,
                            aseguradora: importacion.aseguradora,
                            sellerName: importacion.sellerName,
                            semLabel: semInfo.label,
                            isEditMode: alreadyHasPartial,
                          });
                          setAccionText(item.accionEjecutada || '');
                          setAccionNuevaFecha(item.nuevaFechaEntrega || getTomorrowEcuador());
                          setAccionFotoCorreo(item.accionFotoCorreo || '');
                          setAccionFotoCorreoNombre(item.accionFotoCorreoNombre || '');
                          setAccionAdvisorName(item.accionEjecutadaPor || importacion.sellerName || '');
                          setAccionAdminCode('');
                          setAccionError('');
                        };

                        return (
                          <div
                            key={item.id || idx}
                            className={`p-3.5 sm:p-4 space-y-3 ${
                              isCancelled
                                ? 'bg-slate-50/90'
                                : isRedAlert
                                  ? 'bg-rose-50/35'
                                  : isYellowAlert
                                    ? 'bg-amber-50/35'
                                    : 'bg-white'
                            }`}
                          >
                            {/* Código + Semáforo */}
                            <div className="flex items-start justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5 min-w-0">
                                {isCancelled ? (
                                  <Ban className="w-4 h-4 text-slate-500 shrink-0" />
                                ) : (
                                  <Package className="w-4 h-4 text-indigo-600 shrink-0" />
                                )}
                                <span className={`font-mono font-black text-sm text-slate-900 break-all ${isCancelled ? 'line-through text-slate-500' : ''}`}>
                                  {item.codigo}
                                </span>
                              </div>

                              {isCancelled ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] border bg-slate-100 text-slate-700 border-slate-300 font-bold">
                                  <span className="w-2 h-2 rounded-full bg-slate-500 shrink-0"></span>
                                  <span>Fuera de semáforo</span>
                                </span>
                              ) : (
                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] border ${semInfo.badgeClass}`}>
                                  <span className={`w-2 h-2 rounded-full ${semInfo.dotColor} shrink-0`}></span>
                                  <span>{semInfo.label}</span>
                                </span>
                              )}
                            </div>

                            {/* Descripción */}
                            <p className={`text-xs leading-relaxed break-words ${isCancelled ? 'line-through text-slate-500' : 'text-slate-700 font-medium'}`}>
                              {item.descripcion}
                            </p>

                            {/* Grid de fechas y métricas clave */}
                            <div className="grid grid-cols-2 gap-2 text-[11px]">
                              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2">
                                <span className="text-[9px] uppercase font-bold text-slate-400 block">Registro (Fijo)</span>
                                <span className="font-mono font-semibold text-slate-700 flex items-center gap-1 mt-0.5">
                                  <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span>{formatUploadDateEcuador(item.createdAt || importacion.createdAt)}</span>
                                </span>
                              </div>

                              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2">
                                <span className="text-[9px] uppercase font-bold text-slate-400 block">
                                  {item.nuevaFechaEntrega ? 'Ofrecida Orig. / Activa' : 'Fecha Ofrecida'}
                                </span>
                                {item.nuevaFechaEntrega ? (
                                  <div className="mt-0.5 flex items-center gap-1.5 flex-wrap">
                                    <span className="font-mono font-black text-indigo-800">{effectiveDate}</span>
                                    <span className="font-mono text-[10px] text-slate-400 line-through">{item.fechaOfrecida}</span>
                                  </div>
                                ) : (
                                  <span className={`font-mono font-bold text-slate-800 block mt-0.5 ${isCancelled ? 'line-through text-slate-400' : ''}`}>
                                    {item.fechaOfrecida}
                                  </span>
                                )}
                              </div>

                              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2">
                                <span className="text-[9px] uppercase font-bold text-slate-400 block">Entrega Real</span>
                                {isCancelled ? (
                                  <span className="font-mono font-bold text-slate-700 block mt-0.5">
                                    Cancelado: {item.fechaCancelacion || 'Reg.'}
                                  </span>
                                ) : isDelivered && item.fechaEntrega ? (
                                  <span className="font-mono font-bold text-emerald-800 block mt-0.5">{item.fechaEntrega}</span>
                                ) : (
                                  <span className="font-bold text-amber-800 block mt-0.5">Pendiente</span>
                                )}
                              </div>

                              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2">
                                <span className="text-[9px] uppercase font-bold text-slate-400 block">Contador de Días</span>
                                {isCancelled ? (
                                  <span className="font-semibold text-slate-500 block mt-0.5">Excluido</span>
                                ) : isDelivered && daysDiff !== null ? (
                                  <span className={`font-mono font-black block mt-0.5 ${
                                    daysDiff <= 0 ? 'text-emerald-700' : daysDiff <= 3 ? 'text-amber-800' : 'text-rose-700'
                                  }`}>
                                    {daysDiff > 0 ? `+${daysDiff} d demora` : daysDiff === 0 ? '0 d (a tiempo)' : `${Math.abs(daysDiff)} d anticipado`}
                                  </span>
                                ) : (
                                  <span className="font-semibold text-slate-600 block mt-0.5">
                                    {item.nuevaFechaEntrega ? 'Base: Reagendada' : 'Pendiente'}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* BLOQUE UNIFICADO DE CANCELACIÓN / REAGENDAMIENTOS / ALERTA ROJA O AMARILLA */}
                            {hasSubRow && (
                              <div className={`rounded-xl border p-3 space-y-2.5 ${
                                isCancelled
                                  ? 'bg-slate-100/90 border-slate-300'
                                  : isRedAlert
                                    ? 'bg-rose-50/80 border-rose-200'
                                    : isYellowAlert && !hasRecordedAction
                                      ? 'bg-amber-50/85 border-amber-200'
                                      : isYellowAlert
                                        ? 'bg-gradient-to-br from-amber-50/70 via-white to-purple-50/60 border-amber-300'
                                        : 'bg-gradient-to-br from-purple-50/80 via-white to-indigo-50/50 border-purple-200'
                              }`}>
                                {isCancelled ? (
                                  <div className="space-y-1.5 text-xs">
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-800">
                                        ITEM CANCELADO (SUPERVISOR)
                                      </span>
                                      <span className="text-[10px] font-mono font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-300">
                                        {item.fechaCancelacion || 'Registrada'}
                                      </span>
                                    </div>
                                    <p className="text-xs text-slate-700 leading-snug">
                                      <strong>Motivo:</strong> {item.motivoCancelacion || 'Cancelación autorizada por supervisor'}
                                    </p>
                                  </div>
                                ) : hasRecordedAction ? (
                                  <div className="space-y-2.5">
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                      <span className={`text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 ${
                                        isRedAlert ? 'text-rose-900' : isYellowAlert ? 'text-amber-900' : semInfo.isReagendado2da ? 'text-fuchsia-950' : 'text-purple-900'
                                      }`}>
                                        <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                                        <span>
                                          {semInfo.isReagendado2da
                                            ? 'Historial de Reagendamientos (1ra y 2da vez)'
                                            : 'Registro de Reagendamiento'}
                                        </span>
                                      </span>
                                      <span className="text-[10px] font-mono text-slate-500">
                                        Orig: <span className="line-through">{item.fechaOfrecida}</span>
                                      </span>
                                    </div>

                                    {/* Paso 1: 1er Reagendamiento consolidado */}
                                    <div className="bg-white rounded-xl border border-purple-200 p-2.5 space-y-2">
                                      <div className="flex items-center justify-between gap-2 flex-wrap">
                                        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-purple-900 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">
                                          <Calendar className="w-3 h-3 text-purple-700 shrink-0" />
                                          <span>1er Reag.: {firstDate}</span>
                                        </span>
                                        {!semInfo.isReagendado2da && (
                                          <span className={`text-[10px] font-bold ${
                                            isRedAlert ? 'text-rose-700' : isYellowAlert ? 'text-amber-700' : 'text-purple-700'
                                          }`}>
                                            {isRedAlert
                                              ? '🔴 Vencida'
                                              : isYellowAlert
                                                ? `🟡 Alerta ${semInfo.remainingDays}d`
                                                : 'Base activa'}
                                          </span>
                                        )}
                                      </div>

                                      {firstAction && (
                                        <p className="text-xs text-slate-800 leading-snug break-words">{firstAction}</p>
                                      )}

                                      {(firstActor || firstAt) && (
                                        <p className="text-[10px] text-slate-500 font-medium">
                                          {firstActor || ''}
                                          {firstActor && firstAt ? ' • ' : ''}
                                          {formatDateTimeEcuador(firstAt)}
                                        </p>
                                      )}

                                      {firstPhoto && (
                                        <button
                                          type="button"
                                          onClick={() => openPhotoPreview({
                                            src: firstPhoto,
                                            title: `1er Reagendamiento (${firstDate || 'Histórico'}) — ${importacion.placa} (${item.codigo})`,
                                            subtitle: firstPhotoName || 'Evidencia fotográfica del correo enviado al seguro'
                                          })}
                                          className="w-full min-h-[52px] p-2 rounded-xl bg-indigo-50/70 hover:bg-indigo-100/70 border border-indigo-200 flex items-center gap-2.5 text-left transition-colors cursor-pointer active:scale-[0.99]"
                                        >
                                          <img
                                            src={firstPhoto}
                                            alt="Evidencia correo 1er reagendamiento"
                                            className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                                          />
                                          <div className="min-w-0 flex-1">
                                            <span className="text-xs font-bold text-indigo-900 flex items-center gap-1">
                                              <ImageIcon className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                              <span>Ver foto correo {semInfo.isReagendado2da ? '(1er reag.)' : 'al seguro'}</span>
                                            </span>
                                            <span className="text-[10px] text-slate-600 truncate block">
                                              {firstPhotoName || 'Tocar para abrir con zoom'}
                                            </span>
                                          </div>
                                          <ZoomIn className="w-4 h-4 text-indigo-600 shrink-0" />
                                        </button>
                                      )}
                                    </div>

                                    {/* Paso 2: 2do Reagendamiento consolidado */}
                                    {semInfo.isReagendado2da && (
                                      <div className={`bg-white rounded-xl border p-2.5 space-y-2 ${
                                        isRedAlert ? 'border-rose-300' : isYellowAlert ? 'border-amber-300' : 'border-fuchsia-300'
                                      }`}>
                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                          <span className={`inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-md border ${
                                            isRedAlert
                                              ? 'text-rose-900 bg-rose-50 border-rose-300'
                                              : isYellowAlert
                                                ? 'text-amber-950 bg-amber-50 border-amber-300'
                                                : 'text-fuchsia-950 bg-fuchsia-50 border-fuchsia-300'
                                          }`}>
                                            <Calendar className="w-3 h-3 shrink-0" />
                                            <span>2do Reag.: {secondDate}</span>
                                          </span>
                                          <span className={`text-[10px] font-bold ${
                                            isRedAlert ? 'text-rose-700' : isYellowAlert ? 'text-amber-700' : 'text-fuchsia-700'
                                          }`}>
                                            {isRedAlert
                                              ? '🔴 Vencida'
                                              : isYellowAlert
                                                ? `🟡 Alerta ${semInfo.remainingDays}d`
                                                : 'Base activa'}
                                          </span>
                                        </div>

                                        {secondAction && (
                                          <p className="text-xs text-slate-800 leading-snug break-words">{secondAction}</p>
                                        )}

                                        {(secondActor || secondAt) && (
                                          <p className="text-[10px] text-slate-500 font-medium">
                                            {secondActor || ''}
                                            {secondActor && secondAt ? ' • ' : ''}
                                            {formatDateTimeEcuador(secondAt)}
                                          </p>
                                        )}

                                        {secondPhoto && (
                                          <button
                                            type="button"
                                            onClick={() => openPhotoPreview({
                                              src: secondPhoto,
                                              title: `2do Reagendamiento (${secondDate || ''}) — ${importacion.placa} (${item.codigo})`,
                                              subtitle: secondPhotoName || 'Evidencia fotográfica del 2do correo al seguro'
                                            })}
                                            className="w-full min-h-[52px] p-2 rounded-xl bg-fuchsia-50/70 hover:bg-fuchsia-100/70 border border-fuchsia-200 flex items-center gap-2.5 text-left transition-colors cursor-pointer active:scale-[0.99]"
                                          >
                                            <img
                                              src={secondPhoto}
                                              alt="Evidencia correo 2do reagendamiento"
                                              className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                                            />
                                            <div className="min-w-0 flex-1">
                                              <span className="text-xs font-bold text-fuchsia-950 flex items-center gap-1">
                                                <ImageIcon className="w-3.5 h-3.5 text-fuchsia-600 shrink-0" />
                                                <span>Ver foto correo (2do reag.)</span>
                                              </span>
                                              <span className="text-[10px] text-slate-600 truncate block">
                                                {secondPhotoName || 'Tocar para abrir con zoom'}
                                              </span>
                                            </div>
                                            <ZoomIn className="w-4 h-4 text-fuchsia-700 shrink-0" />
                                          </button>
                                        )}
                                      </div>
                                    )}

                                    {/* Botón Admin 2da Reagendación / Edición */}
                                    {onSaveItemAccionEjecutada && (
                                      <button
                                        type="button"
                                        onClick={openRescheduleEdit}
                                        className={`w-full min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                                          isRedAlert
                                            ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700 shadow-xs'
                                            : isYellowAlert
                                              ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 border-amber-600 shadow-xs'
                                              : 'bg-amber-50 hover:bg-amber-100 text-amber-950 border-amber-300'
                                        }`}
                                      >
                                        <KeyRound className={`w-3.5 h-3.5 shrink-0 ${
                                          isRedAlert ? 'text-white' : isYellowAlert ? 'text-slate-950' : 'text-amber-700'
                                        }`} />
                                        <span>
                                          {isRedAlert || isYellowAlert
                                            ? (semInfo.isReagendado2da ? 'Gestionar 2da Reag. (Admin)' : 'Reagendar 2da vez (Admin)')
                                            : (semInfo.isReagendado2da ? 'Editar 2da Reag. (Admin)' : 'Reagendar 2da vez (Admin)')}
                                        </span>
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <div className="space-y-2.5">
                                    <div className={`flex items-start gap-2 text-xs font-semibold ${
                                      isYellowAlert ? 'text-amber-950' : 'text-rose-900'
                                    }`}>
                                      <AlertCircle className={`w-4 h-4 shrink-0 mt-0.5 ${
                                        isYellowAlert ? 'text-amber-600' : 'text-rose-600'
                                      }`} />
                                      <span>
                                        {semInfo.nivel === 'rojo_vencido'
                                          ? 'Semáforo Rojo vencido (no gestionado el mismo día): requiere clave de administrador junto con acción, nueva fecha y foto del correo.'
                                          : isYellowAlert
                                            ? `Semáforo Amarillo activo (${semInfo.remainingDays === 1 ? 'vence en 1 día' : `faltan ${semInfo.remainingDays} días`}): registra obligatoriamente la acción ejecutada, nueva fecha y fotografía del correo al seguro.`
                                            : 'Semáforo Rojo activo: registra obligatoriamente la acción ejecutada, nueva fecha y fotografía del correo al seguro.'}
                                      </span>
                                    </div>
                                    {canRegisterAccion && (
                                      <button
                                        type="button"
                                        onClick={openRescheduleCreate}
                                        className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer active:scale-98 ${
                                          isYellowAlert
                                            ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 border border-amber-600'
                                            : 'bg-rose-600 hover:bg-rose-700 text-white'
                                        }`}
                                      >
                                        {semInfo.nivel === 'rojo_vencido' ? (
                                          <KeyRound className="w-4 h-4 shrink-0" />
                                        ) : (
                                          <ClipboardCheck className="w-4 h-4 shrink-0" />
                                        )}
                                        <span>
                                          {semInfo.nivel === 'rojo_vencido'
                                            ? 'Registrar Acción (Admin)'
                                            : 'Registrar Acción y Nueva Fecha'}
                                        </span>
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Barra de acciones del ítem */}
                            <div className="flex items-center gap-2 flex-wrap pt-1">
                              {isCancelled ? (
                                <span className="flex-1 min-h-[40px] text-xs text-slate-700 font-bold inline-flex items-center justify-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-300">
                                  <Ban className="w-3.5 h-3.5 text-slate-600" />
                                  <span>ITEM CANCELADO</span>
                                </span>
                              ) : !isDelivered ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeliveryTarget({
                                        importacionId: (item as ConsolidatedRepuestoItem)._sourceImportacionId || importacion.id,
                                        item,
                                        placa: importacion.placa,
                                        aseguradora: importacion.aseguradora,
                                      });
                                      setDeliveryDate(getTodayEcuador());
                                      setDeliveryNotes('');
                                    }}
                                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95"
                                  >
                                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                                    <span>Entregar Ítem</span>
                                  </button>
                                  {onCancelItem && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCancelTarget({
                                          importacionId: (item as ConsolidatedRepuestoItem)._sourceImportacionId || importacion.id,
                                          item,
                                          placa: importacion.placa,
                                          aseguradora: importacion.aseguradora,
                                        });
                                        setCancelMotivo('');
                                        setCancelSupervisorCode('');
                                        setCancelError('');
                                      }}
                                      className="min-h-[44px] px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 hover:text-rose-700 border border-slate-300 hover:border-rose-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95"
                                    >
                                      <Ban className="w-3.5 h-3.5 shrink-0" />
                                      <span>Cancelar</span>
                                    </button>
                                  )}
                                </>
                              ) : (
                                <span className="flex-1 min-h-[40px] text-xs text-emerald-800 font-bold inline-flex items-center justify-center gap-1.5 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                  <span>Ítem Entregado</span>
                                </span>
                              )}

                              {onDeleteItem && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const sourceId = (item as ConsolidatedRepuestoItem)._sourceImportacionId || importacion.id;
                                    const sameDocCount = itemsList.filter(
                                      (x) => ((x as ConsolidatedRepuestoItem)._sourceImportacionId || importacion.id) === sourceId
                                    ).length;
                                    setItemToDeleteSingle({
                                      importacionId: sourceId,
                                      item,
                                      placa: importacion.placa,
                                      aseguradora: importacion.aseguradora,
                                      isLastItem: sameDocCount <= 1,
                                    });
                                    setDeleteItemSupervisorCode('');
                                    setDeleteItemError('');
                                  }}
                                  className="min-h-[44px] min-w-[44px] p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 hover:border-rose-300 transition-colors cursor-pointer flex items-center justify-center shrink-0"
                                  title={`Eliminar ítem ${item.codigo} (requiere contraseña de supervisor)`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                  <span className="sr-only">Eliminar Ítem</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* VISTA ESCRITORIO (>= lg): GRILLA COMPILADA SIN DESBORDAMIENTO HORIZONTAL */}
                    <div className="hidden lg:block">
                      {/* Cabecera de columnas compiladas (cabe al 100% desde 1024px hasta 1440px+) */}
                      <div className="px-5 py-2.5 bg-slate-50/90 border-b border-slate-200 grid grid-cols-[minmax(0,2.2fr)_minmax(150px,1.15fr)_minmax(150px,1fr)_minmax(130px,0.85fr)_auto] gap-4 items-center text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <div>Repuesto y Registro</div>
                        <div>Fechas y Entrega</div>
                        <div>Semáforo</div>
                        <div>Cumplimiento</div>
                        <div className="text-right min-w-[175px]">Acciones</div>
                      </div>

                      <div className="divide-y divide-slate-200">
                        {visibleItems.map((item, idx) => {
                          const isCancelled = item.status === 'cancelado';
                          const isDelivered = item.status === 'entregado';
                          const semInfo = getItemSemaforo(item);
                          const isRedAlert = !isDelivered && !isCancelled && semInfo.isRojo;
                          const isYellowAlert = !isDelivered && !isCancelled && semInfo.nivel === 'amarillo';
                          const hasRecordedAction = !isCancelled && Boolean(item.accionEjecutada && item.nuevaFechaEntrega);
                          const canRegisterAccion = (isRedAlert || isYellowAlert) && !hasRecordedAction && Boolean(onSaveItemAccionEjecutada);
                          const effectiveDate = getEffectiveTargetDate(item);
                          const daysDiff = isDelivered 
                            ? (item.diasDiferencia !== undefined ? item.diasDiferencia : calculateDaysDifference(effectiveDate, item.fechaEntrega))
                            : null;
                          const hasSubRow = isCancelled || hasRecordedAction || isRedAlert || isYellowAlert;

                          const firstDate = item.primeraFechaReagendada || item.nuevaFechaEntrega;
                          const firstAction = semInfo.isReagendado2da
                            ? (item.primeraAccionEjecutada || item.accionEjecutada)
                            : item.accionEjecutada;
                          const firstActor = semInfo.isReagendado2da
                            ? item.primeraAccionEjecutadaPor
                            : (item.primeraAccionEjecutadaPor || item.accionEjecutadaPor);
                          const firstAt = semInfo.isReagendado2da
                            ? item.primeraAccionEjecutadaAt
                            : (item.primeraAccionEjecutadaAt || item.accionEjecutadaAt);
                          const firstPhoto = semInfo.isReagendado2da
                            ? item.primeraAccionFotoCorreo
                            : (item.primeraAccionFotoCorreo || item.accionFotoCorreo);
                          const firstPhotoName = semInfo.isReagendado2da
                            ? item.primeraAccionFotoCorreoNombre
                            : (item.primeraAccionFotoCorreoNombre || item.accionFotoCorreoNombre);

                          const secondDate = item.segundaFechaReagendada || item.nuevaFechaEntrega;
                          const secondAction = item.segundaAccionEjecutada || item.accionEjecutada;
                          const secondActor = item.segundaAccionEjecutadaPor || item.accionEjecutadaPor;
                          const secondAt = item.segundaAccionEjecutadaAt || item.accionEjecutadaAt;
                          const secondPhoto = item.segundaAccionFotoCorreo || item.accionFotoCorreo;
                          const secondPhotoName = item.segundaAccionFotoCorreoNombre || item.accionFotoCorreoNombre;

                          const openRescheduleEditDesktop = () => {
                            const todayEc = getTodayEcuador();
                            const defaultNextDate = item.nuevaFechaEntrega && item.nuevaFechaEntrega > todayEc
                              ? item.nuevaFechaEntrega
                              : getTomorrowEcuador();
                            setAccionTarget({
                              importacionId: (item as ConsolidatedRepuestoItem)._sourceImportacionId || importacion.id,
                              item,
                              placa: importacion.placa,
                              aseguradora: importacion.aseguradora,
                              sellerName: importacion.sellerName,
                              semLabel: semInfo.label,
                              isEditMode: true,
                            });
                            setAccionText(item.accionEjecutada || '');
                            setAccionNuevaFecha(defaultNextDate);
                            const isEditingExisting2da = Boolean(item.segundaFechaReagendada || (item.reagendamientoCount ?? 0) >= 2);
                            setAccionFotoCorreo(isEditingExisting2da ? (item.segundaAccionFotoCorreo || item.accionFotoCorreo || '') : '');
                            setAccionFotoCorreoNombre(isEditingExisting2da ? (item.segundaAccionFotoCorreoNombre || item.accionFotoCorreoNombre || '') : '');
                            setAccionAdvisorName(item.accionEjecutadaPor || importacion.sellerName || '');
                            setAccionAdminCode('');
                            setAccionError('');
                          };

                          const openRescheduleCreateDesktop = () => {
                            const alreadyHasPartial = Boolean(item.accionEjecutada || item.nuevaFechaEntrega || item.accionFotoCorreo);
                            setAccionTarget({
                              importacionId: (item as ConsolidatedRepuestoItem)._sourceImportacionId || importacion.id,
                              item,
                              placa: importacion.placa,
                              aseguradora: importacion.aseguradora,
                              sellerName: importacion.sellerName,
                              semLabel: semInfo.label,
                              isEditMode: alreadyHasPartial,
                            });
                            setAccionText(item.accionEjecutada || '');
                            setAccionNuevaFecha(item.nuevaFechaEntrega || getTomorrowEcuador());
                            setAccionFotoCorreo(item.accionFotoCorreo || '');
                            setAccionFotoCorreoNombre(item.accionFotoCorreoNombre || '');
                            setAccionAdvisorName(item.accionEjecutadaPor || importacion.sellerName || '');
                            setAccionAdminCode('');
                            setAccionError('');
                          };

                          return (
                            <div
                              key={item.id || idx}
                              className={`transition-colors ${
                                isCancelled
                                  ? 'bg-slate-50/90 text-slate-500'
                                  : isRedAlert
                                    ? 'bg-rose-50/25'
                                    : isYellowAlert
                                      ? 'bg-amber-50/25'
                                      : 'bg-white hover:bg-slate-50/50'
                              }`}
                            >
                              {/* FILA PRINCIPAL COMPILADA */}
                              <div className="px-5 py-3.5 grid grid-cols-[minmax(0,2.2fr)_minmax(150px,1.15fr)_minmax(150px,1fr)_minmax(130px,0.85fr)_auto] gap-4 items-center">
                                
                                {/* 1. REPUESTO (CÓDIGO + DESCRIPCIÓN + FECHA REGISTRO) */}
                                <div className="min-w-0 space-y-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="inline-flex items-center gap-1.5 font-mono font-bold text-xs text-slate-900">
                                      {isCancelled ? (
                                        <Ban className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                      ) : (
                                        <Package className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                      )}
                                      <span className={isCancelled ? 'line-through text-slate-500' : ''}>{item.codigo}</span>
                                    </span>
                                    <span className="text-slate-300" aria-hidden="true">·</span>
                                    <span
                                      className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 tabular-nums"
                                      title="Fecha automática de registro (inmutable)"
                                    >
                                      <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                                      <span>Reg: {formatUploadDateEcuador(item.createdAt || importacion.createdAt)}</span>
                                    </span>
                                  </div>
                                  <p className={`text-xs leading-snug break-words ${isCancelled ? 'line-through text-slate-500' : 'text-slate-700 font-medium'}`}>
                                    {item.descripcion}
                                  </p>
                                </div>

                                {/* 2. FECHAS Y ENTREGA COMPILADAS */}
                                <div className="min-w-0 space-y-1 text-[11px]">
                                  {item.nuevaFechaEntrega ? (
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className={`inline-flex items-center gap-1 font-mono font-bold px-1.5 py-0.5 rounded border ${
                                        semInfo.isReagendado2da
                                          ? 'text-fuchsia-900 bg-fuchsia-50 border-fuchsia-200'
                                          : 'text-indigo-800 bg-indigo-50 border-indigo-200'
                                      }`}>
                                        <Calendar className="w-3 h-3 shrink-0" />
                                        <span>{semInfo.isReagendado2da ? `2da: ${secondDate}` : `1ra: ${firstDate}`}</span>
                                      </span>
                                      <span className="font-mono text-[10px] text-slate-400 line-through">
                                        {item.fechaOfrecida}
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-1 font-mono font-semibold text-slate-800">
                                      <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                                      <span className={isCancelled ? 'line-through text-slate-400' : ''}>{item.fechaOfrecida}</span>
                                    </div>
                                  )}

                                  <div>
                                    {isCancelled ? (
                                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-600">
                                        <Ban className="w-3 h-3 text-slate-500 shrink-0" />
                                        <span>Cancelado: {item.fechaCancelacion || 'Reg.'}</span>
                                      </span>
                                    ) : isDelivered && item.fechaEntrega ? (
                                      <span className="inline-flex items-center gap-1 font-mono font-bold text-emerald-700">
                                        <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                        <span>Entrega: {item.fechaEntrega}</span>
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                                        <Clock className="w-3 h-3 text-amber-600 shrink-0" />
                                        <span>Entrega: Pendiente</span>
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* 3. SEMÁFORO */}
                                <div className="min-w-0">
                                  {isCancelled ? (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] border bg-slate-100 text-slate-700 border-slate-300 font-bold whitespace-nowrap">
                                      <span className="w-2 h-2 rounded-full bg-slate-500 shrink-0"></span>
                                      <span>Fuera de semáforo</span>
                                    </span>
                                  ) : (
                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] border whitespace-nowrap ${semInfo.badgeClass}`}>
                                      <span className={`w-2 h-2 rounded-full ${semInfo.dotColor} shrink-0`}></span>
                                      <span>{semInfo.label}</span>
                                    </span>
                                  )}
                                </div>

                                {/* 4. CUMPLIMIENTO / CONTADOR DE DÍAS */}
                                <div className="min-w-0 text-xs tabular-nums">
                                  {isCancelled ? (
                                    <span className="text-[11px] font-semibold text-slate-500">Excluido</span>
                                  ) : isDelivered && daysDiff !== null ? (
                                    <span className={`inline-flex items-center px-2 py-0.5 rounded-md font-mono font-bold text-[11px] border ${
                                      daysDiff <= 0 
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
                                        : daysDiff <= 3 
                                          ? 'bg-amber-50 text-amber-900 border-amber-200' 
                                          : 'bg-rose-50 text-rose-800 border-rose-200'
                                    }`}>
                                      {daysDiff > 0 ? `+${daysDiff}d demora` : daysDiff === 0 ? '0d (a tiempo)' : `${Math.abs(daysDiff)}d anticip.`}
                                    </span>
                                  ) : (
                                    <div className="space-y-0.5">
                                      <span className="text-[11px] font-semibold text-slate-600 block">
                                        En tránsito
                                      </span>
                                      {item.nuevaFechaEntrega && (
                                        <span className="text-[10px] font-semibold text-indigo-600 block">
                                          Base: Reagendada
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>

                                {/* 5. ACCIONES (COMPACTAS Y SIEMPRE VISIBLES) */}
                                <div className="flex items-center justify-end gap-1.5 shrink-0 min-w-[175px]">
                                  {isCancelled ? (
                                    <span className="text-[11px] text-slate-700 font-bold inline-flex items-center gap-1 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-300 whitespace-nowrap">
                                      <Ban className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                      <span>Cancelado</span>
                                    </span>
                                  ) : !isDelivered ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setDeliveryTarget({
                                            importacionId: (item as ConsolidatedRepuestoItem)._sourceImportacionId || importacion.id,
                                            item,
                                            placa: importacion.placa,
                                            aseguradora: importacion.aseguradora,
                                          });
                                          setDeliveryDate(getTodayEcuador());
                                          setDeliveryNotes('');
                                        }}
                                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 shadow-xs transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
                                        title={`Registrar entrega individual para el ítem ${item.codigo}`}
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                        <span>Entregar</span>
                                      </button>
                                      {onCancelItem && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setCancelTarget({
                                              importacionId: (item as ConsolidatedRepuestoItem)._sourceImportacionId || importacion.id,
                                              item,
                                              placa: importacion.placa,
                                              aseguradora: importacion.aseguradora,
                                            });
                                            setCancelMotivo('');
                                            setCancelSupervisorCode('');
                                            setCancelError('');
                                          }}
                                          className="px-2 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 hover:text-rose-700 border border-slate-300 hover:border-rose-300 text-[11px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
                                          title="Cancelar este ítem (requiere contraseña de supervisor)"
                                        >
                                          <Ban className="w-3 h-3 shrink-0" />
                                          <span>Cancelar</span>
                                        </button>
                                      )}
                                    </>
                                  ) : (
                                    <span className="text-[11px] text-emerald-800 font-bold inline-flex items-center gap-1 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 whitespace-nowrap">
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                      <span>Entregado</span>
                                    </span>
                                  )}
                                  {onDeleteItem && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const sourceId = (item as ConsolidatedRepuestoItem)._sourceImportacionId || importacion.id;
                                        const sameDocCount = itemsList.filter(
                                          (x) => ((x as ConsolidatedRepuestoItem)._sourceImportacionId || importacion.id) === sourceId
                                        ).length;
                                        setItemToDeleteSingle({
                                          importacionId: sourceId,
                                          item,
                                          placa: importacion.placa,
                                          aseguradora: importacion.aseguradora,
                                          isLastItem: sameDocCount <= 1,
                                        });
                                        setDeleteItemSupervisorCode('');
                                        setDeleteItemError('');
                                      }}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 hover:border-rose-300 transition-colors cursor-pointer shrink-0"
                                      title={`Eliminar ítem ${item.codigo} (requiere contraseña de supervisor)`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span className="sr-only">Eliminar Ítem</span>
                                    </button>
                                  )}
                                </div>

                              </div>

                              {/* SUB-BANDA UNIFICADA DE CANCELACIÓN / REAGENDAMIENTOS / SEMÁFORO ROJO O AMARILLO */}
                              {hasSubRow && (
                                <div className={`px-5 py-3 border-t border-slate-200/70 ${
                                  isCancelled
                                    ? 'bg-slate-100/70'
                                    : isRedAlert
                                      ? 'bg-rose-50/60'
                                      : isYellowAlert && !hasRecordedAction
                                        ? 'bg-amber-50/65'
                                        : isYellowAlert
                                          ? 'bg-amber-50/45'
                                          : 'bg-purple-50/35'
                                }`}>
                                  {isCancelled ? (
                                    <div className="flex items-center justify-between gap-3 flex-wrap text-xs">
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <Ban className="w-4 h-4 text-slate-600 shrink-0" />
                                        <div className="min-w-0">
                                          <span className="text-[11px] font-bold text-slate-800">
                                            Ítem cancelado por supervisor · {item.fechaCancelacion || 'Registrada'}
                                          </span>
                                          <p className="text-xs text-slate-600 mt-0.5">
                                            <strong>Motivo:</strong> {item.motivoCancelacion || 'Cancelación autorizada por supervisor'}
                                          </p>
                                        </div>
                                      </div>
                                      <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                                        Excluido de contadores y semáforos
                                      </span>
                                    </div>
                                  ) : hasRecordedAction ? (
                                    <div className="space-y-2.5">
                                      {/* Cabecera unificada */}
                                      <div className="flex items-center justify-between gap-3 flex-wrap">
                                        <div className="flex items-center gap-2 flex-wrap text-xs">
                                          <ClipboardCheck className={`w-4 h-4 shrink-0 ${
                                            isRedAlert ? 'text-rose-700' : isYellowAlert ? 'text-amber-700' : semInfo.isReagendado2da ? 'text-fuchsia-700' : 'text-purple-700'
                                          }`} />
                                          <span className={`font-bold ${
                                            isRedAlert ? 'text-rose-900' : isYellowAlert ? 'text-amber-900' : semInfo.isReagendado2da ? 'text-fuchsia-950' : 'text-purple-900'
                                          }`}>
                                            {semInfo.isReagendado2da
                                              ? 'Historial de Reagendamientos (1ra y 2da vez)'
                                              : 'Historial de Reagendamiento'}
                                          </span>
                                          <span className="text-slate-300" aria-hidden="true">·</span>
                                          <span className="text-[11px] font-mono text-slate-500">
                                            Ofrecida original: <span className="line-through font-semibold">{item.fechaOfrecida}</span>
                                          </span>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                                            <Lock className="w-3 h-3 shrink-0" />
                                            <span>Solo Admin</span>
                                          </span>
                                          {onSaveItemAccionEjecutada && (
                                            <button
                                              type="button"
                                              onClick={openRescheduleEditDesktop}
                                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                                                isRedAlert
                                                  ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700 shadow-xs'
                                                  : isYellowAlert
                                                    ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 border-amber-600 shadow-xs'
                                                    : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                                              }`}
                                              title="Registrar 2da fecha reagendada o editar con contraseña de administrador"
                                            >
                                              <KeyRound className={`w-3.5 h-3.5 shrink-0 ${
                                                isRedAlert ? 'text-white' : isYellowAlert ? 'text-slate-950' : 'text-amber-700'
                                              }`} />
                                              <span>
                                                {isRedAlert || isYellowAlert
                                                  ? (semInfo.isReagendado2da ? 'Gestionar 2da Reag. (Admin)' : 'Reagendar 2da vez (Admin)')
                                                  : (semInfo.isReagendado2da ? 'Editar 2da Reag. (Admin)' : 'Reagendar 2da vez (Admin)')}
                                              </span>
                                            </button>
                                          )}
                                        </div>
                                      </div>

                                      {/* Tarjetas cronológicas cohesivas (1 columna hasta xl si hay 2da reag., 2 en xl+) */}
                                      <div className={`grid gap-3 ${semInfo.isReagendado2da ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'}`}>
                                        {/* Tarjeta 1er Reagendamiento */}
                                        <div className="bg-white rounded-xl border border-purple-200/80 p-3 flex items-center justify-between gap-3 min-w-0">
                                          <div className="min-w-0 flex-1 space-y-1">
                                            <div className="flex items-center gap-2 flex-wrap text-[11px]">
                                              <span className="inline-flex items-center gap-1 font-mono font-bold text-purple-900">
                                                <Calendar className="w-3 h-3 text-purple-600 shrink-0" />
                                                <span>1er Reag.: {firstDate}</span>
                                              </span>
                                              {!semInfo.isReagendado2da && (
                                                <>
                                                  <span className="text-slate-300" aria-hidden="true">·</span>
                                                  <span className={`font-bold ${
                                                    isRedAlert ? 'text-rose-700' : isYellowAlert ? 'text-amber-700' : 'text-purple-700'
                                                  }`}>
                                                    {isRedAlert
                                                      ? 'Vencida'
                                                      : isYellowAlert
                                                        ? `Alerta ${semInfo.remainingDays}d`
                                                        : 'Base activa'}
                                                  </span>
                                                </>
                                              )}
                                              {(firstActor || firstAt) && (
                                                <>
                                                  <span className="text-slate-300" aria-hidden="true">·</span>
                                                  <span className="text-slate-500 font-medium">
                                                    {firstActor || ''}
                                                    {firstActor && firstAt ? ' · ' : ''}
                                                    {formatDateTimeEcuador(firstAt)}
                                                  </span>
                                                </>
                                              )}
                                            </div>
                                            {firstAction && (
                                              <p className="text-xs font-medium text-slate-800 leading-snug break-words">{firstAction}</p>
                                            )}
                                          </div>

                                          {firstPhoto && (
                                            <button
                                              type="button"
                                              onClick={() => openPhotoPreview({
                                                src: firstPhoto,
                                                title: `1er Reagendamiento (${firstDate || 'Histórico'}) — ${importacion.placa} (${item.codigo})`,
                                                subtitle: firstPhotoName || 'Evidencia fotográfica del correo al seguro'
                                              })}
                                              className="shrink-0 flex items-center gap-2 p-1.5 rounded-xl bg-indigo-50/70 hover:bg-indigo-100/80 border border-indigo-200 transition-colors cursor-pointer"
                                              title="Ampliar fotografía del correo"
                                            >
                                              <img
                                                src={firstPhoto}
                                                alt="Correo 1er reagendamiento"
                                                className="w-11 h-11 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                                              />
                                              <div className="text-left pr-1">
                                                <span className="text-[11px] font-bold text-indigo-900 flex items-center gap-1 whitespace-nowrap">
                                                  <ZoomIn className="w-3 h-3 text-indigo-600 shrink-0" />
                                                  <span>Ver foto</span>
                                                </span>
                                                <span className="text-[10px] text-slate-500 block max-w-[95px] truncate">
                                                  {firstPhotoName || 'Correo seguro'}
                                                </span>
                                              </div>
                                            </button>
                                          )}
                                        </div>

                                        {/* Tarjeta 2do Reagendamiento */}
                                        {semInfo.isReagendado2da && (
                                          <div className={`bg-white rounded-xl border p-3 flex items-center justify-between gap-3 min-w-0 ${
                                            isRedAlert ? 'border-rose-300' : isYellowAlert ? 'border-amber-300' : 'border-fuchsia-300'
                                          }`}>
                                            <div className="min-w-0 flex-1 space-y-1">
                                              <div className="flex items-center gap-2 flex-wrap text-[11px]">
                                                <span className={`inline-flex items-center gap-1 font-mono font-bold ${
                                                  isRedAlert ? 'text-rose-900' : isYellowAlert ? 'text-amber-950' : 'text-fuchsia-950'
                                                }`}>
                                                  <Calendar className="w-3 h-3 shrink-0" />
                                                  <span>2do Reag.: {secondDate}</span>
                                                </span>
                                                <span className="text-slate-300" aria-hidden="true">·</span>
                                                <span className={`font-bold ${
                                                  isRedAlert ? 'text-rose-700' : isYellowAlert ? 'text-amber-700' : 'text-fuchsia-700'
                                                }`}>
                                                  {isRedAlert
                                                    ? 'Vencida'
                                                    : isYellowAlert
                                                      ? `Alerta ${semInfo.remainingDays}d`
                                                      : 'Base activa'}
                                                </span>
                                                {(secondActor || secondAt) && (
                                                  <>
                                                    <span className="text-slate-300" aria-hidden="true">·</span>
                                                    <span className="text-slate-500 font-medium">
                                                      {secondActor || ''}
                                                      {secondActor && secondAt ? ' · ' : ''}
                                                      {formatDateTimeEcuador(secondAt)}
                                                    </span>
                                                  </>
                                                )}
                                              </div>
                                              {secondAction && (
                                                <p className="text-xs font-medium text-slate-800 leading-snug break-words">{secondAction}</p>
                                              )}
                                            </div>

                                            {secondPhoto && (
                                              <button
                                                type="button"
                                                onClick={() => openPhotoPreview({
                                                  src: secondPhoto,
                                                  title: `2do Reagendamiento (${secondDate || ''}) — ${importacion.placa} (${item.codigo})`,
                                                  subtitle: secondPhotoName || 'Evidencia fotográfica del 2do correo al seguro'
                                                })}
                                                className="shrink-0 flex items-center gap-2 p-1.5 rounded-xl bg-fuchsia-50/70 hover:bg-fuchsia-100/80 border border-fuchsia-200 transition-colors cursor-pointer"
                                                title="Ampliar fotografía del 2do correo"
                                              >
                                                <img
                                                  src={secondPhoto}
                                                  alt="Correo 2do reagendamiento"
                                                  className="w-11 h-11 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                                                />
                                                <div className="text-left pr-1">
                                                  <span className="text-[11px] font-bold text-fuchsia-950 flex items-center gap-1 whitespace-nowrap">
                                                    <ZoomIn className="w-3 h-3 text-fuchsia-600 shrink-0" />
                                                    <span>Ver foto</span>
                                                  </span>
                                                  <span className="text-[10px] text-slate-500 block max-w-[95px] truncate">
                                                    {secondPhotoName || '2do correo'}
                                                  </span>
                                                </div>
                                              </button>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="flex items-center justify-between gap-3 flex-wrap">
                                      <div className={`flex items-center gap-2 text-xs font-semibold ${
                                        isYellowAlert ? 'text-amber-950' : 'text-rose-900'
                                      }`}>
                                        <AlertCircle className={`w-4 h-4 shrink-0 ${
                                          isYellowAlert ? 'text-amber-600' : 'text-rose-600'
                                        }`} />
                                        <span>
                                          {semInfo.nivel === 'rojo_vencido' ? (
                                            <>
                                              <strong>Semáforo Rojo vencido (no gestionado el mismo día):</strong> Requiere <strong>clave de administrador</strong> junto con la <strong>ACCIÓN EJECUTADA</strong>, <strong>NUEVA FECHA</strong> y <strong>FOTO DEL CORREO</strong>.
                                            </>
                                          ) : isYellowAlert ? (
                                            <>
                                              <strong>Semáforo Amarillo activo ({semInfo.remainingDays === 1 ? 'vence en 1 día' : `faltan ${semInfo.remainingDays} días`}):</strong> Registra obligatoriamente la <strong>ACCIÓN EJECUTADA</strong>, la <strong>NUEVA FECHA</strong> y la <strong>FOTO DEL CORREO</strong> al seguro.
                                            </>
                                          ) : (
                                            <>
                                              <strong>Semáforo Rojo activo:</strong> Registra obligatoriamente la <strong>ACCIÓN EJECUTADA</strong>, la <strong>NUEVA FECHA</strong> y la <strong>FOTO DEL CORREO</strong> al seguro.
                                            </>
                                          )}
                                        </span>
                                      </div>
                                      {canRegisterAccion && (
                                        <button
                                          type="button"
                                          onClick={openRescheduleCreateDesktop}
                                          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer active:scale-95 shrink-0 ${
                                            isYellowAlert
                                              ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 border border-amber-600'
                                              : 'bg-rose-600 hover:bg-rose-700 text-white'
                                          }`}
                                        >
                                          {semInfo.nivel === 'rojo_vencido' ? (
                                            <KeyRound className="w-3.5 h-3.5" />
                                          ) : (
                                            <ClipboardCheck className="w-3.5 h-3.5" />
                                          )}
                                          <span>
                                            {semInfo.nivel === 'rojo_vencido'
                                              ? 'Registrar Acción (Admin)'
                                              : 'Registrar Acción y Nueva Fecha'}
                                          </span>
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

              </div>
            );
          })
        )}
      </div>

      {/* MODAL 1: REGISTRAR NUEVA ORDEN DE IMPORTACIÓN (POR PLACA) - SIN FECHA DE ENTREGA */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="relative w-full max-w-2xl max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
            
            {/* Modal Header (Fijo) */}
            <div className="shrink-0 bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 p-4 sm:p-5 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/30 flex items-center justify-center text-cyan-300 shrink-0">
                  <Car className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold tracking-tight text-white truncate">
                    Registrar ORDEN de Importación
                  </h3>
                  <p className="text-[11px] text-cyan-200/80 truncate">
                    Formulario oficial: Asesor, Aseguradora (CRM) y PLACA con repuestos
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-300 hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white/10 cursor-pointer shrink-0"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Contenido deslizable */}
            <div className="flex-1 min-h-0 overflow-y-auto">
              {/* Aviso de Inmutabilidad y Entrega por Ítems */}
              <div className="bg-amber-50 p-3.5 border-b border-amber-200 flex items-start gap-2.5 text-amber-900 text-xs">
                <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  <strong>Regla de negocio:</strong> Una vez guardados, los ítems y datos de la ORDEN <strong>NO SON EDITABLES</strong>. La fecha de entrega se registrará individualmente <strong>por cada ítem</strong> cuando llegue el repuesto físico.
                </p>
              </div>

              {/* Formulario */}
              <form onSubmit={handleCreateSubmit} className="p-4 sm:p-5 space-y-4">
                
                {formError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Fecha automática de subida del registro (solo lectura, no editable) */}
                <div className="flex items-center justify-between gap-2 flex-wrap px-3.5 py-2.5 bg-slate-100 rounded-xl border border-slate-200 text-xs">
                  <div className="flex items-center gap-2 text-slate-700 font-bold">
                    <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Fecha de Registro (Automática · No editable):</span>
                  </div>
                  <span className="font-mono font-black text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                    {getTodayEcuador()}
                  </span>
                </div>

                {/* GRID: 1.- ASESOR & 2.- ASEGURADORA CON FOTO DEL CRM */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  
                  {/* 1. Asesor */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      1. Asesor Comercial *
                    </label>
                    <select
                      value={formSellerId}
                      onChange={(e) => setFormSellerId(e.target.value as SellerId)}
                      className="w-full min-h-[42px] px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
                      required
                    >
                      {sellers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} — {s.dealerCompany}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 2. Aseguradora / Cliente tomado de la base de datos de Clientes (CRM) */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between gap-2">
                      <span>2. Aseguradora / Cliente (CRM) *</span>
                      <span className="text-[10px] text-indigo-600 font-semibold shrink-0">{clients.length} Clientes oficiales</span>
                    </label>
                    <select
                      value={formClientId}
                      onChange={(e) => handleFormClientChange(e.target.value)}
                      className={`w-full min-h-[42px] px-3 py-2 text-xs border rounded-xl focus:outline-hidden focus:ring-2 font-medium ${
                        selectedFormClient && isClientBlocked(selectedFormClient)
                          ? 'bg-rose-50 border-rose-300 text-rose-900 focus:ring-rose-400/30 focus:border-rose-500'
                          : 'bg-white border-slate-300 focus:ring-indigo-500/20 focus:border-indigo-500'
                      }`}
                      required
                    >
                      {!formClientId && (
                        <option value="">— Seleccionar aseguradora activa —</option>
                      )}
                      {clients.map((c) => {
                        const blocked = isClientBlocked(c);
                        return (
                          <option key={c.id} value={c.id}>
                            {blocked ? '🔒 [BLOQUEADO] ' : ''}{c.company || c.name}
                          </option>
                        );
                      })}
                    </select>

                    {/* VISTA PREVIA DE LA FOTO DEL CLIENTE SELECCIONADO (Sirve de guía visual) */}
                    {selectedFormClient && (() => {
                      const blocked = isClientBlocked(selectedFormClient);
                      const blockInfo = getClientBlockInfo(selectedFormClient);
                      return (
                        <div className={`mt-2 p-2 border rounded-xl flex items-center gap-2.5 ${blocked ? 'bg-rose-50 border-rose-200' : 'bg-slate-50 border-slate-200'}`}>
                          <div className="relative shrink-0">
                            <img 
                              src={selectedFormClient.photo || resolveClientPhoto(selectedFormClient)} 
                              alt={selectedFormClient.company || selectedFormClient.name} 
                              className={`w-8 h-8 rounded-lg object-contain bg-white p-0.5 border border-slate-200 ${blocked ? 'grayscale opacity-75' : ''}`}
                            />
                            {blocked && (
                              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-xs" title="Cliente bloqueado">
                                <Ban className="w-2.5 h-2.5" />
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <span className={`text-[10px] uppercase font-bold block leading-tight ${blocked ? 'text-rose-700' : 'text-slate-400'}`}>
                              {blocked ? 'Cliente Bloqueado · Autorizado Admin' : 'Guía Visual Cliente:'}
                            </span>
                            <span className="text-xs font-bold text-slate-800 truncate block">
                              {selectedFormClient.company || selectedFormClient.name}
                            </span>
                            {blocked && blockInfo.blockedReason && (
                              <span className="text-[10px] text-rose-700 block truncate">
                                Motivo: {blockInfo.blockedReason}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                </div>

                {/* 3. CAMPO PLACA CON VALIDACIÓN EN TIEMPO REAL (MÁXIMO 7 CARACTERES) */}
                <div className="p-3.5 sm:p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Car className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>3. PLACA de la ORDEN *</span>
                    </label>
                    <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-md border shrink-0 ${
                      formPlaca.length === 7 
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-300' 
                        : 'bg-amber-50 text-amber-800 border-amber-300'
                    }`}>
                      {formPlaca.length} / 7 caracteres
                    </span>
                  </div>

                  <div className="relative">
                    <input
                      type="text"
                      value={formPlaca}
                      onChange={(e) => handlePlacaChange(e.target.value)}
                      placeholder="Ej: PBA1234 o PCX9876"
                      maxLength={7}
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono font-black tracking-widest uppercase border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 bg-white"
                      required
                    />
                  </div>

                  {/* Mensaje de validación en tiempo real */}
                  <div className="text-[11px] flex items-center gap-1.5">
                    {formPlaca.length === 0 ? (
                      <span className="text-slate-400">
                        Digita los 7 caracteres alfanuméricos de la placa de la orden (sin espacios ni símbolos).
                      </span>
                    ) : formPlaca.length < 7 ? (
                      <span className="text-amber-700 font-semibold flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                        <span>Faltan {7 - formPlaca.length} caracter(es) para completar los 7 dígitos requeridos.</span>
                      </span>
                    ) : (
                      <span className="text-emerald-700 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Placa válida (7 caracteres). Filas de repuestos habilitadas a continuación.</span>
                      </span>
                    )}
                  </div>

                  {existingActiveForPlaca && (
                    <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-[11px] text-indigo-900 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                      <span>
                        Ya existe una orden activa para la placa <strong>{formPlaca}</strong> ({existingActiveForPlaca.items?.length || 0} repuesto(s)). Al guardar, estos nuevos ítems se agregarán a esa misma orden sin duplicarla.
                      </span>
                    </div>
                  )}
                </div>

                {/* FILA DE ÍTEMS DESPLEGABLE POR ORDEN (SIN FECHA DE ENTREGA INICIAL) */}
                {isPlacaValid ? (
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-200 pb-2">
                      <div className="flex items-center gap-1.5">
                        <Package className="w-4 h-4 text-indigo-600 shrink-0" />
                        <h4 className="text-xs font-bold text-slate-900">
                          Repuestos e Ítems para ORDEN Placa {formPlaca} ({repuestoRows.length})
                        </h4>
                      </div>

                      {/* BOTÓN + AGREGAR ÍTEM */}
                      <button
                        type="button"
                        onClick={handleAddRepuestoRow}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center gap-1 border border-indigo-200 transition-all cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ AGREGAR Ítem</span>
                      </button>
                    </div>

                    <div className="space-y-3">
                      {repuestoRows.map((row, index) => (
                        <div 
                          key={row.tempId} 
                          className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3 relative group"
                        >
                          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                            <span className="font-bold text-indigo-900 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                              Ítem #{index + 1}
                            </span>
                            {repuestoRows.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveRepuestoRow(row.tempId)}
                                className="min-h-[32px] px-2 text-rose-600 hover:text-rose-800 flex items-center gap-0.5 cursor-pointer text-[11px]"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Quitar fila</span>
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {/* CÓDIGO */}
                            <div>
                              <label className="block text-[10px] uppercase font-bold text-slate-600 mb-0.5">
                                CÓDIGO *
                              </label>
                              <input
                                type="text"
                                value={row.codigo}
                                onChange={(e) => handleUpdateRepuestoRow(row.tempId, 'codigo', e.target.value)}
                                placeholder="Ej: KIT-EMB-01"
                                className="w-full min-h-[40px] px-2.5 py-1.5 text-xs font-mono font-bold border border-slate-300 rounded-lg focus:outline-hidden focus:border-indigo-500 bg-white"
                                required
                              />
                            </div>

                            {/* DESCRIPCIÓN */}
                            <div>
                              <label className="block text-[10px] uppercase font-bold text-slate-600 mb-0.5">
                                DESCRIPCIÓN *
                              </label>
                              <input
                                type="text"
                                value={row.descripcion}
                                onChange={(e) => handleUpdateRepuestoRow(row.tempId, 'descripcion', e.target.value)}
                                placeholder="Ej: Kit de embrague reforzado"
                                className="w-full min-h-[40px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-hidden focus:border-indigo-500 bg-white"
                                required
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                            {/* FECHA OFRECIDA */}
                            <div>
                              <label className="block text-[10px] uppercase font-bold text-slate-600 mb-0.5">
                                FECHA OFRECIDA *
                              </label>
                              <input
                                type="date"
                                value={row.fechaOfrecida}
                                onChange={(e) => handleUpdateRepuestoRow(row.tempId, 'fechaOfrecida', e.target.value)}
                                className="w-full min-h-[40px] px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-hidden focus:border-indigo-500 bg-white"
                                required
                              />
                            </div>

                            {/* NOTA INFORMATIVA: LA ENTREGA SE REGISTRA POR ÍTEM POSTERIORMENTE */}
                            <div className="p-2 bg-amber-50/80 rounded-lg border border-amber-200/70 text-[11px] text-amber-800 flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>
                                Estado: <strong>Pendiente</strong>. La entrega se registrará por ítem al recibirlo.
                              </span>
                            </div>
                          </div>

                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-slate-50 border border-dashed border-slate-300 rounded-xl text-center text-xs text-slate-500">
                    Completa los 7 caracteres de la <strong>PLACA</strong> para desplegar la fila de repuestos de la ORDEN.
                  </div>
                )}

                {/* Botones de Acción */}
                <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    disabled={isSubmitting}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting || !isPlacaValid}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-5 py-2 text-xs font-bold text-white bg-gradient-to-r from-cyan-500 via-indigo-600 to-purple-600 hover:from-cyan-400 hover:to-purple-500 rounded-xl shadow-md shadow-indigo-600/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>{isSubmitting ? 'Guardando ORDEN...' : 'Guardar ORDEN (Inmutable)'}</span>
                  </button>
                </div>

              </form>
            </div>

          </div>
        </div>
      )}

      {/* MODAL 2: REGISTRAR FECHA DE ENTREGA REAL POR ÍTEM INDIVIDUAL */}
      {deliveryTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="relative w-full max-w-md max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
            
            {/* Modal Header */}
            <div className="shrink-0 bg-gradient-to-r from-emerald-950 via-teal-950 to-slate-900 p-4 sm:p-5 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold tracking-tight text-white truncate">
                    Registrar Entrega de Ítem / Repuesto
                  </h3>
                  <p className="text-[11px] text-emerald-200/80 truncate">
                    Registro individual de entrega para este repuesto específico
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeliveryTarget(null);
                  setDeliveryError('');
                }}
                className="text-slate-300 hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white/10 cursor-pointer shrink-0"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              {/* Resumen del repuesto específico y ORDEN */}
              <div className="p-4 bg-slate-50 border-b border-slate-200 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-mono font-black text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                    ORDEN Placa: {deliveryTarget.placa}
                  </span>
                  <span className="font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                    {deliveryTarget.aseguradora}
                  </span>
                </div>
                
                <div className="p-2.5 bg-white rounded-xl border border-slate-200 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Ítem seleccionado a entregar:</span>
                  <p className="font-mono font-bold text-slate-900 text-xs">
                    Código: {deliveryTarget.item.codigo}
                  </p>
                  <p className="text-slate-700 text-[11px] leading-relaxed">{deliveryTarget.item.descripcion}</p>
                  <div className="text-[11px] text-slate-600 pt-1 flex items-center justify-between flex-wrap gap-2 border-t border-slate-100">
                    {deliveryTarget.item.nuevaFechaEntrega ? (
                      <>
                        <span>
                          Nueva Fecha Base: <strong className="font-mono text-indigo-800">{deliveryTarget.item.nuevaFechaEntrega}</strong>
                        </span>
                        <span className="text-slate-400 line-through font-mono">
                          Orig: {deliveryTarget.item.fechaOfrecida}
                        </span>
                      </>
                    ) : (
                      <span>Fecha Ofrecida: <strong className="font-mono text-slate-900">{deliveryTarget.item.fechaOfrecida}</strong></span>
                    )}
                  </div>
                </div>

                <p className="text-[10px] text-slate-500 italic">
                  * Este registro aplicará exclusivamente a este repuesto. Los demás ítems de la placa continuarán pendientes hasta su entrega individual.
                </p>
              </div>

              {/* Formulario */}
              <form onSubmit={handleSaveDeliverySubmit} className="p-4 sm:p-5 space-y-4">
                {deliveryError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{deliveryError}</span>
                  </div>
                )}

                {/* Fecha de Entrega */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    📅 Fecha de Entrega Real de este Ítem *
                  </label>
                  <input
                    type="date"
                    value={deliveryDate}
                    min={getTodayEcuador()}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-xs font-mono font-bold border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white"
                    required
                  />
                  <p className="text-[10px] text-emerald-700 font-medium mt-1">
                    Regla de validación: La fecha de entrega no puede ser anterior al día de hoy ({getTodayEcuador()}).
                  </p>
                </div>

                {/* Vista previa del Contador de Días para este repuesto */}
                {deliveryDate && getEffectiveTargetDate(deliveryTarget.item) && (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-slate-600">
                      {deliveryTarget.item.nuevaFechaEntrega
                        ? 'Días calculados sobre Nueva Fecha:'
                        : 'Días de demora para este ítem:'}
                    </span>
                    {(() => {
                      const diff = calculateDaysDifference(getEffectiveTargetDate(deliveryTarget.item), deliveryDate);
                      if (diff === null) return <span>-</span>;
                      return (
                        <span className={`font-mono font-black ${diff <= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {diff > 0 ? `+${diff} días de demora` : `${diff} días (a tiempo)`}
                        </span>
                      );
                    })()}
                  </div>
                )}

                {/* Observaciones (opcional) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Notas de Entrega / Guía de Remisión (Opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={deliveryNotes}
                    onChange={(e) => setDeliveryNotes(e.target.value)}
                    placeholder="Ej: Entregado conforme en taller, guía #98765..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white"
                  />
                </div>

                {/* Botones de acción */}
                <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDeliveryTarget(null);
                      setDeliveryError('');
                    }}
                    disabled={isSavingDelivery}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingDelivery}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md shadow-emerald-600/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isSavingDelivery ? 'Guardando...' : 'Confirmar Entrega de este Ítem'}</span>
                  </button>
                </div>

              </form>
            </div>

          </div>
        </div>
      )}

      {/* MODAL 2B: CANCELAR ÍTEM INDIVIDUAL (PROTEGIDO CON CONTRASEÑA DE SUPERVISOR) */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="relative w-full max-w-md max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">

            {/* Modal Header */}
            <div className="shrink-0 bg-gradient-to-r from-slate-900 via-slate-800 to-rose-950 p-4 sm:p-5 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-400/30 flex items-center justify-center text-rose-300 shrink-0">
                  <Ban className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold tracking-tight text-white truncate">
                    Cancelar Ítem (Solo Supervisor)
                  </h3>
                  <p className="text-[11px] text-slate-300 truncate">
                    El ítem saldrá de los semáforos; la orden permanecerá intacta
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCancelTarget(null);
                  setCancelError('');
                }}
                className="text-slate-300 hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white/10 cursor-pointer shrink-0"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              {/* Resumen del ítem a cancelar */}
              <div className="p-4 bg-slate-50 border-b border-slate-200 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-mono font-black text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                    ORDEN Placa: {cancelTarget.placa}
                  </span>
                  <span className="font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                    {cancelTarget.aseguradora}
                  </span>
                </div>

                <div className="p-2.5 bg-white rounded-xl border border-slate-200 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Ítem seleccionado para cancelar:</span>
                  <p className="font-mono font-bold text-slate-900 text-xs">
                    Código: {cancelTarget.item.codigo}
                  </p>
                  <p className="text-slate-700 text-[11px] leading-relaxed">{cancelTarget.item.descripcion}</p>
                  <div className="text-[11px] text-slate-600 pt-1 flex items-center justify-between flex-wrap gap-2 border-t border-slate-100">
                    <span>Fecha Ofrecida: <strong className="font-mono">{cancelTarget.item.fechaOfrecida}</strong></span>
                    <span>Cancelación: <strong className="font-mono text-slate-900">{getTodayEcuador()}</strong></span>
                  </div>
                </div>

                <p className="text-[10px] text-slate-500">
                  * Solo se cancelará este repuesto. Quedará registrada la fecha de cancelación ({getTodayEcuador()}) en el contador aparte de cancelados.
                </p>
              </div>

              {/* Formulario */}
              <form onSubmit={handleCancelItemSubmit} className="p-4 sm:p-5 space-y-4">
                {cancelError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{cancelError}</span>
                  </div>
                )}

                {/* Fecha automática de cancelación */}
                <div className="flex items-center justify-between gap-2 flex-wrap px-3 py-2 bg-slate-100 rounded-xl border border-slate-200 text-xs">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-500" />
                    <span>Fecha de Cancelación (Automática):</span>
                  </span>
                  <span className="font-mono font-black text-slate-900">{getTodayEcuador()}</span>
                </div>

                {/* Motivo obligatorio */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Motivo de Cancelación *
                  </label>
                  <textarea
                    rows={2}
                    value={cancelMotivo}
                    onChange={(e) => setCancelMotivo(e.target.value)}
                    placeholder="Ej: Repuesto anulado por aseguradora, cambio de siniestro, pieza no requerida..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 bg-white"
                    required
                    autoFocus
                  />
                </div>

                {/* Contraseña de Supervisor */}
                <div className="p-3.5 bg-amber-50/70 rounded-xl border border-amber-200 space-y-1.5">
                  <label className="block text-xs font-black uppercase tracking-wide text-amber-950 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-amber-700" />
                    <span>Contraseña de Supervisor *</span>
                  </label>
                  <input
                    type="password"
                    value={cancelSupervisorCode}
                    onChange={(e) => setCancelSupervisorCode(e.target.value)}
                    placeholder="Ingresa contraseña de supervisor"
                    autoComplete="off"
                    className="w-full min-h-[42px] px-3 py-2 text-xs font-mono font-bold border border-amber-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500/25 focus:border-amber-600 bg-white"
                    required
                  />
                </div>

                {/* Botones */}
                <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCancelTarget(null);
                      setCancelError('');
                    }}
                    disabled={isSavingCancel}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                  >
                    Volver
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingCancel}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-rose-700 rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>{isSavingCancel ? 'Cancelando...' : 'Confirmar ITEM CANCELADO'}</span>
                  </button>
                </div>
              </form>
            </div>

          </div>
        </div>
      )}

      {/* MODAL 2C: ELIMINAR ÍTEM INDIVIDUAL (PROTEGIDO CON CONTRASEÑA DE SUPERVISOR) */}
      {itemToDeleteSingle && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="relative w-full max-w-md max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">

            <div className="shrink-0 bg-gradient-to-r from-rose-950 via-red-950 to-slate-900 p-4 sm:p-5 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-400/30 flex items-center justify-center text-rose-300 shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold tracking-tight text-white truncate">
                    Eliminar Ítem Individual (Solo Supervisor)
                  </h3>
                  <p className="text-[11px] text-rose-200/80 truncate">
                    Solo el supervisor autorizado puede eliminar este repuesto
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setItemToDeleteSingle(null);
                  setDeleteItemError('');
                }}
                className="text-slate-300 hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white/10 cursor-pointer shrink-0"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              <form onSubmit={handleDeleteSingleItemSubmit} className="p-4 sm:p-5 space-y-4">
                <div className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-xl space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-mono font-black text-rose-950">
                      ORDEN Placa: {itemToDeleteSingle.placa}
                    </span>
                    <span className="font-semibold text-rose-700 bg-rose-100/80 px-2 py-0.5 rounded text-[11px]">
                      {itemToDeleteSingle.aseguradora}
                    </span>
                  </div>
                  <p className="font-mono font-bold text-slate-900">
                    Código: {itemToDeleteSingle.item.codigo}
                  </p>
                  <p className="text-[11px] text-slate-700 leading-relaxed">
                    {itemToDeleteSingle.item.descripcion}
                  </p>
                  {itemToDeleteSingle.isLastItem && (
                    <p className="text-[11px] font-bold text-rose-800 pt-1 border-t border-rose-200">
                      Nota: Este es el único ítem restante en este registro, por lo que también se eliminará el registro vacío.
                    </p>
                  )}
                </div>

                {deleteItemError && (
                  <div className="p-3 bg-rose-100 border border-rose-300 rounded-xl text-rose-800 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{deleteItemError}</span>
                  </div>
                )}

                <div className="p-3.5 bg-amber-50/70 rounded-xl border border-amber-200 space-y-1.5">
                  <label className="block text-xs font-black uppercase tracking-wide text-amber-950 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-amber-700" />
                    <span>Contraseña de Supervisor *</span>
                  </label>
                  <input
                    type="password"
                    value={deleteItemSupervisorCode}
                    onChange={(e) => setDeleteItemSupervisorCode(e.target.value)}
                    placeholder="Ingresa contraseña de supervisor"
                    autoComplete="off"
                    className="w-full min-h-[42px] px-3 py-2 text-xs font-mono font-bold border border-amber-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500/25 focus:border-amber-600 bg-white"
                    required
                    autoFocus
                  />
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setItemToDeleteSingle(null);
                      setDeleteItemError('');
                    }}
                    disabled={isDeletingSingleItem}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isDeletingSingleItem}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-md shadow-rose-600/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isDeletingSingleItem ? 'Eliminando...' : 'Autorizar y Eliminar Ítem'}</span>
                  </button>
                </div>
              </form>
            </div>

          </div>
        </div>
      )}

      {/* MODAL 2D: MODIFICAR VENDEDOR Y EMPRESA DE LA ORDEN (PROTEGIDO CON CONTRASEÑA DE SUPERVISOR) */}
      {orderToEditSeller && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="relative w-full max-w-md max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">

            <div className="shrink-0 bg-gradient-to-r from-indigo-950 via-blue-950 to-slate-900 p-4 sm:p-5 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-cyan-300 shrink-0">
                  <Pencil className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold tracking-tight text-white truncate">
                    Modificar Vendedor y Empresa
                  </h3>
                  <p className="text-[11px] text-indigo-200/85 truncate">
                    Cambio autorizado únicamente con clave de supervisor
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOrderToEditSeller(null);
                  setEditOrderError('');
                }}
                className="text-slate-300 hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white/10 cursor-pointer shrink-0"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              <form onSubmit={handleEditOrderSellerSubmit} className="p-4 sm:p-5 space-y-4">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-mono font-black text-slate-900">
                    ORDEN Placa: {orderToEditSeller.placa}
                  </span>
                  <span className="font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                    {orderToEditSeller.aseguradora}
                  </span>
                </div>

                {editOrderError && (
                  <div className="p-3 bg-rose-100 border border-rose-300 rounded-xl text-rose-800 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{editOrderError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Vendedor / Asesor *
                  </label>
                  <select
                    value={editSellerId}
                    onChange={(e) => {
                      const nextId = e.target.value as SellerId;
                      setEditSellerId(nextId);
                      const found = sellers.find((s) => s.id === nextId);
                      if (found?.dealerCompany) {
                        setEditDealerCompany(found.dealerCompany);
                      }
                    }}
                    className="w-full min-h-[42px] px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white font-medium"
                    required
                  >
                    {sellers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.dealerCompany})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Empresa *
                  </label>
                  <select
                    value={editDealerCompany}
                    onChange={(e) => setEditDealerCompany(e.target.value as DealerCompany)}
                    className="w-full min-h-[42px] px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white font-bold"
                    required
                  >
                    <option value="Surmotor">Surmotor</option>
                    <option value="Lanzoty">Lanzoty</option>
                  </select>
                </div>

                <div className="p-3.5 bg-amber-50/70 rounded-xl border border-amber-200 space-y-1.5">
                  <label className="block text-xs font-black uppercase tracking-wide text-amber-950 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-amber-700" />
                    <span>Contraseña de Supervisor *</span>
                  </label>
                  <input
                    type="password"
                    value={editOrderSupervisorCode}
                    onChange={(e) => setEditOrderSupervisorCode(e.target.value)}
                    placeholder="Ingresa contraseña de supervisor"
                    autoComplete="off"
                    className="w-full min-h-[42px] px-3 py-2 text-xs font-mono font-bold border border-amber-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500/25 focus:border-amber-600 bg-white"
                    required
                  />
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOrderToEditSeller(null);
                      setEditOrderError('');
                    }}
                    disabled={isSavingOrderEdit}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingOrderEdit}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-md shadow-indigo-600/25 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{isSavingOrderEdit ? 'Guardando...' : 'Autorizar y Guardar'}</span>
                  </button>
                </div>
              </form>
            </div>

          </div>
        </div>
      )}

      {/* MODAL 3: ELIMINACIÓN PROTEGIDA DE ORDEN CON CÓDIGO DE ADMINISTRADOR */}
      {itemToDelete && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="relative w-full max-w-md max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
            
            {/* Modal Header */}
            <div className="shrink-0 bg-gradient-to-r from-rose-950 via-red-950 to-slate-900 p-4 sm:p-5 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-400/30 flex items-center justify-center text-rose-300 shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold tracking-tight text-white truncate">
                    Eliminación Protegida de ORDEN
                  </h3>
                  <p className="text-[11px] text-rose-200/80 truncate">
                    Solo el administrador autorizado puede eliminar esta ORDEN
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className="text-slate-300 hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white/10 cursor-pointer shrink-0"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              <form onSubmit={handleConfirmAdminDelete} className="p-4 sm:p-5 space-y-4">
                
                {/* Resumen de la orden a eliminar */}
                <div className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-xl space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-mono font-black text-rose-950 text-sm">
                      ORDEN Placa: {itemToDelete.placa || 'N/A'}
                    </span>
                    <span className="font-semibold text-rose-700 bg-rose-100/80 px-2 py-0.5 rounded text-[11px]">
                      {itemToDelete.aseguradora}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Asesor: <strong>{itemToDelete.sellerName}</strong> ({itemToDelete.dealerCompany})
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Contiene {(itemToDelete.items && itemToDelete.items.length) || 1} repuesto(s)
                  </p>
                </div>

                {adminCodeError && (
                  <div className="p-3 bg-rose-100 border border-rose-300 rounded-xl text-rose-800 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{adminCodeError}</span>
                  </div>
                )}

                {/* Campo Código de Administrador */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1 flex items-center justify-between">
                    <span>Código de Administrador *</span>
                    <span className="text-[10px] text-slate-400">Clave de seguridad</span>
                  </label>
                  <input
                    type="password"
                    value={adminCodeInput}
                    onChange={(e) => setAdminCodeInput(e.target.value)}
                    placeholder="Ingresa código de administrador"
                    maxLength={10}
                    autoComplete="off"
                    className="w-full min-h-[42px] px-3.5 py-2 text-xs font-mono border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 bg-white"
                    required
                    autoFocus
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Ingresa la contraseña de administrador para autorizar el borrado permanente de esta ORDEN.
                  </p>
                </div>

                {/* Botones */}
                <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setItemToDelete(null)}
                    disabled={isDeleting}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isDeleting}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-md shadow-rose-600/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isDeleting ? 'Verificando...' : 'Autorizar y Eliminar ORDEN'}</span>
                  </button>
                </div>

              </form>
            </div>

          </div>
        </div>
      )}

      {/* MODAL 5: REGISTRAR / EDITAR (ADMIN) ACCIÓN EJECUTADA, NUEVA FECHA Y FOTO CORREO */}
      {accionTarget && (() => {
        const hasExistingReschedule = Boolean(
          accionTarget.isEditMode ||
          accionTarget.item.accionEjecutada ||
          accionTarget.item.nuevaFechaEntrega ||
          accionTarget.item.accionFotoCorreo
        );
        const isOverdueNotManagedSameDay = getDiffDaysFromToday(getEffectiveTargetDate(accionTarget.item)) < 0;
        const requiresAdmin = hasExistingReschedule || isOverdueNotManagedSameDay;
        const modalSemInfo = getItemSemaforo(accionTarget.item);
        const isYellowModal = modalSemInfo.nivel === 'amarillo';

        return (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
            <div className={`relative w-full max-w-lg max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border overflow-hidden flex flex-col ${
              requiresAdmin || isYellowModal ? 'border-amber-200' : 'border-rose-200'
            }`}>
              
              {/* Modal Header (Fijo) */}
              <div className={`shrink-0 p-4 sm:p-5 text-white flex items-center justify-between gap-2 ${
                requiresAdmin
                  ? 'bg-gradient-to-r from-amber-950 via-slate-900 to-indigo-950'
                  : isYellowModal
                    ? 'bg-gradient-to-r from-amber-700 via-amber-800 to-slate-900'
                    : 'bg-gradient-to-r from-rose-950 via-red-900 to-slate-900'
              }`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                    requiresAdmin || isYellowModal
                      ? 'bg-amber-500/25 border-amber-400/40 text-amber-200'
                      : 'bg-rose-500/25 border-rose-400/40 text-rose-200'
                  }`}>
                    {requiresAdmin ? <KeyRound className="w-5 h-5" /> : <ClipboardCheck className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold tracking-tight text-white truncate">
                      {hasExistingReschedule
                        ? 'Reagendar 2da Vez / Editar (Solo Admin)'
                        : isOverdueNotManagedSameDay
                          ? 'Reagendamiento Fuera de Fecha (Solo Admin)'
                          : 'Registrar ACCIÓN EJECUTADA y Nueva Fecha'}
                    </h3>
                    <p className={`text-[11px] truncate ${
                      requiresAdmin || isYellowModal ? 'text-amber-200/95' : 'text-rose-200/90'
                    }`}>
                      {hasExistingReschedule
                        ? 'Se conservará la 1ra fecha reagendada y se registrará la 2da'
                        : isOverdueNotManagedSameDay
                          ? 'Venció sin gestión el mismo día — requiere clave de administrador'
                          : isYellowModal
                            ? 'Ítem en Semáforo Amarillo — los 3 pasos son obligatorios'
                            : 'Ítem en Semáforo Rojo — los 3 pasos son obligatorios'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAccionTarget(null)}
                  className="text-slate-300 hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white/10 cursor-pointer shrink-0"
                  aria-label="Cerrar modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Contenido deslizable */}
              <div className="flex-1 min-h-0 overflow-y-auto">
                {/* Aviso de Regla de Bloqueo / Admin */}
                <div className="bg-amber-50 p-3.5 border-b border-amber-200 flex items-start gap-2.5 text-amber-900 text-xs">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-[11px] text-amber-900 leading-relaxed">
                    {hasExistingReschedule ? (
                      <>
                        <strong>2do Reagendamiento (Solo Admin):</strong> Las órdenes reagendadas requieren <strong>contraseña de administrador</strong>. La <strong>1ra Fecha Reagendada</strong> quedará guardada como histórico y la fecha ingresada aquí se registrará como <strong>2da Fecha Reagendada</strong>.
                      </>
                    ) : isOverdueNotManagedSameDay ? (
                      <>
                        <strong>Gestión fuera de fecha (Solo Admin):</strong> Esta importación venció sin gestionarse el mismo día de su fecha ofrecida. Para registrar el reagendamiento se requiere <strong>contraseña de administrador</strong> además de los 3 pasos obligatorios.
                      </>
                    ) : (
                      <>
                        <strong>3 pasos obligatorios:</strong> Debes ingresar la <strong>ACCIÓN EJECUTADA</strong>, la <strong>NUEVA FECHA DE ENTREGA</strong> y subir la <strong>FOTOGRAFÍA DEL CORREO ENVIADO AL SEGURO</strong>. Una vez guardada, quedará bloqueada como orden reagendada.
                      </>
                    )}
                  </p>
                </div>

                {/* Resumen del Ítem */}
                <div className={`p-3.5 sm:p-4 border-b text-xs space-y-2 ${
                  isYellowModal && !requiresAdmin
                    ? 'bg-amber-50/55 border-amber-200'
                    : 'bg-rose-50/50 border-rose-200'
                }`}>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-mono font-black text-slate-900 bg-white px-2.5 py-0.5 rounded border border-slate-200">
                      ORDEN Placa: {accionTarget.placa}
                    </span>
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg font-black text-[11px] ${
                      isYellowModal
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-rose-600 text-white'
                    }`}>
                      <span className={`w-2 h-2 rounded-full animate-pulse ${
                        isYellowModal ? 'bg-slate-950' : 'bg-white'
                      }`}></span>
                      <span>{accionTarget.semLabel}</span>
                    </span>
                  </div>

                  <div className={`p-2.5 bg-white rounded-xl border space-y-1.5 ${
                    isYellowModal ? 'border-amber-200/90' : 'border-rose-200/80'
                  }`}>
                    <div className="flex items-center justify-between gap-2 text-[10px] uppercase font-bold text-slate-400">
                      <span>Ítem seleccionado:</span>
                      <span className="text-indigo-700 truncate">{accionTarget.aseguradora}</span>
                    </div>
                    <p className="font-mono font-bold text-slate-900 text-xs">
                      Código: {accionTarget.item.codigo}
                    </p>
                    <p className="text-slate-700 text-[11px] leading-relaxed break-words">{accionTarget.item.descripcion}</p>
                    <div className="text-[11px] text-slate-600 pt-1.5 grid grid-cols-2 gap-1.5 border-t border-slate-100">
                      <span>Orig.: <strong className={`font-mono ${isYellowModal ? 'text-amber-800' : 'text-rose-800'}`}>{accionTarget.item.fechaOfrecida}</strong></span>
                      <span>Hoy: <strong className="font-mono text-slate-900">{getTodayEcuador()}</strong></span>
                      {(accionTarget.item.primeraFechaReagendada || accionTarget.item.nuevaFechaEntrega) && (
                        <span>
                          1ra Reag.: <strong className="font-mono text-purple-800">{accionTarget.item.primeraFechaReagendada || accionTarget.item.nuevaFechaEntrega}</strong>
                        </span>
                      )}
                      {accionTarget.item.segundaFechaReagendada && (
                        <span>
                          2da Reag.: <strong className="font-mono text-fuchsia-800">{accionTarget.item.segundaFechaReagendada}</strong>
                        </span>
                      )}
                    </div>
                    {(accionTarget.item.primeraAccionFotoCorreo || accionTarget.item.accionFotoCorreo) && hasExistingReschedule && (
                      <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[10px] font-semibold text-purple-800">
                          Foto del 1er reagendamiento conservada:
                        </span>
                        <button
                          type="button"
                          onClick={() => openPhotoPreview({
                            src: (accionTarget.item.primeraAccionFotoCorreo || accionTarget.item.accionFotoCorreo)!,
                            title: `1er Reagendamiento (${accionTarget.item.primeraFechaReagendada || accionTarget.item.nuevaFechaEntrega}) — ${accionTarget.placa} (${accionTarget.item.codigo})`,
                            subtitle: accionTarget.item.primeraAccionFotoCorreoNombre || accionTarget.item.accionFotoCorreoNombre || 'Correo del 1er reagendamiento'
                          })}
                          className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 border border-purple-200 text-[11px] font-bold text-purple-800 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                          <span>Ver foto 1er reag.</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Formulario */}
                <form onSubmit={handleSaveAccionSubmit} className="p-4 sm:p-5 space-y-4">
                  {accionError && (
                    <div className="p-3 bg-rose-100 border border-rose-300 rounded-xl text-rose-800 text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{accionError}</span>
                    </div>
                  )}

                  {/* Asesor que ejecuta la acción */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">
                      Asesor que registra la acción *
                    </label>
                    <select
                      value={accionAdvisorName}
                      onChange={(e) => setAccionAdvisorName(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 bg-white font-medium"
                      required
                    >
                      {sellers.map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.name} ({s.dealerCompany})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 1. Campo ACCION EJECUTADA (Obligatorio) */}
                  <div>
                    <label className={`block text-xs font-black uppercase tracking-wide mb-1 ${
                      isYellowModal && !requiresAdmin ? 'text-amber-900' : 'text-rose-900'
                    }`}>
                      1. ACCION EJECUTADA *
                    </label>
                    <textarea
                      rows={3}
                      value={accionText}
                      onChange={(e) => setAccionText(e.target.value)}
                      placeholder="Describe exactamente la acción ejecutada para este ítem (ej: Se contactó con bodega/aduana, despacho programado, se informó al taller y aseguradora...)"
                      className={`w-full px-3 py-2.5 text-xs border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 bg-white leading-relaxed ${
                        isYellowModal && !requiresAdmin
                          ? 'focus:ring-amber-500/20 focus:border-amber-500'
                          : 'focus:ring-rose-500/20 focus:border-rose-500'
                      }`}
                      required
                      autoFocus={!requiresAdmin}
                    />
                  </div>

                  {/* 2. Campo NUEVA FECHA DE ENTREGA (Obligatorio) */}
                  <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                    <label className="block text-xs font-black uppercase tracking-wide text-indigo-950">
                      2. NUEVA FECHA DE ENTREGA *
                    </label>
                    <input
                      type="date"
                      value={accionNuevaFecha}
                      min={getTomorrowEcuador()}
                      onChange={(e) => setAccionNuevaFecha(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 text-xs font-mono font-bold border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 bg-white"
                      required
                    />

                    {/* Previsualización del nuevo estado del Semáforo */}
                    {accionNuevaFecha && (() => {
                      const newDiff = getDiffDaysFromToday(accionNuevaFecha);
                      if (newDiff <= 0) {
                        return (
                          <div className="text-[11px] text-rose-700 font-bold flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            <span>Selecciona una fecha posterior a hoy ({getTodayEcuador()}) para reagendar.</span>
                          </div>
                        );
                      }
                      return (
                        <div className="text-[11px] text-purple-900 bg-purple-50 border border-purple-200 px-2.5 py-1.5 rounded-lg font-bold flex items-start gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-purple-600 shrink-0 mt-1"></span>
                          <span>Pasará a Semáforo 🟣 Reagendada ({newDiff} día{newDiff > 1 ? 's' : ''} hasta nueva fecha). No podrá reagendarse de nuevo sin clave de administrador.</span>
                        </div>
                      );
                    })()}
                  </div>

                  {/* 3. Fotografía obligatoria del correo electrónico enviado al seguro */}
                  <div className="p-3.5 bg-indigo-50/60 rounded-xl border border-indigo-200 space-y-2.5">
                    <label className="block text-xs font-black uppercase tracking-wide text-indigo-950 flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>3. FOTOGRAFÍA DEL CORREO ENVIADO AL SEGURO *</span>
                    </label>

                    {accionFotoCorreo ? (
                      <div className="flex items-center gap-3 p-2.5 bg-white rounded-xl border border-indigo-200">
                        <button
                          type="button"
                          onClick={() => openPhotoPreview({
                            src: accionFotoCorreo,
                            title: 'Vista previa de fotografía del correo enviado al seguro',
                            subtitle: accionFotoCorreoNombre || undefined
                          })}
                          className="relative shrink-0 rounded-lg overflow-hidden border border-slate-200 cursor-pointer group"
                          title="Ampliar fotografía"
                        >
                          <img
                            src={accionFotoCorreo}
                            alt="Vista previa correo enviado al seguro"
                            className="w-16 h-16 object-cover"
                          />
                          <span className="absolute inset-0 bg-slate-900/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                            <ZoomIn className="w-4 h-4 text-white" />
                          </span>
                        </button>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <p className="text-xs font-bold text-emerald-800 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Fotografía cargada</span>
                          </p>
                          {accionFotoCorreoNombre && (
                            <p className="text-[11px] text-slate-500 truncate">{accionFotoCorreoNombre}</p>
                          )}
                          <div className="flex items-center gap-3 flex-wrap pt-0.5">
                            <button
                              type="button"
                              onClick={() => openPhotoPreview({
                                src: accionFotoCorreo,
                                title: 'Vista previa de fotografía del correo enviado al seguro',
                                subtitle: accionFotoCorreoNombre || undefined
                              })}
                              className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer underline underline-offset-2"
                            >
                              Ampliar
                            </button>
                            <label className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer underline underline-offset-2">
                              Cambiar foto
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleEmailPhotoChange}
                                className="hidden"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setAccionFotoCorreo('');
                                setAccionFotoCorreoNombre('');
                              }}
                              className="text-[11px] font-bold text-rose-600 hover:text-rose-800 cursor-pointer"
                            >
                              Quitar
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <label className="flex flex-col items-center justify-center gap-1.5 p-4 border-2 border-dashed border-indigo-300 hover:border-indigo-500 rounded-xl bg-white hover:bg-indigo-50/40 transition-colors cursor-pointer text-center">
                        <Camera className="w-6 h-6 text-indigo-600" />
                        <span className="text-xs font-bold text-indigo-900">
                          {isProcessingPhoto ? 'Procesando imagen...' : 'Subir fotografía / captura del correo enviado al seguro'}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Paso obligatorio (PNG, JPG o captura de pantalla)
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleEmailPhotoChange}
                          disabled={isProcessingPhoto}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>

                  {/* 4. Contraseña de Administrador */}
                  {requiresAdmin && (
                    <div className="p-3.5 bg-amber-50/70 rounded-xl border border-amber-200 space-y-1.5">
                      <label className="block text-xs font-black uppercase tracking-wide text-amber-950 flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 text-amber-700" />
                        <span>Contraseña de Administrador *</span>
                      </label>
                      <input
                        type="password"
                        value={accionAdminCode}
                        onChange={(e) => setAccionAdminCode(e.target.value)}
                        placeholder="Ingresa contraseña de administrador"
                        autoComplete="off"
                        className="w-full min-h-[42px] px-3 py-2 text-xs font-mono font-bold border border-amber-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500/25 focus:border-amber-600 bg-white"
                        required
                        autoFocus
                      />
                    </div>
                  )}

                  {/* Botones */}
                  <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setAccionTarget(null)}
                      disabled={isSavingAccion || isProcessingPhoto}
                      className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingAccion || isProcessingPhoto}
                      className={`w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-5 py-2 text-xs font-bold text-white rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        isYellowModal && !requiresAdmin
                          ? 'bg-gradient-to-r from-amber-600 to-indigo-600 hover:from-amber-500 hover:to-indigo-500 shadow-amber-600/25'
                          : 'bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-500 hover:to-indigo-500 shadow-rose-600/25'
                      }`}
                    >
                      {requiresAdmin ? <KeyRound className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      <span>
                        {isSavingAccion
                          ? 'Guardando...'
                          : hasExistingReschedule
                            ? 'Desbloquear y Guardar Cambios'
                            : isOverdueNotManagedSameDay
                              ? 'Autorizar y Guardar Reagendamiento'
                              : 'Guardar Reagendamiento'}
                      </span>
                    </button>
                  </div>
                </form>
              </div>

            </div>
          </div>
        );
      })()}

      {/* MODAL 6: VISOR MÓVIL/ESCRITORIO CON ZOOM PARA FOTOGRAFÍAS DE CORREO */}
      {photoPreview && (() => {
        const zoomLevels = [
          { label: 'Ajustar', imgClass: 'max-w-full max-h-full w-auto h-auto object-contain rounded-lg shadow-lg' },
          { label: '150%', imgClass: 'w-[150%] max-w-none shrink-0 h-auto rounded-lg shadow-lg' },
          { label: '220%', imgClass: 'w-[220%] max-w-none shrink-0 h-auto rounded-lg shadow-lg' },
          { label: '300%', imgClass: 'w-[300%] max-w-none shrink-0 h-auto rounded-lg shadow-lg' },
        ];
        const currentZoom = zoomLevels[photoZoomIndex] || zoomLevels[0];

        return (
          <div
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/90 backdrop-blur-xs"
            onClick={() => setPhotoPreview(null)}
          >
            <div
              className="relative w-full sm:max-w-4xl h-[94dvh] sm:h-auto sm:max-h-[92dvh] bg-slate-900 text-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-700/80 overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Barra superior fija */}
              <div className="shrink-0 bg-slate-900 px-4 py-3 border-b border-slate-800 flex items-start sm:items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm font-bold leading-snug break-words">{photoPreview.title}</p>
                  {photoPreview.subtitle && (
                    <p className="text-[11px] text-slate-300 leading-snug break-words mt-0.5">{photoPreview.subtitle}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPhotoPreview(null)}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="Cerrar visor de fotografía"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Barra de controles de Zoom */}
              <div className="shrink-0 px-3 sm:px-4 py-2 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPhotoZoomIndex((z) => Math.max(0, z - 1))}
                    disabled={photoZoomIndex === 0}
                    className="min-h-[38px] min-w-[38px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                    aria-label="Alejar fotografía"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-xs font-mono font-bold text-cyan-300 min-w-[70px] text-center">
                    {currentZoom.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPhotoZoomIndex((z) => Math.min(zoomLevels.length - 1, z + 1))}
                    disabled={photoZoomIndex === zoomLevels.length - 1}
                    className="min-h-[38px] min-w-[38px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                    aria-label="Acercar fotografía"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  {photoZoomIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => setPhotoZoomIndex(0)}
                      className="min-h-[38px] px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Ajustar</span>
                    </button>
                  )}
                </div>
                <span className="text-[11px] text-slate-400">
                  {photoZoomIndex === 0 ? 'Toca la foto o "+" para acercar' : 'Desliza con el dedo para recorrer'}
                </span>
              </div>

              {/* Lienzo de visualización con scroll fluido */}
              <div
                className={`flex-1 min-h-0 bg-slate-950 overflow-auto p-2 sm:p-4 flex ${
                  photoZoomIndex === 0 ? 'items-center justify-center' : 'items-start justify-start'
                }`}
              >
                {photoLoadError ? (
                  <div className="flex flex-col items-center justify-center gap-2 p-6 text-center text-slate-300">
                    <AlertTriangle className="w-8 h-8 text-amber-400" />
                    <p className="text-xs font-semibold">No se pudo mostrar esta fotografía.</p>
                  </div>
                ) : (
                  <img
                    src={photoPreview.src}
                    alt={photoPreview.title}
                    onClick={() => setPhotoZoomIndex((z) => (z === 0 ? 1 : z >= zoomLevels.length - 1 ? 0 : z + 1))}
                    onError={() => setPhotoLoadError(true)}
                    className={`${currentZoom.imgClass} ${photoZoomIndex >= zoomLevels.length - 1 ? 'cursor-zoom-out' : 'cursor-zoom-in'} select-none`}
                  />
                )}
              </div>
            </div>
          </div>
        );
      })()}

      <BlockedClientAlertModal
        client={pendingBlockedClient}
        operationLabel="registrar una orden de importación"
        onCancel={() => setPendingBlockedClient(null)}
        onAuthorizeAdmin={() => {
          if (pendingBlockedClient) {
            setAuthorizedBlockedClientIds((prev) =>
              prev.includes(pendingBlockedClient.id) ? prev : [...prev, pendingBlockedClient.id]
            );
            setFormClientId(pendingBlockedClient.id);
            setFormError('');
          }
          setPendingBlockedClient(null);
        }}
      />

    </div>
  );
});
