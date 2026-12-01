import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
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
  TrendingUp,
  Target,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Award,
  Zap,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  Filter,
} from 'lucide-react';
import { DailyProductionLog, Seller, SellerId, CompanyFilter } from '../types';
import {
  formatMonthSpanish,
  formatDateSpanish,
  getCurrentMonthString,
  getOffsetMonthString,
  getAvailableMonthsList,
} from '../utils/calendar';
import { getEcuadorDateTime } from '../utils/ecuadorTime';

interface DailySalesTrendLineChartProps {
  logs: DailyProductionLog[];
  sellers: Seller[];
  selectedSellerId: SellerId | 'all';
  selectedCompany?: CompanyFilter;
  selectedMonth?: string;
  selectedDate?: string | null;
  onSelectMonth?: (month: string) => void;
  onSelectSeller?: (id: SellerId | 'all') => void;
}

type ChartViewMode = 'all' | 'cumulative' | 'daily';

export const DailySalesTrendLineChart: React.FC<DailySalesTrendLineChartProps> = React.memo(({
  logs,
  sellers,
  selectedSellerId,
  selectedCompany = 'all',
  selectedMonth,
  selectedDate = null,
  onSelectMonth,
  onSelectSeller,
}) => {
  // Active month for chart inspection (syncs with selectedDate or dashboard month)
  const currentMonthStr = getCurrentMonthString();
  const activeMonth = selectedDate
    ? selectedDate.substring(0, 7)
    : selectedMonth && selectedMonth !== 'all'
      ? selectedMonth
      : currentMonthStr;

  // View mode toggle
  const [viewMode, setViewMode] = useState<ChartViewMode>('all');
  // Local seller filter fallback if onSelectSeller is not provided or for quick drill-down
  const [internalSellerFilter, setInternalSellerFilter] = useState<SellerId | 'all'>(selectedSellerId);

  // Sync internal seller if external prop changes
  React.useEffect(() => {
    setInternalSellerFilter(selectedSellerId);
  }, [selectedSellerId]);

  const activeSeller = internalSellerFilter;

  // Available months for month-to-month review
  const availableMonths = useMemo(() => {
    return getAvailableMonthsList(logs, currentMonthStr);
  }, [logs, currentMonthStr]);

  // Navigate between months
  const handlePrevMonth = () => {
    const prev = getOffsetMonthString(activeMonth, -1);
    if (onSelectMonth) {
      onSelectMonth(prev);
    }
  };

  const handleNextMonth = () => {
    const next = getOffsetMonthString(activeMonth, +1);
    if (onSelectMonth) {
      onSelectMonth(next);
    }
  };

  const handleSellerChange = (id: SellerId | 'all') => {
    setInternalSellerFilter(id);
    if (onSelectSeller) {
      onSelectSeller(id);
    }
  };

  // Ecuador current real-world time & day
  const ecuadorNow = useMemo(() => getEcuadorDateTime(), []);
  const isThisMonth = activeMonth === currentMonthStr;

  // Parse year & month
  const [yearNum, monthNum] = useMemo(() => {
    try {
      const [y, m] = activeMonth.split('-').map(Number);
      return [y, m];
    } catch {
      return [2026, 10];
    }
  }, [activeMonth]);

  // Days in selected month
  const totalDaysInMonth = useMemo(() => {
    return new Date(yearNum, monthNum, 0).getDate();
  }, [yearNum, monthNum]);

  // Today's day number in Ecuador (or selected day when selectedDate is active)
  const selectedDayNum = selectedDate ? parseInt(selectedDate.split('-')[2], 10) : null;
  const todayDayNumber = selectedDayNum
    ? Math.min(selectedDayNum, totalDaysInMonth)
    : isThisMonth
      ? Math.min(ecuadorNow.day, totalDaysInMonth)
      : totalDaysInMonth;

  // Determine monthly target for the active filter
  const targetSales = useMemo(() => {
    if (activeSeller !== 'all') {
      const seller = sellers.find((s) => s.id === activeSeller);
      return seller?.monthlyTarget || 25000;
    }
    if (selectedCompany === 'Surmotor') return 50000;
    if (selectedCompany === 'Lanzoty') return 20000;
    return 70000; // Whole commercial team target
  }, [activeSeller, selectedCompany, sellers]);

  // Filter logs for this month (or strictly selectedDate) and active filters
  const validMonthLogs = useMemo(() => {
    return logs.filter((l) => {
      if (selectedDate) {
        if (l.date !== selectedDate) return false;
      } else {
        if (!l.date || !l.date.startsWith(activeMonth)) return false;
      }
      if (l.activityType !== 'venta_cerrada' && l.activityType !== 'cotizacion_aprobada') return false;
      if (l.amount <= 0) return false;

      // Filter by seller
      if (activeSeller !== 'all' && l.sellerId !== activeSeller) return false;

      // Filter by company
      if (selectedCompany !== 'all') {
        const seller = sellers.find((s) => s.id === l.sellerId);
        const co = seller?.dealerCompany || (l.sellerId === 'rodolfo' ? 'Lanzoty' : 'Surmotor');
        if (co !== selectedCompany) return false;
      }

      return true;
    });
  }, [logs, activeMonth, selectedDate, activeSeller, selectedCompany, sellers]);

  // Group logs by day of month (1..totalDaysInMonth)
  const dailyDataMap = useMemo(() => {
    const map = new Map<number, { total: number; count: number; logs: DailyProductionLog[] }>();
    for (let d = 1; d <= totalDaysInMonth; d++) {
      map.set(d, { total: 0, count: 0, logs: [] });
    }

    validMonthLogs.forEach((l) => {
      const day = parseInt(l.date.split('-')[2], 10);
      if (day >= 1 && day <= totalDaysInMonth) {
        const entry = map.get(day) || { total: 0, count: 0, logs: [] };
        entry.total += l.amount;
        entry.count += 1;
        entry.logs.push(l);
        map.set(day, entry);
      }
    });

    return map;
  }, [validMonthLogs, totalDaysInMonth]);

  // Generate chart data series
  const { chartData, totalAccumulatedSales, bestDayInfo } = useMemo(() => {
    let runningAccumulator = 0;
    let maxDaySales = 0;
    let bestDayNum = 1;

    const data: Array<{
      day: number;
      label: string;
      dateStr: string;
      weekday: string;
      ventasDiarias: number | null;
      ventasAcumuladas: number | null;
      objetivoAcumulado: number;
      ritmoDiferencia: number | null;
      dealsCount: number;
      isToday: boolean;
      isPastOrToday: boolean;
    }> = [];

    const spanishWeekdays = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

    for (let d = 1; d <= totalDaysInMonth; d++) {
      const entry = dailyDataMap.get(d) || { total: 0, count: 0, logs: [] };
      const dateObj = new Date(yearNum, monthNum - 1, d);
      const weekdayStr = spanishWeekdays[dateObj.getDay()];
      const dateStr = `${activeMonth}-${String(d).padStart(2, '0')}`;
      const isPastOrToday = selectedDate ? d <= todayDayNumber : (!isThisMonth || d <= todayDayNumber);
      const isToday = selectedDate ? d === todayDayNumber : (isThisMonth && d === todayDayNumber);

      if (isPastOrToday) {
        runningAccumulator += entry.total;
        if (entry.total > maxDaySales) {
          maxDaySales = entry.total;
          bestDayNum = d;
        }
      }

      // Linear ideal target pace line up to 100% at end of month
      const objetivoAcumulado = Math.round((d / totalDaysInMonth) * targetSales);

      const ritmoDiferencia = isPastOrToday ? runningAccumulator - objetivoAcumulado : null;

      data.push({
        day: d,
        label: `${d}`,
        dateStr,
        weekday: weekdayStr,
        ventasDiarias: isPastOrToday ? entry.total : null,
        ventasAcumuladas: isPastOrToday ? runningAccumulator : null,
        objetivoAcumulado,
        ritmoDiferencia,
        dealsCount: entry.count,
        isToday,
        isPastOrToday,
      });
    }

    return {
      chartData: data,
      totalAccumulatedSales: runningAccumulator,
      bestDayInfo: {
        day: bestDayNum,
        amount: maxDaySales,
      },
    };
  }, [dailyDataMap, totalDaysInMonth, yearNum, monthNum, activeMonth, isThisMonth, todayDayNumber, targetSales]);

  // Overall calculations for badges & rhythm
  const completionPercentage = Math.min(100, Math.round((totalAccumulatedSales / targetSales) * 100));
  const expectedPaceToday = Math.round((todayDayNumber / totalDaysInMonth) * targetSales);
  const paceGap = totalAccumulatedSales - expectedPaceToday;
  const isAheadOfPace = paceGap >= 0;

  // Average daily pace achieved so far
  const currentDailyPace = todayDayNumber > 0 ? Math.round(totalAccumulatedSales / todayDayNumber) : 0;

  // Required daily pace to reach target in remaining days
  const remainingDays = Math.max(1, totalDaysInMonth - todayDayNumber);
  const remainingQuota = Math.max(0, targetSales - totalAccumulatedSales);
  const requiredDailyPace = isThisMonth && remainingDays > 0 ? Math.round(remainingQuota / remainingDays) : 0;

  // Projected end-of-month revenue based on current pace
  const projectedMonthEndRevenue = Math.round(currentDailyPace * totalDaysInMonth);
  const projectedCompletionRate = Math.round((projectedMonthEndRevenue / targetSales) * 100);

  // Maximum value for dynamic Y-axis scaling
  const maxCumulativeValue = Math.max(targetSales * 1.1, totalAccumulatedSales * 1.15, 10000);
  const maxDailyValue = Math.max(bestDayInfo.amount * 1.25, 4000);

  // Custom Rich Tooltip
  const CustomTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null;

    const dataPoint = payload[0].payload;
    const { day, dateStr, weekday, ventasDiarias, ventasAcumuladas, objetivoAcumulado, dealsCount, isToday } = dataPoint;
    const gap = ventasAcumuladas !== null ? ventasAcumuladas - objetivoAcumulado : null;

    return (
      <div className="bg-slate-900 text-white p-3.5 rounded-xl shadow-2xl border border-slate-700 text-xs min-w-[240px] z-50">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800 mb-2">
          <div className="flex items-center gap-1.5 font-bold text-slate-200">
            <Calendar className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              {weekday} {day} ({dateStr})
            </span>
          </div>
          {isToday && (
            <span className="bg-amber-400 text-slate-950 text-3xs font-extrabold px-1.5 py-0.5 rounded uppercase tracking-wider">
              Hoy
            </span>
          )}
        </div>

        <div className="space-y-1.5">
          {/* Daily Sales */}
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 inline-block" />
              <span>Venta del Día:</span>
            </span>
            <span className="font-mono font-bold text-cyan-300">
              {ventasDiarias !== null ? `$${ventasDiarias.toLocaleString('es-ES')} USD` : 'Por registrar'}
            </span>
          </div>

          {dealsCount > 0 && (
            <div className="flex items-center justify-between text-3xs text-slate-400 pl-4">
              <span>Aprobaciones registradas:</span>
              <span className="font-mono text-slate-200">{dealsCount} operación(es)</span>
            </div>
          )}

          {/* Cumulative Sales */}
          <div className="flex items-center justify-between pt-1 border-t border-slate-800">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" />
              <span>Acumulado al Día:</span>
            </span>
            <span className="font-mono font-bold text-emerald-400">
              {ventasAcumuladas !== null ? `$${ventasAcumuladas.toLocaleString('es-ES')} USD` : '---'}
            </span>
          </div>

          {/* Target Pace */}
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-slate-400">
              <span className="w-2.5 h-1 border-b-2 border-indigo-400 border-dashed inline-block" />
              <span>Objetivo Acumulado:</span>
            </span>
            <span className="font-mono text-indigo-300">${objetivoAcumulado.toLocaleString('es-ES')} USD</span>
          </div>

          {/* Gap / Pacing status */}
          {gap !== null && (
            <div className="flex items-center justify-between pt-1.5 border-t border-slate-800 text-3xs">
              <span className="text-slate-400">Ritmo vs Meta:</span>
              <span
                className={`font-mono font-bold flex items-center gap-0.5 ${
                  gap >= 0 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {gap >= 0 ? (
                  <>
                    <ArrowUpRight className="w-3 h-3" />
                    <span>+${gap.toLocaleString('es-ES')} (Superávit)</span>
                  </>
                ) : (
                  <>
                    <ArrowDownRight className="w-3 h-3" />
                    <span>-${Math.abs(gap).toLocaleString('es-ES')} (Déficit)</span>
                  </>
                )}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
      {/* HEADER: Title, Month Selector & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3.5 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>Tendencia de Ventas Diarias vs. Objetivo Acumulado</span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {selectedDate ? `Día: ${formatDateSpanish(selectedDate)}` : 'Ritmo Mes a Mes'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedDate
                  ? `Mostrando exclusivamente las ventas registradas el ${selectedDate} sobre el calendario de ${formatMonthSpanish(activeMonth)}.`
                  : 'Visualiza el ritmo de cumplimiento día a día, aceleración de aprobaciones y proyección de cierre.'}
              </p>
            </div>
          </div>
        </div>

        {/* CONTROLS: Month Navigation, Seller Tabs & View Mode */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Month Switcher Controls */}
          <div className="flex items-center bg-slate-50 p-1 rounded-xl border border-slate-200 text-xs">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-white transition-colors cursor-pointer"
              title="Mes Anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Quick dropdown or display of active month */}
            <select
              value={activeMonth}
              onChange={(e) => onSelectMonth && onSelectMonth(e.target.value)}
              className="bg-transparent font-bold text-slate-800 text-xs px-2 py-0.5 outline-none cursor-pointer"
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthSpanish(m)} {m === currentMonthStr ? '(Actual)' : ''}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-white transition-colors cursor-pointer"
              title="Mes Siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Seller Filter Buttons */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => handleSellerChange('all')}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                activeSeller === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Equipo Total
            </button>
            {sellers.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => handleSellerChange(s.id)}
                className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                  activeSeller === s.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {s.name.split(' ')[0]}
              </button>
            ))}
          </div>

          {/* View Mode Toggle */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('all')}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                viewMode === 'all'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ambas
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cumulative')}
              className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                viewMode === 'cumulative'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Acumulado vs Meta
            </button>
            <button
              type="button"
              onClick={() => setViewMode('daily')}
              className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                viewMode === 'daily'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Venta Diaria
            </button>
          </div>
        </div>
      </div>

      {/* KPI METRIC STRIP: Status of the Rhythm */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        {/* KPI 1: Ventas Acumuladas */}
        <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80 flex flex-col justify-between h-full">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Ventas Acumuladas
          </span>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-base sm:text-lg font-bold font-mono text-emerald-700">
              ${totalAccumulatedSales.toLocaleString('es-ES')}
            </span>
            <span className="text-xs font-mono text-slate-400">USD</span>
          </div>
          <span className="text-xs text-emerald-600 font-bold mt-1 block">
            {completionPercentage}% de la meta
          </span>
        </div>

        {/* KPI 2: Objetivo Mensual */}
        <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80 flex flex-col justify-between h-full">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Objetivo Mensual
          </span>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-base sm:text-lg font-bold font-mono text-indigo-700">
              ${targetSales.toLocaleString('es-ES')}
            </span>
            <span className="text-xs font-mono text-slate-400">USD</span>
          </div>
          <span className="text-xs text-slate-500 mt-1 block truncate">
            {activeSeller === 'all' ? 'Cuota total equipo' : 'Cuota individual'}
          </span>
        </div>

        {/* KPI 3: Ritmo Actual (Promedio $/día) */}
        <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80 flex flex-col justify-between h-full">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Ritmo Diario Actual
          </span>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-base sm:text-lg font-bold font-mono text-cyan-700">
              ${currentDailyPace.toLocaleString('es-ES')}
            </span>
            <span className="text-xs font-mono text-slate-400">/día</span>
          </div>
          <span className="text-xs text-slate-500 mt-1 block">
            Día {todayDayNumber} de {totalDaysInMonth}
          </span>
        </div>

        {/* KPI 4: Ritmo Requerido */}
        <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80 flex flex-col justify-between h-full">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Ritmo Requerido
          </span>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-base sm:text-lg font-bold font-mono text-amber-700">
              ${requiredDailyPace.toLocaleString('es-ES')}
            </span>
            <span className="text-xs font-mono text-slate-400">/día</span>
          </div>
          <span className="text-xs text-slate-500 mt-1 block truncate">
            Para 100% ({remainingDays} d. rest.)
          </span>
        </div>

        {/* KPI 5: Brecha vs Meta Pacing */}
        <div
          className={`p-3.5 rounded-xl border flex flex-col justify-between h-full ${
            isAheadOfPace ? 'bg-emerald-50/50 border-emerald-200' : 'bg-amber-50/50 border-amber-200'
          }`}
        >
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Estado del Ritmo
          </span>
          <div className="mt-1.5 flex items-center gap-1">
            {isAheadOfPace ? (
              <ArrowUpRight className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <ArrowDownRight className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <span
              className={`text-base font-bold font-mono ${
                isAheadOfPace ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {isAheadOfPace ? '+' : '-'}${Math.abs(paceGap).toLocaleString('es-ES')}
            </span>
          </div>
          <span
            className={`text-xs font-semibold mt-1 block truncate ${
              isAheadOfPace ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {isAheadOfPace ? 'Adelantado al ritmo' : 'Por debajo del ritmo'}
          </span>
        </div>

        {/* KPI 6: Proyección Cierre */}
        <div className="bg-indigo-50/60 p-3.5 rounded-xl border border-indigo-200 flex flex-col justify-between h-full">
          <span className="text-[11px] font-semibold text-indigo-700 uppercase tracking-wider block">
            Proyección Cierre
          </span>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-base sm:text-lg font-bold font-mono text-indigo-900">
              ${projectedMonthEndRevenue.toLocaleString('es-ES')}
            </span>
            <span className="text-xs font-mono text-indigo-500">USD</span>
          </div>
          <span className="text-xs text-indigo-700 font-bold mt-1 block">
            {projectedCompletionRate}% proyectado
          </span>
        </div>
      </div>

      {/* LINE CHART CONTAINER */}
      <div className="h-72 sm:h-80 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 10, right: 15, left: 10, bottom: 5 }}>
            <defs>
              <linearGradient id="cumSalesGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />

            {/* X-Axis: Days 1 to 31 */}
            <XAxis
              dataKey="day"
              tickLine={false}
              axisLine={{ stroke: '#cbd5e1' }}
              tick={{ fontSize: 10, fill: '#64748b' }}
              tickFormatter={(val) => `D${val}`}
            />

            {/* Left Y-Axis: Cumulative Sales and Target */}
            {(viewMode === 'all' || viewMode === 'cumulative') && (
              <YAxis
                yAxisId="left"
                orientation="left"
                stroke="#64748b"
                domain={[0, maxCumulativeValue]}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 10, fill: '#64748b' }}
                tickFormatter={(val) => `$${Math.round(val / 1000)}k`}
              />
            )}

            {/* Right Y-Axis: Daily Sales (Only when showing daily sales) */}
            {(viewMode === 'all' || viewMode === 'daily') && (
              <YAxis
                yAxisId="right"
                orientation={viewMode === 'daily' ? 'left' : 'right'}
                stroke="#0284c7"
                domain={[0, maxDailyValue]}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 10, fill: '#0284c7' }}
                tickFormatter={(val) => `$${Math.round(val / 1000)}k`}
              />
            )}

            <Tooltip content={<CustomTooltip />} />

            <Legend
              verticalAlign="top"
              align="right"
              wrapperStyle={{ paddingBottom: '12px', fontSize: '11px' }}
            />

            {/* Reference Line for TODAY or SELECTED DATE */}
            {(isThisMonth || Boolean(selectedDate)) && (
              <ReferenceLine
                x={todayDayNumber}
                yAxisId="left"
                stroke="#f59e0b"
                strokeDasharray="3 3"
                strokeWidth={2}
                label={{
                  value: selectedDate ? `Día ${todayDayNumber}` : `Hoy (D${todayDayNumber})`,
                  fill: '#d97706',
                  fontSize: 10,
                  fontWeight: 'bold',
                  position: 'top',
                }}
              />
            )}

            {/* AREA SOFT FILL for Cumulative Sales */}
            {(viewMode === 'all' || viewMode === 'cumulative') && (
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="ventasAcumuladas"
                name="Acumulado"
                fill="url(#cumSalesGradient)"
                stroke="none"
              />
            )}

            {/* 1. OBJETIVO ACUMULADO (Meta Pacing Trajectory) */}
            {(viewMode === 'all' || viewMode === 'cumulative') && (
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="objetivoAcumulado"
                name="Objetivo Acumulado (Meta)"
                stroke="#6366f1"
                strokeDasharray="5 5"
                strokeWidth={2.5}
                dot={false}
              />
            )}

            {/* 2. VENTAS ACUMULADAS (Actual Progression) */}
            {(viewMode === 'all' || viewMode === 'cumulative') && (
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="ventasAcumuladas"
                name="Ventas Acumuladas"
                stroke="#10b981"
                strokeWidth={3.5}
                dot={{ r: 3, fill: '#10b981', strokeWidth: 1, stroke: '#ffffff' }}
                activeDot={{ r: 6, fill: '#059669' }}
                connectNulls={false}
              />
            )}

            {/* 3. TENDENCIA DE VENTAS DIARIAS */}
            {(viewMode === 'all' || viewMode === 'daily') && (
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="ventasDiarias"
                name="Venta Diaria ($/día)"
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

      {/* FOOTER INSIGHTS BAR */}
      <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-500 gap-2">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-amber-500 shrink-0" />
          <span>
            Mejor día del mes:{' '}
            <strong className="text-slate-900 font-mono">
              Día {bestDayInfo.day} (${bestDayInfo.amount.toLocaleString('es-ES')} USD)
            </strong>
          </span>
        </div>
        <div className="flex items-center gap-4 text-3xs font-mono">
          <span className="flex items-center gap-1">
            <span className="w-3 h-0.5 bg-indigo-500 inline-block border-b border-dashed" />
            <span>Objetivo mensual ($ {targetSales.toLocaleString('es-ES')} USD)</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
            <span>Ventas reales acumuladas</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-500 inline-block" />
            <span>Ventas diarias</span>
          </span>
        </div>
      </div>
    </div>
  );
});
