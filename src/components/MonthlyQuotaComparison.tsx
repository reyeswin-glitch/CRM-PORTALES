import React, { useState, useMemo, useEffect } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  LineChart as RechartsLineChart,
  AreaChart as RechartsAreaChart,
  BarChart as RechartsBarChart,
  Line,
  Area,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  Calendar,
  CalendarDays,
  Camera,
  ChevronLeft,
  ChevronRight,
  Filter,
  Layers,
  LineChart as LineChartIcon,
  Minus,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Seller, Client, DailyProductionLog, SellerId, CompanyFilter } from '../types';
import {
  SPANISH_MONTH_NAMES,
  formatDateSpanish,
  formatMonthSpanish,
  getAvailableMonthsList,
  getCurrentMonthString,
  getOffsetMonthString,
  isCurrentMonth,
  shiftDateStr,
} from '../utils/calendar';
import { getEcuadorDateTime } from '../utils/ecuadorTime';

interface MonthlyQuotaComparisonProps {
  sellers: Seller[];
  clients: Client[];
  logs: DailyProductionLog[];
  selectedSellerId?: SellerId | 'all';
  onFilterSeller?: (id: SellerId | 'all') => void;
  selectedCompany?: CompanyFilter;
  selectedMonth?: string;
  selectedDate?: string | null;
  onSelectMonth?: (month: string) => void;
  onOpenLogModal: (sellerId?: string) => void;
  onSelectSeller: (id: SellerId | 'all') => void;
  onOpenAvatarModal?: (sellerId?: SellerId) => void;
}

type ComparisonDimension = 'months' | 'periods' | 'years';
type PeriodPreset = '7d' | 'fortnight' | 'quarter' | 'semester' | 'custom';
type TrendChartType = 'line' | 'area' | 'bar';
type PaceChartMode = 'all' | 'cumulative' | 'flow';

interface ComparisonPoint {
  key: string;
  label: string;
  subLabel: string;
  valueA: number | null;
  valueB: number | null;
  cumA: number | null;
  cumB: number | null;
  targetCum: number;
  targetPoint: number;
  dealsA: number;
  dealsB: number;
  jorge: number;
  juan: number;
  rodolfo: number;
  isMarker?: boolean;
  markerLabel?: string;
}

interface ComparisonSummary {
  labelA: string;
  labelB: string;
  totalA: number;
  totalB: number;
  dealsA: number;
  dealsB: number;
  targetA: number;
  targetB: number;
  paceA: number;
  paceB: number;
  paceUnit: '/día' | '/mes';
  paceElapsedLabel: string;
  requiredPace: number;
  requiredSubtitle: string;
  projectionA: number;
  projectionPct: number;
  projectionLabel: string;
  avgPointA: number;
  peakPoint: { label: string; amount: number };
  markerKey: string | null;
  markerText: string | null;
  xAxisUnit: string;
  points: ComparisonPoint[];
  logsA: DailyProductionLog[];
  logsB: DailyProductionLog[];
}

const SELLER_COLORS: Record<string, string> = {
  jorge: '#3b82f6',
  juan: '#a855f7',
  rodolfo: '#f59e0b',
};

function getSellerCompany(s: Seller): 'Surmotor' | 'Lanzoty' {
  return s.dealerCompany || (s.id === 'rodolfo' ? 'Lanzoty' : 'Surmotor');
}

function isClosedSaleLog(l: DailyProductionLog): boolean {
  return (l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada') && l.amount > 0;
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatMoney(val: number): string {
  return `$${Math.round(val).toLocaleString('es-ES')}`;
}

function formatShortAxis(val: number): string {
  if (val === 0) return '$0';
  if (Math.abs(val) >= 1000) {
    const k = val / 1000;
    return `$${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `$${Math.round(val)}`;
}

function enumerateDays(startDate: string, endDate: string): string[] {
  if (!startDate || !endDate || startDate > endDate) return [];
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return [];
  const cursor = new Date(sy, sm - 1, sd, 12, 0, 0, 0);
  const end = new Date(ey, em - 1, ed, 12, 0, 0, 0);
  const res: string[] = [];
  let guard = 0;
  while (cursor <= end && guard < 400) {
    res.push(`${cursor.getFullYear()}-${pad2(cursor.getMonth() + 1)}-${pad2(cursor.getDate())}`);
    cursor.setDate(cursor.getDate() + 1);
    guard++;
  }
  return res;
}

function enumerateMonths(startDate: string, endDate: string): string[] {
  if (!startDate || !endDate || startDate > endDate) return [];
  const [sy, sm] = startDate.substring(0, 7).split('-').map(Number);
  const [ey, em] = endDate.substring(0, 7).split('-').map(Number);
  if (!sy || !sm || !ey || !em) return [];
  let y = sy;
  let m = sm;
  const res: string[] = [];
  let guard = 0;
  while ((y < ey || (y === ey && m <= em)) && guard < 60) {
    res.push(`${y}-${pad2(m)}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
    guard++;
  }
  return res;
}

function getQuarterRange(year: number, q: 1 | 2 | 3 | 4): { start: string; end: string; label: string } {
  const startMonth = (q - 1) * 3 + 1;
  const endMonth = startMonth + 2;
  const lastDay = getDaysInMonth(year, endMonth);
  return {
    start: `${year}-${pad2(startMonth)}-01`,
    end: `${year}-${pad2(endMonth)}-${pad2(lastDay)}`,
    label: `Q${q} ${year}`,
  };
}

function getSemesterRange(year: number, s: 1 | 2): { start: string; end: string; label: string } {
  const startMonth = s === 1 ? 1 : 7;
  const endMonth = s === 1 ? 6 : 12;
  const lastDay = getDaysInMonth(year, endMonth);
  return {
    start: `${year}-${pad2(startMonth)}-01`,
    end: `${year}-${pad2(endMonth)}-${pad2(lastDay)}`,
    label: `S${s} ${year}`,
  };
}

export const MonthlyQuotaComparison: React.FC<MonthlyQuotaComparisonProps> = ({
  sellers,
  clients,
  logs,
  selectedSellerId = 'all',
  onFilterSeller,
  selectedCompany = 'all',
  selectedMonth = getCurrentMonthString(),
  selectedDate = null,
  onSelectMonth,
  onOpenLogModal,
  onSelectSeller,
  onOpenAvatarModal,
}) => {
  const ecuadorNow = useMemo(() => getEcuadorDateTime(), []);
  const currentMonthStr = useMemo(() => getCurrentMonthString(), []);

  // Anchor month respects toolbar selectedDate or selectedMonth
  const toolbarAnchorMonth = useMemo(() => {
    if (selectedDate && selectedDate.length >= 7) return selectedDate.substring(0, 7);
    if (selectedMonth && selectedMonth !== 'all') return selectedMonth;
    return currentMonthStr;
  }, [selectedDate, selectedMonth, currentMonthStr]);

  const [dimension, setDimension] = useState<ComparisonDimension>('months');
  const [trendChartType, setTrendChartType] = useState<TrendChartType>('line');
  const [trendSeriesView, setTrendSeriesView] = useState<'sellers' | 'ab'>('sellers');
  const [paceChartMode, setPaceChartMode] = useState<PaceChartMode>('all');

  // --- Dimension 1: Months state ---
  const [monthA, setMonthA] = useState<string>(toolbarAnchorMonth);
  const [monthB, setMonthB] = useState<string>(() => getOffsetMonthString(toolbarAnchorMonth, -1));
  const [monthSameDayCutoff, setMonthSameDayCutoff] = useState<boolean>(Boolean(selectedDate));

  useEffect(() => {
    setMonthA(toolbarAnchorMonth);
    setMonthB((prevB) => {
      if (prevB === toolbarAnchorMonth) {
        return getOffsetMonthString(toolbarAnchorMonth, -1);
      }
      return prevB;
    });
  }, [toolbarAnchorMonth]);

  useEffect(() => {
    setMonthSameDayCutoff(Boolean(selectedDate));
  }, [selectedDate]);

  // --- Dimension 2: Periods state ---
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('7d');
  const [quarterA, setQuarterA] = useState<{ year: number; q: 1 | 2 | 3 | 4 }>(() => {
    const [y, m] = toolbarAnchorMonth.split('-').map(Number);
    const q = (Math.floor(((m || ecuadorNow.month) - 1) / 3) + 1) as 1 | 2 | 3 | 4;
    return { year: y || ecuadorNow.year, q };
  });
  const [quarterB, setQuarterB] = useState<{ year: number; q: 1 | 2 | 3 | 4 }>(() => {
    const [y, m] = toolbarAnchorMonth.split('-').map(Number);
    const q = (Math.floor(((m || ecuadorNow.month) - 1) / 3) + 1) as 1 | 2 | 3 | 4;
    return q === 1 ? { year: (y || ecuadorNow.year) - 1, q: 4 } : { year: y || ecuadorNow.year, q: (q - 1) as 1 | 2 | 3 | 4 };
  });
  const [semesterA, setSemesterA] = useState<{ year: number; s: 1 | 2 }>(() => {
    const [y, m] = toolbarAnchorMonth.split('-').map(Number);
    return { year: y || ecuadorNow.year, s: (m || ecuadorNow.month) <= 6 ? 1 : 2 };
  });
  const [semesterB, setSemesterB] = useState<{ year: number; s: 1 | 2 }>(() => {
    const [y, m] = toolbarAnchorMonth.split('-').map(Number);
    const s = (m || ecuadorNow.month) <= 6 ? 1 : 2;
    return s === 1 ? { year: (y || ecuadorNow.year) - 1, s: 2 } : { year: y || ecuadorNow.year, s: 1 };
  });
  const [customStartA, setCustomStartA] = useState<string>(`${toolbarAnchorMonth}-01`);
  const [customEndA, setCustomEndA] = useState<string>(() => {
    const [y, m] = toolbarAnchorMonth.split('-').map(Number);
    return `${toolbarAnchorMonth}-${pad2(getDaysInMonth(y || ecuadorNow.year, m || ecuadorNow.month))}`;
  });
  const [customStartB, setCustomStartB] = useState<string>(`${getOffsetMonthString(toolbarAnchorMonth, -1)}-01`);
  const [customEndB, setCustomEndB] = useState<string>(() => {
    const prev = getOffsetMonthString(toolbarAnchorMonth, -1);
    const [y, m] = prev.split('-').map(Number);
    return `${prev}-${pad2(getDaysInMonth(y || ecuadorNow.year, m || ecuadorNow.month))}`;
  });

  // --- Dimension 3: Years state ---
  const anchorYear = useMemo(() => {
    const parsed = parseInt(toolbarAnchorMonth.split('-')[0], 10);
    return Number.isNaN(parsed) ? ecuadorNow.year : parsed;
  }, [toolbarAnchorMonth, ecuadorNow.year]);

  const [yearA, setYearA] = useState<number>(anchorYear);
  const [yearB, setYearB] = useState<number>(anchorYear - 1);
  const [yearYtdCutoff, setYearYtdCutoff] = useState<boolean>(Boolean(selectedDate));

  useEffect(() => {
    setYearA(anchorYear);
    setYearB((prevB) => (prevB === anchorYear ? anchorYear - 1 : prevB));
  }, [anchorYear]);

  useEffect(() => {
    setYearYtdCutoff(Boolean(selectedDate));
  }, [selectedDate]);

  // --- Available months & years discovered from historical logs (read-only) ---
  const availableMonths = useMemo(() => {
    const list = getAvailableMonthsList(logs, currentMonthStr);
    const set = new Set<string>(list);
    for (let i = 0; i < 12; i++) {
      set.add(getOffsetMonthString(currentMonthStr, -i));
    }
    if (monthA) set.add(monthA);
    if (monthB) set.add(monthB);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [logs, currentMonthStr, monthA, monthB]);

  const availableYears = useMemo(() => {
    const set = new Set<number>([ecuadorNow.year, ecuadorNow.year - 1, anchorYear, anchorYear - 1]);
    logs.forEach((l) => {
      if (l.date && l.date.length >= 4) {
        const y = parseInt(l.date.substring(0, 4), 10);
        if (!Number.isNaN(y) && y > 2000) set.add(y);
      }
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [logs, ecuadorNow.year, anchorYear]);

  // --- Toolbar Company + Seller Filtering ---
  const companySellers = useMemo(() => {
    return sellers.filter((s) => {
      if (!selectedCompany || selectedCompany === 'all') return true;
      return getSellerCompany(s) === selectedCompany;
    });
  }, [sellers, selectedCompany]);

  const activeSellers = useMemo(() => {
    if (selectedSellerId && selectedSellerId !== 'all') {
      const matched = companySellers.filter((s) => s.id === selectedSellerId);
      if (matched.length > 0) return matched;
    }
    return companySellers;
  }, [companySellers, selectedSellerId]);

  const effectiveSellerId: SellerId | 'all' = useMemo(() => {
    if (selectedSellerId && selectedSellerId !== 'all' && companySellers.some((s) => s.id === selectedSellerId)) {
      return selectedSellerId;
    }
    return 'all';
  }, [selectedSellerId, companySellers]);

  const activeSellerIds = useMemo(() => new Set(activeSellers.map((s) => s.id)), [activeSellers]);

  const monthlyTeamTarget = useMemo(() => {
    return activeSellers.reduce((sum, s) => sum + s.monthlyTarget, 0);
  }, [activeSellers]);

  // Pre-filtered closed sale logs honoring toolbar Company & Seller
  const scopedSaleLogs = useMemo(() => {
    return logs.filter((l) => isClosedSaleLog(l) && activeSellerIds.has(l.sellerId));
  }, [logs, activeSellerIds]);

  // Selected exact day stats (when toolbar selectedDate is active)
  const selectedDayExactStats = useMemo(() => {
    if (!selectedDate) return null;
    const dayLogs = scopedSaleLogs.filter((l) => l.date === selectedDate);
    return {
      total: dayLogs.reduce((s, l) => s + l.amount, 0),
      deals: dayLogs.length,
    };
  }, [scopedSaleLogs, selectedDate]);

  // ============================================================================
  // MULTI-PERIOD COMPARISON ENGINE (Read-Only Aggregation Over Historical Logs)
  // ============================================================================
  const comparison: ComparisonSummary = useMemo(() => {
    // 1. COMPARE MONTHS
    if (dimension === 'months') {
      const [yA, mA] = monthA.split('-').map(Number);
      const [yB, mB] = monthB.split('-').map(Number);
      const daysA = getDaysInMonth(yA || ecuadorNow.year, mA || ecuadorNow.month);
      const daysB = getDaysInMonth(yB || ecuadorNow.year, mB || ecuadorNow.month);
      const maxDays = Math.max(daysA, daysB);

      const isACurrent = isCurrentMonth(monthA);
      const selectedDayInA = selectedDate && selectedDate.startsWith(monthA) ? parseInt(selectedDate.split('-')[2], 10) : null;
      const elapsedDayA = selectedDayInA
        ? Math.min(selectedDayInA, daysA)
        : isACurrent
          ? Math.min(ecuadorNow.day, daysA)
          : daysA;

      // Effective comparison cutoff
      const cutoffDay = monthSameDayCutoff ? elapsedDayA : daysB;
      const limitDayA = selectedDate && selectedDate.startsWith(monthA)
        ? elapsedDayA
        : isACurrent
          ? elapsedDayA
          : daysA;

      const rawLogsA = scopedSaleLogs.filter((l) => {
        if (!l.date || !l.date.startsWith(monthA)) return false;
        const d = parseInt(l.date.split('-')[2], 10);
        if (selectedDayInA && monthSameDayCutoff) return d <= selectedDayInA;
        if (isACurrent) return d <= elapsedDayA;
        return true;
      });

      const rawLogsB = scopedSaleLogs.filter((l) => {
        if (!l.date || !l.date.startsWith(monthB)) return false;
        const d = parseInt(l.date.split('-')[2], 10);
        return d <= cutoffDay;
      });

      const mapA = new Map<number, DailyProductionLog[]>();
      const mapB = new Map<number, DailyProductionLog[]>();
      rawLogsA.forEach((l) => {
        const d = parseInt(l.date.split('-')[2], 10);
        const list = mapA.get(d) || [];
        list.push(l);
        mapA.set(d, list);
      });
      rawLogsB.forEach((l) => {
        const d = parseInt(l.date.split('-')[2], 10);
        const list = mapB.get(d) || [];
        list.push(l);
        mapB.set(d, list);
      });

      let cumA = 0;
      let cumB = 0;
      let maxVal = 0;
      let peakLabel = `Día 1`;

      const points: ComparisonPoint[] = [];
      for (let d = 1; d <= maxDays; d++) {
        const inAWindow = d <= limitDayA;
        const inBWindow = d <= Math.min(daysB, cutoffDay);

        const dayLogsA = inAWindow ? mapA.get(d) || [] : [];
        const dayLogsB = inBWindow ? mapB.get(d) || [] : [];

        const valA = inAWindow ? dayLogsA.reduce((s, l) => s + l.amount, 0) : null;
        const valB = inBWindow ? dayLogsB.reduce((s, l) => s + l.amount, 0) : null;

        if (valA !== null) {
          cumA += valA;
          if (valA > maxVal) {
            maxVal = valA;
            peakLabel = `D${d}`;
          }
        }
        if (valB !== null) {
          cumB += valB;
        }

        const jorge = dayLogsA.filter((l) => l.sellerId === 'jorge').reduce((s, l) => s + l.amount, 0);
        const juan = dayLogsA.filter((l) => l.sellerId === 'juan').reduce((s, l) => s + l.amount, 0);
        const rodolfo = dayLogsA.filter((l) => l.sellerId === 'rodolfo').reduce((s, l) => s + l.amount, 0);

        const isMarker = (isACurrent || Boolean(selectedDayInA)) && d === limitDayA;

        points.push({
          key: `D${d}`,
          label: `D${d}`,
          subLabel: `${formatMonthSpanish(monthA)} · Día ${d}`,
          valueA: valA,
          valueB: valB,
          cumA: inAWindow ? cumA : null,
          cumB: inBWindow ? cumB : null,
          targetCum: Math.round((Math.min(d, daysA) / daysA) * monthlyTeamTarget),
          targetPoint: Math.round(monthlyTeamTarget / daysA),
          dealsA: dayLogsA.length,
          dealsB: dayLogsB.length,
          jorge,
          juan,
          rodolfo,
          isMarker,
          markerLabel: selectedDayInA ? `Día ${d}` : `Hoy (D${d})`,
        });
      }

      const totalA = cumA;
      const totalB = cumB;
      const paceA = limitDayA > 0 ? Math.round(totalA / limitDayA) : 0;
      const effectiveDaysB = Math.max(1, Math.min(daysB, cutoffDay));
      const paceB = Math.round(totalB / effectiveDaysB);
      const remainingDaysA = Math.max(1, daysA - limitDayA);
      const remainingQuotaA = Math.max(0, monthlyTeamTarget - totalA);
      const requiredPace = isACurrent && !selectedDayInA ? Math.round(remainingQuotaA / remainingDaysA) : 0;
      const projectionA = isACurrent ? Math.round(paceA * daysA) : totalA;
      const projectionPct = monthlyTeamTarget > 0 ? Math.round((projectionA / monthlyTeamTarget) * 100) : 0;

      return {
        labelA: formatMonthSpanish(monthA),
        labelB: monthSameDayCutoff && (isACurrent || Boolean(selectedDayInA))
          ? `${formatMonthSpanish(monthB)} (al D${cutoffDay})`
          : formatMonthSpanish(monthB),
        totalA,
        totalB,
        dealsA: rawLogsA.length,
        dealsB: rawLogsB.length,
        targetA: monthlyTeamTarget,
        targetB: monthlyTeamTarget,
        paceA,
        paceB,
        paceUnit: '/día',
        paceElapsedLabel: `Día ${limitDayA} de ${daysA}`,
        requiredPace,
        requiredSubtitle: isACurrent
          ? `Para 100% (${remainingDaysA} d. rest.)`
          : `Mes cerrado (${rawLogsA.length} ops)`,
        projectionA,
        projectionPct,
        projectionLabel: isACurrent ? 'Proyección Cierre' : 'Cumplimiento Final',
        avgPointA: paceA,
        peakPoint: { label: peakLabel, amount: maxVal },
        markerKey: (isACurrent || Boolean(selectedDayInA)) ? `D${limitDayA}` : null,
        markerText: selectedDayInA ? `Día ${limitDayA}` : isACurrent ? `Hoy (D${limitDayA})` : null,
        xAxisUnit: 'Día',
        points,
        logsA: rawLogsA,
        logsB: rawLogsB,
      };
    }

    // 2. COMPARE PERIODS
    if (dimension === 'periods') {
      let startA = '';
      let endA = '';
      let startB = '';
      let endB = '';
      let labelA = '';
      let labelB = '';
      let granularity: 'day' | 'month' = 'day';

      if (periodPreset === '7d') {
        const anchorEnd = selectedDate
          ? selectedDate
          : isCurrentMonth(toolbarAnchorMonth)
            ? ecuadorNow.dateStr
            : `${toolbarAnchorMonth}-${pad2(getDaysInMonth(Number(toolbarAnchorMonth.split('-')[0]), Number(toolbarAnchorMonth.split('-')[1])))}`;
        endA = anchorEnd;
        startA = shiftDateStr(anchorEnd, -6);
        endB = shiftDateStr(startA, -1);
        startB = shiftDateStr(endB, -6);
        labelA = `Últimos 7 días (${startA.slice(5)} → ${endA.slice(5)})`;
        labelB = `7 días previos (${startB.slice(5)} → ${endB.slice(5)})`;
        granularity = 'day';
      } else if (periodPreset === 'fortnight') {
        const [y, m] = toolbarAnchorMonth.split('-').map(Number);
        const days = getDaysInMonth(y || ecuadorNow.year, m || ecuadorNow.month);
        startA = `${toolbarAnchorMonth}-16`;
        endA = `${toolbarAnchorMonth}-${pad2(days)}`;
        startB = `${toolbarAnchorMonth}-01`;
        endB = `${toolbarAnchorMonth}-15`;
        labelA = `2da Quincena (${SPANISH_MONTH_NAMES[(m || 1) - 1]} 16–${days})`;
        labelB = `1ra Quincena (${SPANISH_MONTH_NAMES[(m || 1) - 1]} 01–15)`;
        granularity = 'day';
      } else if (periodPreset === 'quarter') {
        const rA = getQuarterRange(quarterA.year, quarterA.q);
        const rB = getQuarterRange(quarterB.year, quarterB.q);
        startA = rA.start;
        endA = rA.end;
        startB = rB.start;
        endB = rB.end;
        labelA = rA.label;
        labelB = rB.label;
        granularity = 'month';
      } else if (periodPreset === 'semester') {
        const rA = getSemesterRange(semesterA.year, semesterA.s);
        const rB = getSemesterRange(semesterB.year, semesterB.s);
        startA = rA.start;
        endA = rA.end;
        startB = rB.start;
        endB = rB.end;
        labelA = rA.label;
        labelB = rB.label;
        granularity = 'month';
      } else {
        startA = customStartA;
        endA = customEndA >= customStartA ? customEndA : customStartA;
        startB = customStartB;
        endB = customEndB >= customStartB ? customEndB : customStartB;
        labelA = `${startA} → ${endA}`;
        labelB = `${startB} → ${endB}`;
        const daysSpan = Math.max(enumerateDays(startA, endA).length, enumerateDays(startB, endB).length);
        granularity = daysSpan > 45 ? 'month' : 'day';
      }

      const rawLogsA = scopedSaleLogs.filter((l) => l.date >= startA && l.date <= endA);
      const rawLogsB = scopedSaleLogs.filter((l) => l.date >= startB && l.date <= endB);

      const daysSpanA = Math.max(1, enumerateDays(startA, endA).length);
      const daysSpanB = Math.max(1, enumerateDays(startB, endB).length);

      const points: ComparisonPoint[] = [];
      let cumA = 0;
      let cumB = 0;
      let maxVal = 0;
      let peakLabel = '-';
      let markerKey: string | null = null;
      let markerText: string | null = null;

      if (granularity === 'day') {
        const listA = enumerateDays(startA, endA);
        const listB = enumerateDays(startB, endB);
        const count = Math.max(listA.length, listB.length, 1);
        const targetA = Math.round((daysSpanA / 30) * monthlyTeamTarget);

        for (let i = 0; i < count; i++) {
          const dA = listA[i];
          const dB = listB[i];
          const logsDayA = dA ? rawLogsA.filter((l) => l.date === dA) : [];
          const logsDayB = dB ? rawLogsB.filter((l) => l.date === dB) : [];

          const vA = dA ? logsDayA.reduce((s, l) => s + l.amount, 0) : null;
          const vB = dB ? logsDayB.reduce((s, l) => s + l.amount, 0) : null;

          if (vA !== null) {
            cumA += vA;
            if (vA > maxVal) {
              maxVal = vA;
              peakLabel = dA ? dA.slice(5) : `P${i + 1}`;
            }
          }
          if (vB !== null) cumB += vB;

          const key = `P${i + 1}`;
          const isMarker = Boolean(selectedDate && dA === selectedDate);
          if (isMarker) {
            markerKey = key;
            markerText = `Día ${dA?.slice(8)}`;
          }

          points.push({
            key,
            label: dA ? dA.slice(5) : `Día ${i + 1}`,
            subLabel: `${dA || '—'} vs ${dB || '—'}`,
            valueA: vA,
            valueB: vB,
            cumA: dA ? cumA : null,
            cumB: dB ? cumB : null,
            targetCum: Math.round(((i + 1) / count) * targetA),
            targetPoint: Math.round(targetA / count),
            dealsA: logsDayA.length,
            dealsB: logsDayB.length,
            jorge: logsDayA.filter((l) => l.sellerId === 'jorge').reduce((s, l) => s + l.amount, 0),
            juan: logsDayA.filter((l) => l.sellerId === 'juan').reduce((s, l) => s + l.amount, 0),
            rodolfo: logsDayA.filter((l) => l.sellerId === 'rodolfo').reduce((s, l) => s + l.amount, 0),
            isMarker,
          });
        }

        const totalA = cumA;
        const totalB = cumB;
        const paceA = Math.round(totalA / daysSpanA);
        const paceB = Math.round(totalB / daysSpanB);

        return {
          labelA,
          labelB,
          totalA,
          totalB,
          dealsA: rawLogsA.length,
          dealsB: rawLogsB.length,
          targetA,
          targetB: Math.round((daysSpanB / 30) * monthlyTeamTarget),
          paceA,
          paceB,
          paceUnit: '/día',
          paceElapsedLabel: `${daysSpanA} días vs ${daysSpanB} días`,
          requiredPace: targetA > totalA ? Math.round((targetA - totalA) / daysSpanA) : 0,
          requiredSubtitle: `Meta prop. (${daysSpanA} d.)`,
          projectionA: totalA,
          projectionPct: targetA > 0 ? Math.round((totalA / targetA) * 100) : 0,
          projectionLabel: 'Cumplimiento Meta Prop.',
          avgPointA: paceA,
          peakPoint: { label: peakLabel, amount: maxVal },
          markerKey,
          markerText,
          xAxisUnit: 'Día',
          points,
          logsA: rawLogsA,
          logsB: rawLogsB,
        };
      } else {
        const monthsA = enumerateMonths(startA, endA);
        const monthsB = enumerateMonths(startB, endB);
        const count = Math.max(monthsA.length, monthsB.length, 1);
        const targetA = monthsA.length * monthlyTeamTarget;

        for (let i = 0; i < count; i++) {
          const mA = monthsA[i];
          const mB = monthsB[i];
          const logsMA = mA ? rawLogsA.filter((l) => l.date.startsWith(mA)) : [];
          const logsMB = mB ? rawLogsB.filter((l) => l.date.startsWith(mB)) : [];

          const vA = mA ? logsMA.reduce((s, l) => s + l.amount, 0) : null;
          const vB = mB ? logsMB.reduce((s, l) => s + l.amount, 0) : null;

          if (vA !== null) {
            cumA += vA;
            if (vA > maxVal) {
              maxVal = vA;
              const mNum = mA ? parseInt(mA.split('-')[1], 10) : i + 1;
              peakLabel = `${SPANISH_MONTH_NAMES[mNum - 1]?.slice(0, 3) || mA}`;
            }
          }
          if (vB !== null) cumB += vB;

          const mNumA = mA ? parseInt(mA.split('-')[1], 10) : null;
          const mNumB = mB ? parseInt(mB.split('-')[1], 10) : null;
          const shortA = mNumA ? SPANISH_MONTH_NAMES[mNumA - 1].slice(0, 3) : `M${i + 1}`;
          const shortB = mNumB ? SPANISH_MONTH_NAMES[mNumB - 1].slice(0, 3) : `M${i + 1}`;

          const key = `M${i + 1}`;
          const isMarker = Boolean(
            (selectedDate && mA && selectedDate.startsWith(mA)) ||
            (!selectedDate && mA && mA === toolbarAnchorMonth)
          );
          if (isMarker) {
            markerKey = key;
            markerText = shortA;
          }

          points.push({
            key,
            label: mA && mB && shortA !== shortB ? `${shortA} vs ${shortB}` : shortA,
            subLabel: `${mA ? formatMonthSpanish(mA) : '—'} vs ${mB ? formatMonthSpanish(mB) : '—'}`,
            valueA: vA,
            valueB: vB,
            cumA: mA ? cumA : null,
            cumB: mB ? cumB : null,
            targetCum: Math.round(((i + 1) / count) * targetA),
            targetPoint: monthlyTeamTarget,
            dealsA: logsMA.length,
            dealsB: logsMB.length,
            jorge: logsMA.filter((l) => l.sellerId === 'jorge').reduce((s, l) => s + l.amount, 0),
            juan: logsMA.filter((l) => l.sellerId === 'juan').reduce((s, l) => s + l.amount, 0),
            rodolfo: logsMA.filter((l) => l.sellerId === 'rodolfo').reduce((s, l) => s + l.amount, 0),
            isMarker,
          });
        }

        const totalA = cumA;
        const totalB = cumB;
        const paceA = Math.round(totalA / Math.max(1, monthsA.length));
        const paceB = Math.round(totalB / Math.max(1, monthsB.length));

        return {
          labelA,
          labelB,
          totalA,
          totalB,
          dealsA: rawLogsA.length,
          dealsB: rawLogsB.length,
          targetA,
          targetB: monthsB.length * monthlyTeamTarget,
          paceA,
          paceB,
          paceUnit: '/mes',
          paceElapsedLabel: `${monthsA.length} meses vs ${monthsB.length} meses`,
          requiredPace: targetA > totalA ? Math.round((targetA - totalA) / Math.max(1, monthsA.length)) : 0,
          requiredSubtitle: `Meta del período (${monthsA.length}m)`,
          projectionA: totalA,
          projectionPct: targetA > 0 ? Math.round((totalA / targetA) * 100) : 0,
          projectionLabel: 'Cumplimiento Meta Período',
          avgPointA: paceA,
          peakPoint: { label: peakLabel, amount: maxVal },
          markerKey,
          markerText,
          xAxisUnit: 'Mes',
          points,
          logsA: rawLogsA,
          logsB: rawLogsB,
        };
      }
    }

    // 3. COMPARE YEARS
    const yAStr = String(yearA);
    const yBStr = String(yearB);
    const ytdMonth = selectedDate
      ? parseInt(selectedDate.split('-')[1], 10)
      : yearA === ecuadorNow.year
        ? ecuadorNow.month
        : 12;
    const ytdDay = selectedDate
      ? parseInt(selectedDate.split('-')[2], 10)
      : yearA === ecuadorNow.year
        ? ecuadorNow.day
        : 31;

    const cutoffMMDD = `${pad2(ytdMonth)}-${pad2(ytdDay)}`;

    const rawLogsA = scopedSaleLogs.filter((l) => {
      if (!l.date || !l.date.startsWith(`${yAStr}-`)) return false;
      if (yearYtdCutoff && l.date.slice(5) > cutoffMMDD) return false;
      return true;
    });

    const rawLogsB = scopedSaleLogs.filter((l) => {
      if (!l.date || !l.date.startsWith(`${yBStr}-`)) return false;
      if (yearYtdCutoff && l.date.slice(5) > cutoffMMDD) return false;
      return true;
    });

    const limitMonthA = yearYtdCutoff
      ? ytdMonth
      : yearA === ecuadorNow.year
        ? ecuadorNow.month
        : 12;
    const limitMonthB = yearYtdCutoff
      ? ytdMonth
      : yearB === ecuadorNow.year
        ? ecuadorNow.month
        : 12;

    let cumA = 0;
    let cumB = 0;
    let maxVal = 0;
    let peakLabel = 'Ene';
    const anchorMonthNum = parseInt(toolbarAnchorMonth.split('-')[1], 10) || ecuadorNow.month;

    const points: ComparisonPoint[] = [];
    for (let m = 1; m <= 12; m++) {
      const mm = pad2(m);
      const monthName = SPANISH_MONTH_NAMES[m - 1];
      const shortName = monthName.slice(0, 3);
      const inA = m <= limitMonthA;
      const inB = m <= limitMonthB;

      const logsMA = inA ? rawLogsA.filter((l) => l.date.startsWith(`${yAStr}-${mm}`)) : [];
      const logsMB = inB ? rawLogsB.filter((l) => l.date.startsWith(`${yBStr}-${mm}`)) : [];

      const valA = inA ? logsMA.reduce((s, l) => s + l.amount, 0) : null;
      const valB = inB ? logsMB.reduce((s, l) => s + l.amount, 0) : null;

      if (valA !== null) {
        cumA += valA;
        if (valA > maxVal) {
          maxVal = valA;
          peakLabel = shortName;
        }
      }
      if (valB !== null) cumB += valB;

      points.push({
        key: shortName,
        label: shortName,
        subLabel: `${monthName} (${yAStr} vs ${yBStr})`,
        valueA: valA,
        valueB: valB,
        cumA: inA ? cumA : null,
        cumB: inB ? cumB : null,
        targetCum: m * monthlyTeamTarget,
        targetPoint: monthlyTeamTarget,
        dealsA: logsMA.length,
        dealsB: logsMB.length,
        jorge: logsMA.filter((l) => l.sellerId === 'jorge').reduce((s, l) => s + l.amount, 0),
        juan: logsMA.filter((l) => l.sellerId === 'juan').reduce((s, l) => s + l.amount, 0),
        rodolfo: logsMA.filter((l) => l.sellerId === 'rodolfo').reduce((s, l) => s + l.amount, 0),
        isMarker: m === anchorMonthNum,
        markerLabel: monthName.slice(0, 3),
      });
    }

    const totalA = cumA;
    const totalB = cumB;
    const activeMonthsA = Math.max(1, limitMonthA);
    const activeMonthsB = Math.max(1, limitMonthB);
    const paceA = Math.round(totalA / activeMonthsA);
    const paceB = Math.round(totalB / activeMonthsB);
    const annualTarget = monthlyTeamTarget * 12;
    const remainingMonths = Math.max(1, 12 - limitMonthA);
    const requiredPace = yearA === ecuadorNow.year && limitMonthA < 12 && !yearYtdCutoff
      ? Math.round(Math.max(0, annualTarget - totalA) / remainingMonths)
      : 0;
    const projectionA = yearA === ecuadorNow.year && !yearYtdCutoff ? Math.round(paceA * 12) : totalA;
    const targetForCompare = yearYtdCutoff ? monthlyTeamTarget * activeMonthsA : annualTarget;
    const projectionPct = targetForCompare > 0 ? Math.round((projectionA / targetForCompare) * 100) : 0;

    return {
      labelA: yearYtdCutoff ? `${yearA} (YTD al ${cutoffMMDD})` : `Año ${yearA}`,
      labelB: yearYtdCutoff ? `${yearB} (YTD al ${cutoffMMDD})` : `Año ${yearB}`,
      totalA,
      totalB,
      dealsA: rawLogsA.length,
      dealsB: rawLogsB.length,
      targetA: targetForCompare,
      targetB: targetForCompare,
      paceA,
      paceB,
      paceUnit: '/mes',
      paceElapsedLabel: `${activeMonthsA} de 12 meses`,
      requiredPace,
      requiredSubtitle: yearA === ecuadorNow.year && !yearYtdCutoff
        ? `Para meta anual (${12 - limitMonthA} m. rest.)`
        : `Meta ${yearYtdCutoff ? 'acumulada YTD' : 'anual 12m'}`,
      projectionA,
      projectionPct,
      projectionLabel: yearA === ecuadorNow.year && !yearYtdCutoff ? 'Proyección Anual' : 'Cumplimiento Anual',
      avgPointA: paceA,
      peakPoint: { label: peakLabel, amount: maxVal },
      markerKey: SPANISH_MONTH_NAMES[anchorMonthNum - 1]?.slice(0, 3) || null,
      markerText: `${SPANISH_MONTH_NAMES[anchorMonthNum - 1]?.slice(0, 3)}`,
      xAxisUnit: 'Mes',
      points,
      logsA: rawLogsA,
      logsB: rawLogsB,
    };
  }, [
    dimension,
    monthA,
    monthB,
    monthSameDayCutoff,
    periodPreset,
    quarterA,
    quarterB,
    semesterA,
    semesterB,
    customStartA,
    customEndA,
    customStartB,
    customEndB,
    yearA,
    yearB,
    yearYtdCutoff,
    toolbarAnchorMonth,
    selectedDate,
    scopedSaleLogs,
    monthlyTeamTarget,
    ecuadorNow,
  ]);

  // Delta metrics between Periodo A and Periodo B
  const deltaDiff = comparison.totalA - comparison.totalB;
  const deltaPct = comparison.totalB > 0
    ? ((deltaDiff / comparison.totalB) * 100)
    : comparison.totalA > 0
      ? 100
      : 0;
  const isDeltaPositive = deltaDiff >= 0;
  const completionPctA = comparison.targetA > 0 ? Math.round((comparison.totalA / comparison.targetA) * 100) : 0;

  // --- Numerical Table 1: Breakdown by Seller (Periodo A vs Periodo B + Pipeline + Gap) ---
  const isAnchorCurrentMonth = !selectedDate && isCurrentMonth(toolbarAnchorMonth);
  const sellerComparisonRows = useMemo(() => {
    const monthsMultiplier = dimension === 'years'
      ? Math.max(1, Math.round(comparison.targetA / Math.max(1, monthlyTeamTarget)))
      : dimension === 'periods'
        ? comparison.targetA / Math.max(1, monthlyTeamTarget)
        : 1;

    return activeSellers.map((seller) => {
      const sLogsA = comparison.logsA.filter((l) => l.sellerId === seller.id);
      const sLogsB = comparison.logsB.filter((l) => l.sellerId === seller.id);

      const salesA = sLogsA.reduce((s, l) => s + l.amount, 0);
      const salesB = sLogsB.reduce((s, l) => s + l.amount, 0);
      const diff = salesA - salesB;
      const pctChange = salesB > 0 ? (diff / salesB) * 100 : salesA > 0 ? 100 : 0;
      const ticketA = sLogsA.length > 0 ? Math.round(salesA / sLogsA.length) : 0;

      const targetScaled = Math.round(seller.monthlyTarget * monthsMultiplier);
      const pctTarget = targetScaled > 0 ? Number(((salesA / targetScaled) * 100).toFixed(1)) : 0;

      // Active pipeline (only relevant in current active month)
      const sellerClients = clients.filter((c) => c.assignedSellerId === seller.id);
      const pipelineClients = isAnchorCurrentMonth
        ? sellerClients.filter((c) => c.stage === 'propuesta' || c.stage === 'negociacion')
        : [];
      const pipelineWeighted = isAnchorCurrentMonth
        ? Math.round(pipelineClients.reduce((s, c) => s + (c.estimatedValue || 0) * ((c.probability || 50) / 100), 0))
        : 0;
      const pctPipeline = targetScaled > 0 ? Number(((pipelineWeighted / targetScaled) * 100).toFixed(1)) : 0;
      const gap = Math.max(0, seller.monthlyTarget - salesA);

      return {
        seller,
        company: getSellerCompany(seller),
        salesA,
        dealsA: sLogsA.length,
        ticketA,
        salesB,
        dealsB: sLogsB.length,
        diff,
        pctChange,
        targetScaled,
        pctTarget,
        pipelineWeighted,
        pctPipeline,
        gap,
      };
    });
  }, [activeSellers, comparison.logsA, comparison.logsB, comparison.targetA, monthlyTeamTarget, dimension, clients, isAnchorCurrentMonth]);

  // --- Numerical Table 2: Annual 12-Month Matrix (shown in Months & Years dimensions) ---
  const annualMatrixRows = useMemo(() => {
    const baseYear = dimension === 'years' ? yearA : parseInt(monthA.split('-')[0], 10) || ecuadorNow.year;
    const compareYear = dimension === 'years' ? yearB : baseYear - 1;
    let prevMonthSales: number | null = null;

    return SPANISH_MONTH_NAMES.map((name, idx) => {
      const mm = pad2(idx + 1);
      const keyA = `${baseYear}-${mm}`;
      const keyB = `${compareYear}-${mm}`;
      const logsM_A = scopedSaleLogs.filter((l) => l.date.startsWith(keyA));
      const logsM_B = scopedSaleLogs.filter((l) => l.date.startsWith(keyB));
      const salesA = logsM_A.reduce((s, l) => s + l.amount, 0);
      const salesB = logsM_B.reduce((s, l) => s + l.amount, 0);
      const diffYoY = salesA - salesB;
      const pctYoY = salesB > 0 ? (diffYoY / salesB) * 100 : salesA > 0 ? 100 : 0;
      const pctMeta = monthlyTeamTarget > 0 ? (salesA / monthlyTeamTarget) * 100 : 0;
      const momPct = prevMonthSales !== null && prevMonthSales > 0
        ? ((salesA - prevMonthSales) / prevMonthSales) * 100
        : null;
      prevMonthSales = salesA;

      return {
        monthKeyA: keyA,
        monthKeyB: keyB,
        name,
        shortName: name.slice(0, 3),
        salesA,
        dealsA: logsM_A.length,
        salesB,
        dealsB: logsM_B.length,
        diffYoY,
        pctYoY,
        pctMeta,
        momPct,
        isSelectedA: dimension === 'months' && keyA === monthA,
        isSelectedB: dimension === 'months' && keyA === monthB,
      };
    });
  }, [dimension, yearA, yearB, monthA, monthB, scopedSaleLogs, monthlyTeamTarget, ecuadorNow.year]);

  // Max domain helpers for Recharts
  const maxCumulativeDomain = useMemo(() => {
    const maxCumA = Math.max(0, ...comparison.points.map((p) => p.cumA || 0));
    const maxCumB = Math.max(0, ...comparison.points.map((p) => p.cumB || 0));
    return Math.max(comparison.targetA * 1.1, maxCumA * 1.15, maxCumB * 1.15, 5000);
  }, [comparison]);

  const maxFlowDomain = useMemo(() => {
    const maxV = Math.max(
      0,
      ...comparison.points.map((p) => Math.max(p.valueA || 0, p.valueB || 0))
    );
    return Math.max(maxV * 1.2, 2500);
  }, [comparison]);

  // --- Rich Custom Tooltips ---
  const PaceTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null;
    const pt = payload[0].payload as ComparisonPoint;
    const gapVsB = pt.cumA !== null && pt.cumB !== null ? pt.cumA - pt.cumB : null;

    return (
      <div className="bg-slate-900 text-white p-3.5 rounded-xl shadow-2xl border border-slate-700 text-xs min-w-[230px] z-50">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800 mb-2">
          <span className="font-bold text-slate-100">{pt.subLabel}</span>
          {pt.isMarker && (
            <span className="bg-amber-400 text-slate-950 text-[10px] font-extrabold px-1.5 py-0.5 rounded uppercase">
              {pt.markerLabel || 'Corte'}
            </span>
          )}
        </div>
        <div className="space-y-1.5 font-mono">
          <div className="flex items-center justify-between text-emerald-400 font-bold">
            <span className="font-sans font-medium text-slate-300">Acumulado A:</span>
            <span className="tabular-nums">{pt.cumA !== null ? formatMoney(pt.cumA) : '---'}</span>
          </div>
          <div className="flex items-center justify-between text-cyan-300">
            <span className="font-sans font-medium text-slate-300">Acumulado B:</span>
            <span className="tabular-nums">{pt.cumB !== null ? formatMoney(pt.cumB) : '---'}</span>
          </div>
          <div className="flex items-center justify-between text-indigo-300">
            <span className="font-sans font-medium text-slate-400">Meta Acumulada:</span>
            <span className="tabular-nums">{formatMoney(pt.targetCum)}</span>
          </div>
          <div className="pt-1.5 border-t border-slate-800 flex items-center justify-between text-sky-300">
            <span className="font-sans text-slate-400">Flujo A ({pt.dealsA} ops):</span>
            <span className="tabular-nums">{pt.valueA !== null ? formatMoney(pt.valueA) : '---'}</span>
          </div>
          {gapVsB !== null && (
            <div className="pt-1 border-t border-slate-800 flex items-center justify-between text-[11px]">
              <span className="font-sans text-slate-400">Dif. Acum. A vs B:</span>
              <span className={`font-bold ${gapVsB >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                {gapVsB >= 0 ? '+' : '-'}{formatMoney(Math.abs(gapVsB))}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  const TrendTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null;
    const pt = payload[0].payload as ComparisonPoint;

    return (
      <div className="bg-slate-900 text-white p-3.5 rounded-xl shadow-xl border border-slate-700 text-xs min-w-[220px] z-50">
        <div className="flex items-center justify-between pb-1.5 border-b border-slate-800 mb-2">
          <span className="font-bold text-slate-100">{pt.subLabel}</span>
          <span className="font-mono text-[10px] text-slate-400">{pt.dealsA} ops</span>
        </div>
        <div className="space-y-1 font-mono">
          <div className="flex justify-between items-center text-emerald-400 font-bold">
            <span className="font-sans text-slate-200">{comparison.labelA}:</span>
            <span className="tabular-nums">{pt.valueA !== null ? `${formatMoney(pt.valueA)} USD` : '---'}</span>
          </div>
          <div className="flex justify-between items-center text-indigo-300">
            <span className="font-sans text-slate-300">{comparison.labelB}:</span>
            <span className="tabular-nums">{pt.valueB !== null ? `${formatMoney(pt.valueB)} USD` : '---'}</span>
          </div>
          {effectiveSellerId === 'all' && activeSellers.length > 1 && (
            <div className="pt-2 border-t border-slate-800 space-y-1 text-[11px] text-slate-300">
              {activeSellers.map((s) => {
                const v = s.id === 'jorge' ? pt.jorge : s.id === 'juan' ? pt.juan : pt.rodolfo;
                return (
                  <div key={s.id} className="flex justify-between items-center">
                    <span className="flex items-center gap-1.5 font-sans">
                      <span className={`w-2 h-2 rounded-full inline-block ${
                        s.id === 'jorge' ? 'bg-blue-500' : s.id === 'juan' ? 'bg-purple-500' : 'bg-amber-500'
                      }`} />
                      {s.name.split(' ')[0]}:
                    </span>
                    <span className="tabular-nums">{formatMoney(v)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 sm:space-y-6 w-full max-w-full overflow-x-hidden">
      {/* ===================================================================== */}
      {/* TOP HEADER & MULTI-DIMENSION COMPARISON FILTER BAR                    */}
      {/* ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-cyan-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                <BarChart3 className="w-5 h-5" />
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 uppercase">
                COMPARATIVA
              </h1>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                selectedDate
                  ? 'bg-cyan-50 text-cyan-800 border-cyan-300'
                  : isCurrentMonth(toolbarAnchorMonth)
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}>
                {selectedDate
                  ? `Día: ${formatDateSpanish(selectedDate)}`
                  : selectedMonth === 'all'
                    ? 'Histórico Completo'
                    : formatMonthSpanish(toolbarAnchorMonth)}
              </span>
              {selectedCompany !== 'all' && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center gap-1">
                  <Building2 className="w-3 h-3" />
                  <span>{selectedCompany}</span>
                </span>
              )}
              {effectiveSellerId !== 'all' && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                  {activeSellers[0]?.name}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Análisis gráfico y numérico comparando <strong className="text-slate-700">{comparison.labelA}</strong> vs{' '}
              <strong className="text-slate-700">{comparison.labelB}</strong>. Sincronizado con los filtros de la barra superior.
            </p>
          </div>

          {/* Primary Comparison Dimension Switcher: Meses | Períodos | Años */}
          <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/80 shrink-0 w-full sm:w-auto">
            {(
              [
                { id: 'months', label: 'Meses', icon: Calendar },
                { id: 'periods', label: 'Períodos', icon: ArrowLeftRight },
                { id: 'years', label: 'Años', icon: Layers },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = dimension === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDimension(tab.id)}
                  className={`min-h-[40px] sm:min-h-0 px-3 sm:px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Comparison Selectors + Synced Seller Filter Bar */}
        <div className="pt-3 border-t border-slate-100 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Dynamic Controls by Dimension */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {dimension === 'months' && (
              <>
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">Mes A:</span>
                  <button
                    type="button"
                    onClick={() => {
                      const prev = getOffsetMonthString(monthA, -1);
                      setMonthA(prev);
                      if (onSelectMonth && selectedMonth !== 'all') onSelectMonth(prev);
                    }}
                    className="p-1 rounded-md hover:bg-white text-slate-500 hover:text-slate-900 cursor-pointer"
                    title="Mes anterior"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <select
                    value={monthA}
                    onChange={(e) => {
                      setMonthA(e.target.value);
                      if (onSelectMonth && selectedMonth !== 'all') onSelectMonth(e.target.value);
                    }}
                    aria-label="Seleccionar Mes A"
                    className="bg-transparent text-xs font-bold text-slate-900 focus:outline-hidden cursor-pointer"
                  >
                    {availableMonths.map((m) => (
                      <option key={m} value={m}>
                        {formatMonthSpanish(m)} {m === currentMonthStr ? '(Actual)' : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const next = getOffsetMonthString(monthA, 1);
                      setMonthA(next);
                      if (onSelectMonth && selectedMonth !== 'all') onSelectMonth(next);
                    }}
                    className="p-1 rounded-md hover:bg-white text-slate-500 hover:text-slate-900 cursor-pointer"
                    title="Mes siguiente"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <span className="text-[11px] font-extrabold text-slate-400 uppercase px-1">vs</span>

                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">Mes B:</span>
                  <select
                    value={monthB}
                    onChange={(e) => setMonthB(e.target.value)}
                    aria-label="Seleccionar Mes B"
                    className="bg-transparent text-xs font-bold text-slate-900 focus:outline-hidden cursor-pointer"
                  >
                    {availableMonths.map((m) => (
                      <option key={m} value={m}>
                        {formatMonthSpanish(m)}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setMonthB(getOffsetMonthString(monthA, -12))}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer transition-colors"
                >
                  Mismo mes año ant.
                </button>

                <button
                  type="button"
                  onClick={() => setMonthSameDayCutoff((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                    monthSameDayCutoff
                      ? 'bg-cyan-50 text-cyan-800 border-cyan-300'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {monthSameDayCutoff ? 'Corte mismo día activo' : 'Comparar mes completo'}
                </button>
              </>
            )}

            {dimension === 'periods' && (
              <>
                <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  {(
                    [
                      { id: '7d', label: '7 Días' },
                      { id: 'fortnight', label: 'Quincenas' },
                      { id: 'quarter', label: 'Trimestres' },
                      { id: 'semester', label: 'Semestres' },
                      { id: 'custom', label: 'Rango Libre' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPeriodPreset(p.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        periodPreset === p.id
                          ? 'bg-white text-indigo-700 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {periodPreset === 'quarter' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
                      <span className="text-[10px] font-extrabold text-emerald-700 uppercase">A:</span>
                      <select
                        value={`${quarterA.year}-Q${quarterA.q}`}
                        onChange={(e) => {
                          const [y, q] = e.target.value.split('-Q').map(Number);
                          setQuarterA({ year: y, q: q as 1 | 2 | 3 | 4 });
                        }}
                        className="bg-transparent font-bold text-slate-900 focus:outline-hidden cursor-pointer"
                      >
                        {availableYears.map((y) =>
                          ([4, 3, 2, 1] as const).map((q) => (
                            <option key={`${y}-Q${q}`} value={`${y}-Q${q}`}>
                              Q{q} {y}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    <span className="text-[11px] font-bold text-slate-400">vs</span>
                    <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
                      <span className="text-[10px] font-extrabold text-indigo-700 uppercase">B:</span>
                      <select
                        value={`${quarterB.year}-Q${quarterB.q}`}
                        onChange={(e) => {
                          const [y, q] = e.target.value.split('-Q').map(Number);
                          setQuarterB({ year: y, q: q as 1 | 2 | 3 | 4 });
                        }}
                        className="bg-transparent font-bold text-slate-900 focus:outline-hidden cursor-pointer"
                      >
                        {availableYears.map((y) =>
                          ([4, 3, 2, 1] as const).map((q) => (
                            <option key={`${y}-Q${q}`} value={`${y}-Q${q}`}>
                              Q{q} {y}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  </div>
                )}

                {periodPreset === 'semester' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
                      <span className="text-[10px] font-extrabold text-emerald-700 uppercase">A:</span>
                      <select
                        value={`${semesterA.year}-S${semesterA.s}`}
                        onChange={(e) => {
                          const [y, s] = e.target.value.split('-S').map(Number);
                          setSemesterA({ year: y, s: s as 1 | 2 });
                        }}
                        className="bg-transparent font-bold text-slate-900 focus:outline-hidden cursor-pointer"
                      >
                        {availableYears.map((y) =>
                          ([2, 1] as const).map((s) => (
                            <option key={`${y}-S${s}`} value={`${y}-S${s}`}>
                              S{s} {y} ({s === 1 ? 'Ene-Jun' : 'Jul-Dic'})
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    <span className="text-[11px] font-bold text-slate-400">vs</span>
                    <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
                      <span className="text-[10px] font-extrabold text-indigo-700 uppercase">B:</span>
                      <select
                        value={`${semesterB.year}-S${semesterB.s}`}
                        onChange={(e) => {
                          const [y, s] = e.target.value.split('-S').map(Number);
                          setSemesterB({ year: y, s: s as 1 | 2 });
                        }}
                        className="bg-transparent font-bold text-slate-900 focus:outline-hidden cursor-pointer"
                      >
                        {availableYears.map((y) =>
                          ([2, 1] as const).map((s) => (
                            <option key={`${y}-S${s}`} value={`${y}-S${s}`}>
                              S{s} {y} ({s === 1 ? 'Ene-Jun' : 'Jul-Dic'})
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  </div>
                )}

                {periodPreset === 'custom' && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1">
                      <span className="text-[10px] font-extrabold text-emerald-700 uppercase mr-1">Período A:</span>
                      <input
                        type="date"
                        value={customStartA}
                        onChange={(e) => setCustomStartA(e.target.value)}
                        aria-label="Inicio período A"
                        className="bg-transparent font-mono font-semibold text-slate-800 focus:outline-hidden cursor-pointer"
                      />
                      <span className="text-slate-400">→</span>
                      <input
                        type="date"
                        value={customEndA}
                        onChange={(e) => setCustomEndA(e.target.value)}
                        aria-label="Fin período A"
                        className="bg-transparent font-mono font-semibold text-slate-800 focus:outline-hidden cursor-pointer"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1">
                      <span className="text-[10px] font-extrabold text-indigo-700 uppercase mr-1">Período B:</span>
                      <input
                        type="date"
                        value={customStartB}
                        onChange={(e) => setCustomStartB(e.target.value)}
                        aria-label="Inicio período B"
                        className="bg-transparent font-mono font-semibold text-slate-800 focus:outline-hidden cursor-pointer"
                      />
                      <span className="text-slate-400">→</span>
                      <input
                        type="date"
                        value={customEndB}
                        onChange={(e) => setCustomEndB(e.target.value)}
                        aria-label="Fin período B"
                        className="bg-transparent font-mono font-semibold text-slate-800 focus:outline-hidden cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            {dimension === 'years' && (
              <>
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">Año A:</span>
                  <select
                    value={yearA}
                    onChange={(e) => setYearA(Number(e.target.value))}
                    aria-label="Seleccionar Año A"
                    className="bg-transparent text-xs font-bold text-slate-900 focus:outline-hidden cursor-pointer"
                  >
                    {availableYears.map((y) => (
                      <option key={y} value={y}>
                        {y} {y === ecuadorNow.year ? '(Actual)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <span className="text-[11px] font-extrabold text-slate-400 uppercase px-1">vs</span>

                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">Año B:</span>
                  <select
                    value={yearB}
                    onChange={(e) => setYearB(Number(e.target.value))}
                    aria-label="Seleccionar Año B"
                    className="bg-transparent text-xs font-bold text-slate-900 focus:outline-hidden cursor-pointer"
                  >
                    {availableYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setYearYtdCutoff((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                    yearYtdCutoff
                      ? 'bg-cyan-50 text-cyan-800 border-cyan-300'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {yearYtdCutoff ? 'Comparación YTD (Al mismo corte)' : 'Año Completo (Ene–Dic)'}
                </button>
              </>
            )}
          </div>

          {/* Synced Advisor Selector Pills */}
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200/70 self-start xl:self-auto">
            <span className="text-[10px] uppercase tracking-wider font-extrabold text-slate-500 px-2 flex items-center gap-1">
              <Filter className="w-3 h-3 text-indigo-500" />
              <span>Asesor:</span>
            </span>
            <button
              type="button"
              onClick={() => onFilterSeller && onFilterSeller('all')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                effectiveSellerId === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Equipo Total
            </button>
            {companySellers.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onFilterSeller && onFilterSeller(s.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  effectiveSellerId === s.id
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {s.name.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 1: 6-CARD KPI COMPARISON & PACE RIBBON (Reference Img 2)       */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        {/* KPI 1: Ventas Periodo A */}
        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block truncate">
            Ventas {dimension === 'months' ? 'Mes A' : dimension === 'years' ? `Año ${yearA}` : 'Período A'}
          </span>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-700">
              {formatMoney(comparison.totalA)}
            </span>
            <span className="text-[11px] font-mono text-slate-400">USD</span>
          </div>
          <span className="text-[11px] text-emerald-600 font-bold mt-1 block truncate">
            {selectedDayExactStats
              ? `Hoy/Día: ${formatMoney(selectedDayExactStats.total)} (${selectedDayExactStats.deals} ops)`
              : `${completionPctA}% de la meta (${comparison.dealsA} ops)`}
          </span>
        </div>

        {/* KPI 2: Ventas Periodo B (Referencia) */}
        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block truncate">
            {dimension === 'months' ? 'Mes B (Ref.)' : dimension === 'years' ? `Año ${yearB} (Ref.)` : 'Período B (Ref.)'}
          </span>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-indigo-700">
              {formatMoney(comparison.totalB)}
            </span>
            <span className="text-[11px] font-mono text-slate-400">USD</span>
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block truncate">
            {comparison.dealsB} cierres · Meta {formatMoney(comparison.targetA)}
          </span>
        </div>

        {/* KPI 3: Ritmo Actual */}
        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block truncate">
            Ritmo Promedio A
          </span>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-cyan-700">
              {formatMoney(comparison.paceA)}
            </span>
            <span className="text-[11px] font-mono text-slate-400">{comparison.paceUnit}</span>
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block truncate">
            {comparison.paceElapsedLabel}
          </span>
        </div>

        {/* KPI 4: Objetivo / Ritmo Requerido */}
        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block truncate">
            {comparison.requiredPace > 0 ? 'Ritmo Requerido' : 'Objetivo Meta'}
          </span>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-700">
              {comparison.requiredPace > 0 ? formatMoney(comparison.requiredPace) : formatMoney(comparison.targetA)}
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              {comparison.requiredPace > 0 ? comparison.paceUnit : 'USD'}
            </span>
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block truncate">
            {comparison.requiredSubtitle}
          </span>
        </div>

        {/* KPI 5: Estado Comparativo (A vs B) */}
        <div
          className={`p-3.5 sm:p-4 rounded-xl border shadow-xs flex flex-col justify-between ${
            isDeltaPositive ? 'bg-emerald-50/60 border-emerald-200' : 'bg-amber-50/60 border-amber-200'
          }`}
        >
          <span className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider block truncate">
            Diferencia A vs B
          </span>
          <div className="mt-1.5 flex items-center gap-1">
            {isDeltaPositive ? (
              <ArrowUpRight className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <ArrowDownRight className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <span
              className={`text-base sm:text-lg font-bold font-mono tabular-nums ${
                isDeltaPositive ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {isDeltaPositive ? '+' : '-'}{formatMoney(Math.abs(deltaDiff))}
            </span>
          </div>
          <span
            className={`text-[11px] font-bold mt-1 block truncate ${
              isDeltaPositive ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {isDeltaPositive ? '+' : ''}{deltaPct.toFixed(1)}% vs B ({formatMoney(comparison.paceB)}{comparison.paceUnit})
          </span>
        </div>

        {/* KPI 6: Proyección / Cumplimiento */}
        <div className="bg-indigo-50/70 p-3.5 sm:p-4 rounded-xl border border-indigo-200 shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-semibold text-indigo-700 uppercase tracking-wider block truncate">
            {comparison.projectionLabel}
          </span>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-indigo-900">
              {formatMoney(comparison.projectionA)}
            </span>
            <span className="text-[11px] font-mono text-indigo-500">USD</span>
          </div>
          <span className="text-[11px] text-indigo-700 font-bold mt-1 block truncate">
            {comparison.projectionPct}% de la meta
          </span>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 2: CUMULATIVE & TARGET PACE COMPOSED CHART (Reference Img 2)  */}
      {/* ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex flex-wrap items-center gap-2">
                <span>Curva Acumulada vs. Objetivo y Referencia</span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {comparison.labelA} vs {comparison.labelB}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Contrasta la curva acumulada actual (verde) frente al período comparado (cian) y la trayectoria de meta (púrpura punteada).
              </p>
            </div>
          </div>

          <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs font-semibold self-start lg:self-auto shrink-0">
            {(
              [
                { id: 'all', label: 'Ambas' },
                { id: 'cumulative', label: 'Acumulado vs Meta' },
                { id: 'flow', label: 'Flujo Puntual' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPaceChartMode(m.id)}
                className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                  paceChartMode === m.id
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-72 sm:h-80 w-full pt-1">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={comparison.points} margin={{ top: 14, right: 12, left: 0, bottom: 5 }}>
              <defs>
                <linearGradient id="comparativaCumGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />

              <XAxis
                dataKey="key"
                tickLine={false}
                axisLine={{ stroke: '#cbd5e1' }}
                tick={{ fontSize: 10, fill: '#64748b' }}
                interval="preserveStartEnd"
              />

              {(paceChartMode === 'all' || paceChartMode === 'cumulative') && (
                <YAxis
                  yAxisId="left"
                  orientation="left"
                  stroke="#64748b"
                  domain={[0, maxCumulativeDomain]}
                  tickLine={false}
                  axisLine={false}
                  width={46}
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  tickFormatter={formatShortAxis}
                />
              )}

              {(paceChartMode === 'all' || paceChartMode === 'flow') && (
                <YAxis
                  yAxisId="right"
                  orientation={paceChartMode === 'flow' ? 'left' : 'right'}
                  stroke="#0284c7"
                  domain={[0, maxFlowDomain]}
                  tickLine={false}
                  axisLine={false}
                  width={46}
                  tick={{ fontSize: 10, fill: '#0284c7' }}
                  tickFormatter={formatShortAxis}
                />
              )}

              <Tooltip content={<PaceTooltip />} />
              <Legend verticalAlign="top" align="right" wrapperStyle={{ paddingBottom: '10px', fontSize: '11px' }} />

              {comparison.markerKey && (
                <ReferenceLine
                  x={comparison.markerKey}
                  yAxisId={paceChartMode === 'flow' ? 'right' : 'left'}
                  stroke="#f59e0b"
                  strokeDasharray="3 3"
                  strokeWidth={2}
                  label={{
                    value: comparison.markerText || comparison.markerKey,
                    fill: '#d97706',
                    fontSize: 10,
                    fontWeight: 'bold',
                    position: 'top',
                  }}
                />
              )}

              {(paceChartMode === 'all' || paceChartMode === 'cumulative') && (
                <>
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="cumA"
                    name={`Área ${comparison.labelA}`}
                    fill="url(#comparativaCumGrad)"
                    stroke="none"
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="targetCum"
                    name="Objetivo Acumulado (Meta)"
                    stroke="#6366f1"
                    strokeDasharray="5 5"
                    strokeWidth={2.2}
                    dot={false}
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="cumB"
                    name={`Acumulado ${comparison.labelB}`}
                    stroke="#06b6d4"
                    strokeDasharray="4 3"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="cumA"
                    name={`Acumulado ${comparison.labelA}`}
                    stroke="#10b981"
                    strokeWidth={3.2}
                    dot={{ r: 3, fill: '#10b981', strokeWidth: 1.5, stroke: '#ffffff' }}
                    activeDot={{ r: 6, fill: '#059669' }}
                    connectNulls={false}
                  />
                </>
              )}

              {(paceChartMode === 'all' || paceChartMode === 'flow') && (
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="valueA"
                  name={`Flujo ${comparison.xAxisUnit} A`}
                  stroke="#0284c7"
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: '#0284c7', strokeWidth: 1, stroke: '#ffffff' }}
                  activeDot={{ r: 5, fill: '#0369a1' }}
                  connectNulls={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 3: MULTI-SERIES TREND CARD (Reference Img 1: Line/Area/Bar)   */}
      {/* ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
              <h2 className="text-sm font-bold text-slate-900">
                Tendencia Comparativa de Ventas ({comparison.labelA})
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {trendSeriesView === 'sellers'
                ? `Volumen facturado consolidado y desglose por asesor (${activeSellers.length} ${activeSellers.length === 1 ? 'vendedor' : 'vendedores'}).`
                : `Comparación directa de flujo entre ${comparison.labelA} y ${comparison.labelB}.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Series focus toggle */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setTrendSeriesView('sellers')}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  trendSeriesView === 'sellers' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Por Asesores
              </button>
              <button
                type="button"
                onClick={() => setTrendSeriesView('ab')}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  trendSeriesView === 'ab' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                A vs B
              </button>
            </div>

            {/* Chart Type Segmented Switch: Líneas | Área | Barras */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => setTrendChartType('line')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
                  trendChartType === 'line'
                    ? 'bg-white text-emerald-800 shadow-2xs ring-1 ring-emerald-500/20'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LineChartIcon className="w-3.5 h-3.5 text-emerald-600" />
                <span>Líneas</span>
              </button>
              <button
                type="button"
                onClick={() => setTrendChartType('area')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
                  trendChartType === 'area'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>Área</span>
              </button>
              <button
                type="button"
                onClick={() => setTrendChartType('bar')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
                  trendChartType === 'bar'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Barras</span>
              </button>
            </div>
          </div>
        </div>

        {/* 4-Metric Summary Strip matching Screenshot 1 */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 sm:p-4 rounded-xl border border-slate-200/80">
          <div className="flex flex-col justify-between">
            <span className="text-[11px] text-slate-500 font-medium block truncate">Total {comparison.labelA}</span>
            <span className="text-sm sm:text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5">
              {formatMoney(comparison.totalA)} <span className="text-xs font-sans font-normal text-slate-500">USD</span>
            </span>
          </div>
          <div className="flex flex-col justify-between">
            <span className="text-[11px] text-slate-500 font-medium block truncate">
              Promedio {comparison.paceUnit === '/día' ? 'Diario' : 'Mensual'}
            </span>
            <span className="text-sm sm:text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5">
              {formatMoney(comparison.avgPointA)}<span className="text-xs font-sans font-normal text-slate-500">{comparison.paceUnit}</span>
            </span>
          </div>
          <div className="flex flex-col justify-between">
            <span className="text-[11px] text-slate-500 font-medium block truncate">Cierres Logrados</span>
            <span className="text-sm sm:text-base font-bold text-emerald-600 font-mono tabular-nums mt-0.5">
              {comparison.dealsA} operaciones
            </span>
          </div>
          <div className="flex flex-col justify-between">
            <span className="text-[11px] text-slate-500 font-medium block truncate">Pico de Ventas</span>
            <span className="text-sm sm:text-base font-bold text-indigo-600 font-mono tabular-nums mt-0.5 truncate">
              {comparison.peakPoint.amount > 0
                ? `${comparison.peakPoint.label} (${formatMoney(comparison.peakPoint.amount)})`
                : '$0'}
            </span>
          </div>
        </div>

        {/* Recharts Multi-Series Viewport */}
        <div className="w-full h-72 sm:h-80 pt-1">
          <ResponsiveContainer width="100%" height="100%">
            {trendChartType === 'line' ? (
              <RechartsLineChart data={comparison.points} margin={{ top: 15, right: 15, left: -6, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="key"
                  stroke="#64748b"
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: '#cbd5e1' }}
                  interval="preserveStartEnd"
                />
                <YAxis
                  domain={[0, maxFlowDomain]}
                  stroke="#64748b"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  width={48}
                  tickFormatter={formatShortAxis}
                />
                <Tooltip content={<TrendTooltip />} />
                <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ paddingBottom: '10px', fontSize: '11px' }} />

                {comparison.avgPointA > 0 && (
                  <ReferenceLine
                    y={comparison.avgPointA}
                    stroke="#94a3b8"
                    strokeDasharray="4 4"
                    label={{
                      value: `Promedio: ${formatMoney(comparison.avgPointA)}`,
                      fill: '#64748b',
                      fontSize: 10,
                      position: 'insideTopRight',
                    }}
                  />
                )}

                <Line
                  type="monotone"
                  dataKey="valueA"
                  name={effectiveSellerId === 'all' ? `Total ${comparison.labelA}` : `${activeSellers[0]?.name.split(' ')[0]} (${comparison.labelA})`}
                  stroke="#10b981"
                  strokeWidth={3}
                  dot={{ r: 3.5, fill: '#10b981', stroke: '#ffffff', strokeWidth: 1.8 }}
                  activeDot={{ r: 6, fill: '#059669', stroke: '#ffffff', strokeWidth: 2 }}
                  connectNulls={false}
                />

                {trendSeriesView === 'ab' ? (
                  <Line
                    type="monotone"
                    dataKey="valueB"
                    name={comparison.labelB}
                    stroke="#6366f1"
                    strokeWidth={2.3}
                    strokeDasharray="5 4"
                    dot={{ r: 3, fill: '#6366f1', stroke: '#ffffff', strokeWidth: 1.5 }}
                    activeDot={{ r: 5 }}
                    connectNulls={false}
                  />
                ) : (
                  effectiveSellerId === 'all' &&
                  activeSellers.map((s) => (
                    <Line
                      key={s.id}
                      type="monotone"
                      dataKey={s.id}
                      name={s.name}
                      stroke={SELLER_COLORS[s.id] || '#3b82f6'}
                      strokeWidth={2}
                      strokeDasharray="4 3"
                      dot={{ r: 2.5, fill: SELLER_COLORS[s.id] || '#3b82f6', stroke: '#ffffff', strokeWidth: 1.2 }}
                      activeDot={{ r: 5 }}
                    />
                  ))
                )}
              </RechartsLineChart>
            ) : trendChartType === 'area' ? (
              <RechartsAreaChart data={comparison.points} margin={{ top: 10, right: 12, left: -6, bottom: 0 }}>
                <defs>
                  <linearGradient id="trendAreaA" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="trendAreaB" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="key" stroke="#64748b" fontSize={11} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} interval="preserveStartEnd" />
                <YAxis domain={[0, maxFlowDomain]} stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} width={48} tickFormatter={formatShortAxis} />
                <Tooltip content={<TrendTooltip />} />
                <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ paddingBottom: '10px', fontSize: '11px' }} />

                <Area
                  type="monotone"
                  dataKey="valueB"
                  name={comparison.labelB}
                  stroke="#6366f1"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  fillOpacity={1}
                  fill="url(#trendAreaB)"
                  connectNulls={false}
                />
                <Area
                  type="monotone"
                  dataKey="valueA"
                  name={comparison.labelA}
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#trendAreaA)"
                  activeDot={{ r: 6, stroke: '#047857', strokeWidth: 2, fill: '#fff' }}
                  connectNulls={false}
                />
              </RechartsAreaChart>
            ) : (
              <RechartsBarChart data={comparison.points} margin={{ top: 10, right: 12, left: -6, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="key" stroke="#64748b" fontSize={11} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} interval="preserveStartEnd" />
                <YAxis domain={[0, maxFlowDomain]} stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} width={48} tickFormatter={formatShortAxis} />
                <Tooltip content={<TrendTooltip />} />
                <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ paddingBottom: '10px', fontSize: '11px' }} />

                {trendSeriesView === 'ab' || effectiveSellerId !== 'all' ? (
                  <>
                    <Bar dataKey="valueA" name={comparison.labelA} fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="valueB" name={comparison.labelB} fill="#6366f1" radius={[4, 4, 0, 0]} />
                  </>
                ) : (
                  activeSellers.map((s, idx) => (
                    <Bar
                      key={s.id}
                      dataKey={s.id}
                      name={s.name}
                      stackId="team"
                      fill={SELLER_COLORS[s.id] || '#3b82f6'}
                      radius={idx === activeSellers.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                    />
                  ))
                )}
              </RechartsBarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 4: NUMERICAL COMPARISON TABLES (100% RESPONSIVE)              */}
      {/* ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>Comparativa Numérica por Asesor y Equipo</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Desglose exacto en USD, operaciones cerradas, variación nominal/porcentual y cumplimiento de cuota.
            </p>
          </div>
          <span className="text-[11px] font-mono font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200 self-start sm:self-auto">
            {comparison.labelA} vs {comparison.labelB}
          </span>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 bg-slate-50/80">
                <th className="py-2.5 px-3 font-bold rounded-l-lg">Asesor</th>
                <th className="py-2.5 px-3 font-bold text-right">Ventas A</th>
                <th className="py-2.5 px-3 font-bold text-center">Ops A</th>
                <th className="py-2.5 px-3 font-bold text-right">Ticket Prom.</th>
                <th className="py-2.5 px-3 font-bold text-right">Ventas B</th>
                <th className="py-2.5 px-3 font-bold text-center">Ops B</th>
                <th className="py-2.5 px-3 font-bold text-right">Diferencia</th>
                <th className="py-2.5 px-3 font-bold text-right">Var. %</th>
                <th className="py-2.5 px-3 font-bold text-right rounded-r-lg">% Meta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sellerComparisonRows.map((row) => {
                const pos = row.diff >= 0;
                return (
                  <tr key={row.seller.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={row.seller.avatar}
                          alt={row.seller.name}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{row.seller.name}</div>
                          <div className="text-[10px] font-semibold text-slate-500">{row.company}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-emerald-700">
                      {formatMoney(row.salesA)}
                    </td>
                    <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-700">{row.dealsA}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                      {formatMoney(row.ticketA)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-indigo-700">
                      {formatMoney(row.salesB)}
                    </td>
                    <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-600">{row.dealsB}</td>
                    <td className={`py-3 px-3 text-right font-mono font-bold tabular-nums ${pos ? 'text-emerald-600' : 'text-amber-600'}`}>
                      {pos ? '+' : '-'}{formatMoney(Math.abs(row.diff))}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-mono font-bold ${
                        pos ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                      }`}>
                        {pos ? '+' : ''}{row.pctChange.toFixed(1)}%
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-slate-900">
                      {row.pctTarget}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-900 text-white font-mono">
                <td className="py-3 px-3 font-sans font-extrabold rounded-l-xl">TOTAL EQUIPO</td>
                <td className="py-3 px-3 text-right font-extrabold tabular-nums text-emerald-300">
                  {formatMoney(comparison.totalA)}
                </td>
                <td className="py-3 px-3 text-center font-bold tabular-nums">{comparison.dealsA}</td>
                <td className="py-3 px-3 text-right tabular-nums text-slate-300">
                  {formatMoney(comparison.dealsA > 0 ? Math.round(comparison.totalA / comparison.dealsA) : 0)}
                </td>
                <td className="py-3 px-3 text-right font-bold tabular-nums text-indigo-300">
                  {formatMoney(comparison.totalB)}
                </td>
                <td className="py-3 px-3 text-center tabular-nums text-slate-300">{comparison.dealsB}</td>
                <td className={`py-3 px-3 text-right font-bold tabular-nums ${isDeltaPositive ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {isDeltaPositive ? '+' : '-'}{formatMoney(Math.abs(deltaDiff))}
                </td>
                <td className="py-3 px-3 text-right font-bold tabular-nums">
                  {isDeltaPositive ? '+' : ''}{deltaPct.toFixed(1)}%
                </td>
                <td className="py-3 px-3 text-right font-extrabold tabular-nums rounded-r-xl text-cyan-300">
                  {completionPctA}%
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Mobile Stacked Cards (Zero horizontal overflow on 375px) */}
        <div className="md:hidden space-y-3">
          {sellerComparisonRows.map((row) => {
            const pos = row.diff >= 0;
            return (
              <div key={row.seller.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={row.seller.avatar}
                      alt={row.seller.name}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{row.seller.name}</div>
                      <div className="text-[10px] font-semibold text-slate-500">{row.company} · Meta {row.pctTarget}%</div>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold shrink-0 ${
                    pos ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                  }`}>
                    {pos ? '+' : ''}{row.pctChange.toFixed(1)}%
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-white rounded-lg p-2 border border-slate-200/80">
                    <span className="text-[10px] text-slate-500 block">Período A ({row.dealsA} ops)</span>
                    <span className="font-mono font-bold text-emerald-700 tabular-nums">{formatMoney(row.salesA)}</span>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-slate-200/80">
                    <span className="text-[10px] text-slate-500 block">Período B ({row.dealsB} ops)</span>
                    <span className="font-mono font-bold text-indigo-700 tabular-nums">{formatMoney(row.salesB)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200/80">
                  <span className="text-slate-500">Diferencia neta:</span>
                  <span className={`font-mono font-bold ${pos ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {pos ? '+' : '-'}{formatMoney(Math.abs(row.diff))} USD
                  </span>
                </div>
              </div>
            );
          })}

          <div className="rounded-xl bg-slate-900 text-white p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider">Total Equipo</span>
              <span className="text-xs font-mono font-bold text-cyan-300">{completionPctA}% Meta</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div>
                <span className="text-[10px] font-sans text-slate-400 block">A ({comparison.dealsA} ops)</span>
                <span className="font-extrabold text-emerald-300">{formatMoney(comparison.totalA)}</span>
              </div>
              <div>
                <span className="text-[10px] font-sans text-slate-400 block">B ({comparison.dealsB} ops)</span>
                <span className="font-bold text-indigo-300">{formatMoney(comparison.totalB)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 5: CHRONOLOGICAL NUMERICAL MATRIX (Months / Years / Periods)  */}
      {/* ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-cyan-600 shrink-0" />
              <span>
                {dimension === 'periods'
                  ? 'Detalle Numérico de Puntos Comparados'
                  : `Matriz Anual Numérica Mes a Mes (${dimension === 'years' ? `${yearA} vs ${yearB}` : `${monthA.split('-')[0]} vs ${Number(monthA.split('-')[0]) - 1}`})`}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {dimension === 'periods'
                ? 'Comparación punto por punto entre Período A y Período B con acumulados y diferencia.'
                : 'Desempeño mensual completo de enero a diciembre con variación interanual y cumplimiento de meta.'}
            </p>
          </div>
        </div>

        {dimension === 'periods' ? (
          <>
            {/* Desktop Period Points Table */}
            <div className="hidden md:block overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 z-10">
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-3 font-bold">Punto / Fecha</th>
                    <th className="py-2.5 px-3 font-bold text-right">Período A</th>
                    <th className="py-2.5 px-3 font-bold text-center">Ops A</th>
                    <th className="py-2.5 px-3 font-bold text-right">Período B</th>
                    <th className="py-2.5 px-3 font-bold text-center">Ops B</th>
                    <th className="py-2.5 px-3 font-bold text-right">Acum. A</th>
                    <th className="py-2.5 px-3 font-bold text-right">Dif. A vs B</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {comparison.points.map((pt) => {
                    const diff = (pt.valueA || 0) - (pt.valueB || 0);
                    const pos = diff >= 0;
                    return (
                      <tr key={pt.key} className={`hover:bg-slate-50 ${pt.isMarker ? 'bg-cyan-50/50' : ''}`}>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">{pt.subLabel}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-emerald-700">
                          {pt.valueA !== null ? formatMoney(pt.valueA) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-600">{pt.dealsA}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-indigo-700">
                          {pt.valueB !== null ? formatMoney(pt.valueB) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-600">{pt.dealsB}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                          {pt.cumA !== null ? formatMoney(pt.cumA) : '—'}
                        </td>
                        <td className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                          diff === 0 ? 'text-slate-400' : pos ? 'text-emerald-600' : 'text-amber-600'
                        }`}>
                          {diff === 0 ? '$0' : `${pos ? '+' : '-'}${formatMoney(Math.abs(diff))}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Period Points List */}
            <div className="md:hidden space-y-2 max-h-96 overflow-y-auto">
              {comparison.points.map((pt) => {
                const diff = (pt.valueA || 0) - (pt.valueB || 0);
                const pos = diff >= 0;
                return (
                  <div key={pt.key} className="rounded-xl border border-slate-200 p-3 bg-slate-50/70 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                      <span>{pt.subLabel}</span>
                      <span className={`font-mono ${diff === 0 ? 'text-slate-400' : pos ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {diff === 0 ? '$0' : `${pos ? '+' : '-'}${formatMoney(Math.abs(diff))}`}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                      <div className="text-emerald-700 font-bold">
                        A: {pt.valueA !== null ? formatMoney(pt.valueA) : '—'} ({pt.dealsA})
                      </div>
                      <div className="text-indigo-700 font-semibold text-right">
                        B: {pt.valueB !== null ? formatMoney(pt.valueB) : '—'} ({pt.dealsB})
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            {/* Desktop 12-Month Matrix */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 bg-slate-50/80">
                    <th className="py-2.5 px-3 font-bold rounded-l-lg">Mes</th>
                    <th className="py-2.5 px-3 font-bold text-right">
                      {dimension === 'years' ? `Año ${yearA}` : monthA.split('-')[0]}
                    </th>
                    <th className="py-2.5 px-3 font-bold text-center">Ops</th>
                    <th className="py-2.5 px-3 font-bold text-right">
                      {dimension === 'years' ? `Año ${yearB}` : Number(monthA.split('-')[0]) - 1}
                    </th>
                    <th className="py-2.5 px-3 font-bold text-center">Ops B</th>
                    <th className="py-2.5 px-3 font-bold text-right">Dif. YoY</th>
                    <th className="py-2.5 px-3 font-bold text-right">Var. YoY</th>
                    <th className="py-2.5 px-3 font-bold text-right">Var. Mes Ant.</th>
                    <th className="py-2.5 px-3 font-bold text-right rounded-r-lg">% Meta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {annualMatrixRows.map((m) => {
                    const pos = m.diffYoY >= 0;
                    const momPos = (m.momPct || 0) >= 0;
                    return (
                      <tr
                        key={m.monthKeyA}
                        className={`transition-colors ${
                          m.isSelectedA
                            ? 'bg-emerald-50/60 font-semibold'
                            : m.isSelectedB
                              ? 'bg-indigo-50/50'
                              : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">{m.name}</span>
                            {m.isSelectedA && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-extrabold">A</span>
                            )}
                            {m.isSelectedB && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-extrabold">B</span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-emerald-700">
                          {formatMoney(m.salesA)}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-600">{m.dealsA}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-indigo-700">
                          {formatMoney(m.salesB)}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-500">{m.dealsB}</td>
                        <td className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                          m.diffYoY === 0 ? 'text-slate-400' : pos ? 'text-emerald-600' : 'text-amber-600'
                        }`}>
                          {m.diffYoY === 0 ? '$0' : `${pos ? '+' : '-'}${formatMoney(Math.abs(m.diffYoY))}`}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {m.salesA === 0 && m.salesB === 0 ? (
                            <span className="text-slate-300">—</span>
                          ) : (
                            <span className={pos ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>
                              {pos ? '+' : ''}{m.pctYoY.toFixed(0)}%
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {m.momPct === null ? (
                            <span className="text-slate-300">—</span>
                          ) : (
                            <span className={momPos ? 'text-emerald-600 font-semibold' : 'text-amber-600 font-semibold'}>
                              {momPos ? '+' : ''}{m.momPct.toFixed(0)}%
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-slate-800">
                          {m.pctMeta.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile 12-Month Cards */}
            <div className="md:hidden grid grid-cols-1 gap-2.5">
              {annualMatrixRows.map((m) => {
                const pos = m.diffYoY >= 0;
                return (
                  <div
                    key={m.monthKeyA}
                    className={`rounded-xl border p-3 space-y-1.5 ${
                      m.isSelectedA
                        ? 'bg-emerald-50/70 border-emerald-300'
                        : m.isSelectedB
                          ? 'bg-indigo-50/60 border-indigo-300'
                          : 'bg-slate-50/70 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900">{m.name}</span>
                        {m.isSelectedA && <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">Mes A</span>}
                        {m.isSelectedB && <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold">Mes B</span>}
                      </div>
                      <span className="text-[11px] font-mono font-bold text-slate-700">{m.pctMeta.toFixed(1)}% Meta</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px] font-mono pt-1">
                      <div>
                        <span className="text-[10px] font-sans text-slate-500 block">
                          {dimension === 'years' ? yearA : monthA.split('-')[0]}
                        </span>
                        <span className="font-bold text-emerald-700">{formatMoney(m.salesA)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] font-sans text-slate-500 block">
                          {dimension === 'years' ? yearB : Number(monthA.split('-')[0]) - 1}
                        </span>
                        <span className="font-semibold text-indigo-700">{formatMoney(m.salesB)}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] font-sans text-slate-500 block">Var. YoY</span>
                        <span className={`font-bold ${m.diffYoY === 0 ? 'text-slate-400' : pos ? 'text-emerald-600' : 'text-amber-600'}`}>
                          {m.diffYoY === 0 ? '$0' : `${pos ? '+' : '-'}${formatMoney(Math.abs(m.diffYoY))}`}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* ===================================================================== */}
      {/* SECTION 6: INDIVIDUAL SELLER QUOTA & COMPARISON CARDS                 */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {sellerComparisonRows.map((row) => {
          const pos = row.diff >= 0;
          const barFacturado = Math.max(0, Math.min(100, row.pctTarget));
          const barPipeline = Math.max(0, Math.min(100 - barFacturado, row.pctPipeline));

          return (
            <div
              key={row.seller.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="relative group/avatar shrink-0 cursor-pointer"
                      onClick={() => onOpenAvatarModal && onOpenAvatarModal(row.seller.id)}
                      title={`Clic para cambiar foto de ${row.seller.name}`}
                    >
                      <img
                        src={row.seller.avatar}
                        alt={row.seller.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover border-2 border-indigo-200 group-hover/avatar:border-indigo-600 transition-all shadow-2xs"
                      />
                      <div className="absolute -bottom-1 -right-1 p-1 rounded-full bg-indigo-600 text-white shadow-md">
                        <Camera className="w-2.5 h-2.5" />
                      </div>
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 truncate">{row.seller.name}</h3>
                      <span className="text-[11px] font-semibold text-slate-500 block">{row.company}</span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[10px] text-slate-400 block font-semibold uppercase">Meta Escala</span>
                    <span className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                      {formatMoney(row.targetScaled)}
                    </span>
                  </div>
                </div>

                {/* SVG Stacked Progress Bar (Zero inline styles) */}
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <div className="flex justify-between items-center text-xs mb-1.5">
                    <span className="text-slate-600 font-medium">Cumplimiento ({comparison.labelA}):</span>
                    <span className="font-mono font-bold text-slate-900">{row.pctTarget}%</span>
                  </div>

                  <svg
                    viewBox="0 0 100 6"
                    preserveAspectRatio="none"
                    aria-label={`Cumplimiento ${row.pctTarget}%`}
                    className="w-full h-3 rounded-full bg-slate-100 overflow-hidden block"
                  >
                    <rect x="0" y="0" width={barFacturado} height="6" className="fill-emerald-500" />
                    {barPipeline > 0 && (
                      <rect x={barFacturado} y="0" width={barPipeline} height="6" className="fill-indigo-500" />
                    )}
                  </svg>

                  <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono">
                    <span>$0</span>
                    <span>{formatShortAxis(row.targetScaled)}</span>
                  </div>
                </div>

                {/* Financial Comparative Breakdown */}
                <div className="mt-3 space-y-2 text-xs font-mono bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-sans">Período A ({row.dealsA} ops):</span>
                    <span className="font-bold text-emerald-700">{formatMoney(row.salesA)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-sans">Período B ({row.dealsB} ops):</span>
                    <span className="font-semibold text-indigo-700">{formatMoney(row.salesB)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-1.5">
                    <span className="text-slate-500 font-sans">Variación A vs B:</span>
                    <span className={`font-bold flex items-center gap-0.5 ${pos ? 'text-emerald-600' : 'text-amber-600'}`}>
                      {row.diff === 0 ? (
                        <Minus className="w-3 h-3" />
                      ) : pos ? (
                        <ArrowUpRight className="w-3 h-3" />
                      ) : (
                        <ArrowDownRight className="w-3 h-3" />
                      )}
                      <span>{row.diff === 0 ? '$0' : `${pos ? '+' : '-'}${formatMoney(Math.abs(row.diff))}`} ({row.pctChange.toFixed(0)}%)</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectSeller(row.seller.id)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer py-1.5"
                >
                  Ver Perfil
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLogModal(row.seller.id)}
                  className="px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-2xs cursor-pointer"
                >
                  + Registrar Venta
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
