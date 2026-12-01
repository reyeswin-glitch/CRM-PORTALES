import React, { useState, useMemo } from 'react';
import { 
  AlertTriangle,
  Award, 
  BarChart3, 
  Camera,
  Check,
  CheckCircle2, 
  ChevronDown,
  ChevronUp,
  Clock, 
  DollarSign, 
  History,
  Percent, 
  Play,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles, 
  Target, 
  Trash2,
  TrendingUp, 
  User, 
  Users,
  XCircle, 
  Zap 
} from 'lucide-react';
import { Seller, Client, DailyProductionLog, SellerId, CompanyFilter, WhatsAppAlertConfig } from '../types';
import { SalesEvolutionChart } from './SalesEvolutionChart';
import { SalesSpeedometer } from './SalesSpeedometer';
import { UnifiedClosingControlSection } from './UnifiedClosingControlSection';
import { 
  getRepStatusToday, 
  getEcuadorDateTimeForDateStr,
  generateWhatsAppReminderMessage, 
  getWhatsAppDirectUrl, 
  playAlertSound 
} from '../utils/whatsapp';
import { useEcuadorClock } from '../hooks/useEcuadorClock';
import { formatMonthSpanish, formatDateSpanish, getCurrentMonthString, getWorkingDaysInMonth, isCurrentMonth } from '../utils/calendar';
import { resolveClientPhoto } from '../utils/clientLogos';

// Below-the-fold heavy charts loaded on demand so the primary dashboard renders in <50ms
const DailySalesTrendLineChart = React.lazy(() => import('./DailySalesTrendLineChart').then((m) => ({ default: m.DailySalesTrendLineChart })));
const SellerMarketSharePieChart = React.lazy(() => import('./SellerMarketSharePieChart').then((m) => ({ default: m.SellerMarketSharePieChart })));
const ClientMarketShareChart = React.lazy(() => import('./ClientMarketShareChart').then((m) => ({ default: m.ClientMarketShareChart })));

interface DashboardMetricsProps {
  sellers: Seller[];
  clients: Client[];
  logs: DailyProductionLog[];
  selectedSellerId: SellerId | 'all';
  onSelectSeller: (id: SellerId | 'all') => void;
  selectedCompany?: CompanyFilter;
  selectedMonth?: string;
  selectedDate?: string | null;
  onSelectMonth?: (month: string) => void;
  onOpenMonthModal?: () => void;
  onSelectCompany?: (company: CompanyFilter) => void;
  onOpenLogModal: (sellerId?: string, clientId?: string) => void;
  onNavigateToGoals?: () => void;
  onOpenAvatarModal?: (sellerId?: SellerId) => void;
  whatsAppConfig?: WhatsAppAlertConfig;
  onOpenAlertModal?: () => void;
  onTriggerSimulation?: () => void;
  onDeleteApproval?: (log: DailyProductionLog) => void;
}

export const DashboardMetrics: React.FC<DashboardMetricsProps> = React.memo(({
  sellers,
  clients,
  logs,
  selectedSellerId,
  onSelectSeller,
  selectedCompany = 'all',
  selectedMonth = getCurrentMonthString(),
  selectedDate = null,
  onSelectMonth,
  onOpenLogModal,
  onNavigateToGoals,
  onOpenAvatarModal,
  whatsAppConfig,
  onOpenAlertModal,
  onTriggerSimulation,
  onDeleteApproval,
}) => {
  const { ecuadorTime, simulationMode } = useEcuadorClock();
  const [expandedSellerRecords, setExpandedSellerRecords] = useState<string | null>(null);
  const [expandedClientIds, setExpandedClientIds] = useState<Set<string>>(new Set());

  // Direct WhatsApp alert trigger for any seller
  const handleSendWhatsAppAlert = (seller: Seller, totalSalesToday: number, hasReportedToday: boolean) => {
    if (!whatsAppConfig) return;
    const msg = generateWhatsAppReminderMessage(
      seller,
      whatsAppConfig,
      totalSalesToday,
      hasReportedToday
    );
    const url = getWhatsAppDirectUrl(seller.whatsappNumber, msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSimulateAlert = () => {
    playAlertSound();
    if (onTriggerSimulation) {
      onTriggerSimulation();
    }
  };

  // Company-aware sellers (Memoized)
  const companySellers = useMemo(() => {
    return sellers.filter((s) => {
      if (!selectedCompany || selectedCompany === 'all') return true;
      const co = s.dealerCompany || (s.id === 'rodolfo' ? 'Lanzoty' : 'Surmotor');
      return co === selectedCompany;
    });
  }, [sellers, selectedCompany]);

  const companySellerIds = useMemo(() => new Set(companySellers.map((s) => s.id)), [companySellers]);

  // Filter data based on selected rep or company (Memoized)
  const filteredLogs = useMemo(() => {
    return selectedSellerId === 'all'
      ? logs.filter((l) => companySellerIds.has(l.sellerId))
      : logs.filter((l) => l.sellerId === selectedSellerId);
  }, [logs, selectedSellerId, companySellerIds]);

  const isDayFilter = Boolean(selectedDate);

  // Month-filtered or exact single-day logs: Starts at 0 on day 1 of each month, or strictly filters to selectedDate
  const monthLogs = useMemo(() => {
    if (selectedDate) {
      return filteredLogs.filter((l) => l.date === selectedDate);
    }
    return filteredLogs.filter(
      (l) => selectedMonth === 'all' || (l.date && l.date.startsWith(selectedMonth))
    );
  }, [filteredLogs, selectedMonth, selectedDate]);

  const filteredClients = useMemo(() => {
    return selectedSellerId === 'all'
      ? clients.filter((c) => companySellerIds.has(c.assignedSellerId || 'jorge'))
      : clients.filter((c) => (c.assignedSellerId || 'jorge') === selectedSellerId);
  }, [clients, selectedSellerId, companySellerIds]);

  // Compute metrics for the active month (or exact selected day)
  const totalSalesRevenue = monthLogs
    .filter((l) => (l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada') && l.amount > 0)
    .reduce((acc, l) => acc + l.amount, 0);

  const closedWonLogs = monthLogs.filter(
    (l) => (l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada') && l.amount > 0
  );
  const totalDealsCount = closedWonLogs.length;
  const averageTicket = totalDealsCount > 0 ? Math.round(totalSalesRevenue / totalDealsCount) : 0;

  // Monthly target calculation:
  // - If specific seller is selected: their target (Jorge: $25k, Juan: $25k, Rodolfo: $20k)
  // - Else if company is Surmotor: $50,000 USD
  // - Else if company is Lanzoty: $20,000 USD
  // - Else (All): $70,000 USD
  const monthlyTarget = selectedSellerId !== 'all'
    ? sellers.find((s) => s.id === selectedSellerId)?.monthlyTarget || 1
    : selectedCompany === 'Surmotor'
      ? 50000
      : selectedCompany === 'Lanzoty'
        ? 20000
        : 70000;

  const targetPercentage = Math.min(100, Math.round((totalSalesRevenue / monthlyTarget) * 100));

  // Conversion rate (closed won clients vs total clients for active day or active month cycle)
  const isCurrentSelectedMonth = isCurrentMonth(selectedMonth);
  const isFirstDayOfActiveMonth = !isDayFilter && isCurrentSelectedMonth && ecuadorTime.day === 1;
  const activeMonthWins = monthLogs.filter(
    (l) => (l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada') && l.amount > 0
  );

  const wonClientIdsInMonth = isDayFilter
    ? new Set(activeMonthWins.map((l) => l.clientId))
    : (isCurrentSelectedMonth && simulationMode === 'sim_first_of_month')
      ? new Set<string>()
      : isFirstDayOfActiveMonth
        ? new Set(activeMonthWins.filter((l) => l.date === ecuadorTime.dateStr).map((l) => l.clientId))
        : new Set(activeMonthWins.map((l) => l.clientId));

  const wonClientsCount = wonClientIdsInMonth.size;
  const conversionRate = filteredClients.length > 0
    ? Math.round((wonClientsCount / filteredClients.length) * 100)
    : 0;

  // Real-time Workday Velocity Pacing Calculation (08:30 to 17:00, 8.5 total workday hours)
  const WORKDAY_START_HOUR = 8.5;  // 08:30 AM
  const WORKDAY_END_HOUR = 17.0;   // 17:00 PM
  const TOTAL_WORKDAY_HOURS = 8.5;

  const now = new Date();
  const currentDecimalHour = now.getHours() + now.getMinutes() / 60;
  const currentDayOfWeek = now.getDay(); // 0 is Sunday, 6 is Saturday
  const isWeekend = currentDayOfWeek === 0 || currentDayOfWeek === 6;

  const todayDateStr = ecuadorTime.dateStr;

  let currentWorkdayElapsedHours: number;
  let workdayStatusText: string;

  if (isDayFilter && selectedDate) {
    if (selectedDate === todayDateStr) {
      if (!ecuadorTime.isWorkday) {
        currentWorkdayElapsedHours = TOTAL_WORKDAY_HOURS;
        workdayStatusText = ecuadorTime.isHoliday ? 'Feriado Ecuador' : 'Fin de semana (Lun - Vie)';
      } else if (currentDecimalHour <= WORKDAY_START_HOUR) {
        currentWorkdayElapsedHours = 1.0;
        workdayStatusText = 'Inicio de turno (08:30, Lun - Vie)';
      } else if (currentDecimalHour >= WORKDAY_END_HOUR) {
        currentWorkdayElapsedHours = TOTAL_WORKDAY_HOURS;
        workdayStatusText = 'Jornada completada (8.5h)';
      } else {
        currentWorkdayElapsedHours = Math.max(0.5, currentDecimalHour - WORKDAY_START_HOUR);
        workdayStatusText = `${currentWorkdayElapsedHours.toFixed(1)}h transcurridas hoy`;
      }
    } else {
      const refDt = getEcuadorDateTimeForDateStr(selectedDate, ecuadorTime);
      currentWorkdayElapsedHours = TOTAL_WORKDAY_HOURS;
      workdayStatusText = refDt.isWorkday
        ? `Jornada ${selectedDate} (8.5h)`
        : refDt.isHoliday
          ? `Feriado (${selectedDate})`
          : `Fin de semana (${selectedDate})`;
    }
  } else if (isCurrentSelectedMonth) {
    if (isWeekend) {
      // Weekend: evaluate against standard 8.5h workday and show Monday-Friday note
      currentWorkdayElapsedHours = TOTAL_WORKDAY_HOURS;
      workdayStatusText = 'Fin de semana (Días hábiles: Lun - Vie)';
    } else if (currentDecimalHour <= WORKDAY_START_HOUR) {
      currentWorkdayElapsedHours = 1.0;
      workdayStatusText = 'Inicio de turno (08:30, Lun - Vie)';
    } else if (currentDecimalHour >= WORKDAY_END_HOUR) {
      currentWorkdayElapsedHours = TOTAL_WORKDAY_HOURS;
      workdayStatusText = 'Jornada completada (8.5h)';
    } else {
      currentWorkdayElapsedHours = Math.max(0.5, currentDecimalHour - WORKDAY_START_HOUR);
      workdayStatusText = `${currentWorkdayElapsedHours.toFixed(1)}h transcurridas hoy`;
    }
  } else if (selectedMonth === 'all') {
    const uniqueMonths = new Set(
      monthLogs.map((l) => (l.date && l.date.length >= 7 ? l.date.substring(0, 7) : '')).filter(Boolean)
    );
    const totalWorkingDays = Math.max(
      1,
      Array.from(uniqueMonths).reduce((sum, m) => sum + getWorkingDaysInMonth(m), 0) || 22
    );
    currentWorkdayElapsedHours = totalWorkingDays * TOTAL_WORKDAY_HOURS;
    workdayStatusText = `Histórico global (${totalWorkingDays} d. hábiles)`;
  } else {
    const monthWorkingDays = getWorkingDaysInMonth(selectedMonth);
    currentWorkdayElapsedHours = monthWorkingDays * TOTAL_WORKDAY_HOURS;
    workdayStatusText = `Mes cerrado (${monthWorkingDays} d. hábiles)`;
  }

  // Sales count for velocity: selectedDate's deals if day filter is active; else today's closed sales ONLY in current month
  const todayClosedSales = isCurrentSelectedMonth
    ? closedWonLogs.filter((l) => l.date === todayDateStr)
    : [];
  const salesCountForVelocity = isDayFilter
    ? totalDealsCount
    : isCurrentSelectedMonth && todayClosedSales.length > 0
      ? todayClosedSales.length
      : totalDealsCount;

  const salesVelocityPerHour = salesCountForVelocity / currentWorkdayElapsedHours;
  const formattedSalesVelocity = salesVelocityPerHour.toFixed(2);

  // Daily production and approvals grouped by client / aseguradora (memoized to eliminate sorting lag)
  const clientProductionList = useMemo(() => {
    const map = new Map<string, {
      clientId: string;
      clientName: string;
      company: string;
      totalAmount: number;
      activityCount: number;
      sellerId: SellerId;
      photo: string;
      lastDate: string;
      logs: DailyProductionLog[];
    }>();

    // Populate from clients so all relevant aseguradoras are available in the table
    filteredClients.forEach((c) => {
      map.set(c.id, {
        clientId: c.id,
        clientName: c.name,
        company: c.company,
        totalAmount: 0,
        activityCount: 0,
        sellerId: c.assignedSellerId || 'jorge',
        photo: c.photo || resolveClientPhoto(c),
        lastDate: c.lastInteractionDate || 'Sin registro',
        logs: [],
      });
    });

    // Group monthLogs and populate approvals
    monthLogs.forEach((l) => {
      const existing = map.get(l.clientId) || {
        clientId: l.clientId,
        clientName: l.clientName,
        company: l.clientCompany,
        totalAmount: 0,
        activityCount: 0,
        sellerId: l.sellerId,
        photo: resolveClientPhoto({ name: l.clientName, company: l.clientCompany }),
        lastDate: l.date,
        logs: [],
      };
      existing.totalAmount += l.amount;
      existing.activityCount += 1;
      existing.logs.push(l);
      if (l.date && (existing.lastDate === 'Sin registro' || l.date > existing.lastDate)) {
        existing.lastDate = l.date;
      }
      map.set(l.clientId, existing);
    });

    return Array.from(map.values()).sort((a, b) => {
      if (b.totalAmount !== a.totalAmount) {
        return b.totalAmount - a.totalAmount;
      }
      if (b.activityCount !== a.activityCount) {
        return b.activityCount - a.activityCount;
      }
      return a.company.localeCompare(b.company);
    });
  }, [filteredClients, monthLogs]);

  const toggleExpandClient = (clientId: string) => {
    setExpandedClientIds((prev) => {
      const next = new Set(prev);
      if (next.has(clientId)) {
        next.delete(clientId);
      } else {
        next.add(clientId);
      }
      return next;
    });
  };

  const toggleExpandAllClients = () => {
    if (expandedClientIds.size === clientProductionList.length) {
      setExpandedClientIds(new Set());
    } else {
      setExpandedClientIds(new Set(clientProductionList.map((cp) => cp.clientId)));
    }
  };

  return (
    <div className="space-y-6">

      {/* SECCIÓN UNIFICADA: CONTROL DE CIERRE 17:00 & DESEMPEÑO POR VENDEDOR */}
      <UnifiedClosingControlSection
        sellers={sellers}
        companySellers={companySellers}
        logs={logs}
        selectedMonth={selectedMonth}
        selectedDate={selectedDate}
        selectedSellerId={selectedSellerId}
        todayDateStr={todayDateStr}
        ecuadorTime={ecuadorTime}
        isWeekend={isWeekend}
        currentWorkdayElapsedHours={currentWorkdayElapsedHours}
        expandedSellerRecords={expandedSellerRecords}
        setExpandedSellerRecords={setExpandedSellerRecords}
        onSelectSeller={onSelectSeller}
        onOpenLogModal={onOpenLogModal}
        onOpenAlertModal={onOpenAlertModal}
        onOpenAvatarModal={onOpenAvatarModal}
        onNavigateToGoals={onNavigateToGoals}
        onTriggerSimulation={onTriggerSimulation}
        onSendWhatsAppAlert={handleSendWhatsAppAlert}
        onSimulateAlert={handleSimulateAlert}
        onDeleteApproval={onDeleteApproval}
      />

      {/* Top Filter and View Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            {selectedSellerId === 'all' 
              ? 'Panel de Rendimiento General' 
              : `Métricas Individuales: ${sellers.find((s) => s.id === selectedSellerId)?.name}`}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {selectedDate
              ? `Mostrando exclusivamente ventas y actividad registradas el ${formatDateSpanish(selectedDate)} (${selectedDate}).`
              : 'Monitoreo en tiempo real de aprobaciones, cuotas, conversión y producción por cliente.'}
          </p>
        </div>

        {/* Rep Selector Buttons (Interactive Segmented Control) */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start max-w-full overflow-x-auto flex-wrap sm:flex-nowrap">
          <button
            onClick={() => onSelectSeller('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              selectedSellerId === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {selectedCompany === 'all' ? 'Todo el Equipo (3)' : `Equipo ${selectedCompany} (${companySellers.length})`}
          </button>
          {companySellers.map((s) => (
            <button
              key={s.id}
              onClick={() => onSelectSeller(s.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 ${
                selectedSellerId === s.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{s.name.split(' ')[0]}</span>
              <span className="text-3xs opacity-75">({s.dealerCompany.slice(0, 3)})</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main KPI Grid: Rendimiento 100% instantáneo sin parpadeo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 sm:gap-5">
        
        {/* KPI 1: Ventas Totales */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:-translate-y-1 transition-all cursor-default flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Ventas Totales</span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <DollarSign className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-extrabold text-emerald-700 font-mono tabular-nums leading-tight">
                ${totalSalesRevenue.toLocaleString('es-ES')}
              </span>
              <span className="text-xs font-bold text-slate-400 font-sans">USD</span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100">
            <div className="text-xs text-slate-500 flex items-center justify-between">
              <span>Meta: ${monthlyTarget.toLocaleString('es-ES')}</span>
              <span className="font-bold text-emerald-600 font-mono">{targetPercentage}%</span>
            </div>
            <div className="mt-2 w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
              <div 
                className="bg-emerald-500 h-1.5 rounded-full transition-all duration-500" 
                style={{ width: `${Math.min(100, targetPercentage)}%` }} 
              />
            </div>
          </div>
        </div>

        {/* KPI 2: Objetivo Mensual General */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:-translate-y-1 transition-all cursor-default flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {selectedSellerId === 'all' ? 'Objetivo Mensual' : 'Objetivo Asesor'}
              </span>
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Target className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums leading-tight">
                ${monthlyTarget.toLocaleString('es-ES')}
              </span>
              <span className="text-xs font-bold text-slate-400 font-sans">USD</span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100">
            <div className="text-xs text-slate-500 flex items-center justify-between">
              <span className="truncate pr-1">
                {selectedSellerId === 'all' ? 'Cuota equipo (3 asesores)' : 'Cuota comercial fijada'}
              </span>
              <span className="text-indigo-600 font-bold font-mono shrink-0">100% Meta</span>
            </div>
            <div className="mt-2 w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
              <div 
                className="bg-indigo-500 h-1.5 rounded-full" 
                style={{ width: `${Math.min(100, targetPercentage)}%` }} 
              />
            </div>
          </div>
        </div>

        {/* KPI 3: Sales Velocity */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs ring-1 ring-amber-500/10 hover:shadow-md hover:-translate-y-1 transition-all cursor-default flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Velocidad Ventas</span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
                <Zap className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums leading-tight">
                {formattedSalesVelocity}
              </span>
              <span className="text-xs font-semibold text-slate-500 font-sans">
                ops / hr
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100">
            <div className="text-xs text-slate-500 flex items-center justify-between">
              <span className="truncate pr-1" title={`Cálculo basado en jornada laboral 08:30 - 17:00 (${workdayStatusText})`}>
                {salesCountForVelocity} {salesCountForVelocity === 1 ? 'venta' : 'ventas'} · {workdayStatusText}
              </span>
              <span className="font-bold text-amber-600 font-mono shrink-0">
                {salesVelocityPerHour >= 0.8 ? '⚡ Alto' : salesVelocityPerHour > 0 ? 'Activo' : '0.00'}
              </span>
            </div>
            <div className="mt-2 w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
              <div 
                className="bg-amber-500 h-1.5 rounded-full transition-all duration-500" 
                style={{ width: `${Math.min(100, Math.max(8, Math.round((salesVelocityPerHour / 1.0) * 100)))}%` }} 
              />
            </div>
          </div>
        </div>

        {/* KPI 4: Ticket Promedio */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:-translate-y-1 transition-all cursor-default flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Ticket Promedio</span>
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <Award className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums leading-tight">
                ${averageTicket.toLocaleString('es-ES')}
              </span>
              <span className="text-xs font-bold text-slate-400 font-sans">USD</span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100">
            <div className="text-xs text-slate-500 flex items-center justify-between">
              <span>{totalDealsCount} operaciones</span>
              <span className="text-slate-600 font-mono font-bold">B2B</span>
            </div>
            <div className="mt-2 w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
              <div 
                className="bg-blue-500 h-1.5 rounded-full" 
                style={{ width: '80%' }} 
              />
            </div>
          </div>
        </div>

        {/* KPI 5: Conversión de Cartera */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:-translate-y-1 transition-all cursor-default flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Conversión</span>
              <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                <Percent className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums leading-tight">
                {conversionRate}%
              </span>
              <span className="text-xs font-bold text-slate-400 font-sans">ratio</span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100">
            <div className="text-xs text-slate-500 flex items-center justify-between">
              <span className="truncate pr-1">{wonClientsCount} ganados / {filteredClients.length} cuentas</span>
              <span className="text-purple-600 font-bold shrink-0">
                {isCurrentSelectedMonth && (isFirstDayOfActiveMonth || simulationMode === 'sim_first_of_month') && wonClientsCount === 0
                  ? 'Encerado 1º de Mes (0%)'
                  : wonClientsCount === 0
                    ? '0% Efectividad'
                    : 'Efectividad'}
              </span>
            </div>
            <div className="mt-2 w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
              <div 
                className="bg-purple-500 h-1.5 rounded-full" 
                style={{ width: `${Math.min(100, conversionRate)}%` }} 
              />
            </div>
          </div>
        </div>

      </div>

      {/* Visualización Dual: Velocímetro de Avance vs Objetivo + Evolución de Ventas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        <div className="lg:col-span-1 h-full">
          <SalesSpeedometer
            currentSales={totalSalesRevenue}
            targetSales={monthlyTarget}
            sellerName={selectedSellerId === 'all' ? undefined : sellers.find((s) => s.id === selectedSellerId)?.name}
          />
        </div>
        <div className="lg:col-span-2 h-full">
          <SalesEvolutionChart
            logs={logs}
            sellers={sellers}
            selectedSellerId={selectedSellerId}
            selectedMonth={selectedMonth}
            selectedDate={selectedDate}
            simulatedDay={isCurrentSelectedMonth ? (simulationMode === 'sim_first_of_month' ? 1 : ecuadorTime.day) : undefined}
          />
        </div>
      </div>

      {/* Gráficos Analíticos Secundarios (Cargados asíncronamente para máxima velocidad de inicio) */}
      <React.Suspense fallback={
        <div className="w-full h-72 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col items-center justify-center space-y-3 shadow-xs">
          <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-xs font-semibold text-slate-500">Cargando gráficos analíticos...</span>
        </div>
      }>
        <DailySalesTrendLineChart
          logs={logs}
          sellers={sellers}
          selectedSellerId={selectedSellerId}
          selectedCompany={selectedCompany}
          selectedMonth={selectedMonth}
          selectedDate={selectedDate}
          onSelectMonth={onSelectMonth}
          onSelectSeller={onSelectSeller}
        />

        <SellerMarketSharePieChart
          sellers={sellers}
          logs={logs}
          selectedMonth={selectedMonth}
          selectedDate={selectedDate}
          selectedCompany={selectedCompany}
          selectedSellerId={selectedSellerId}
          onSelectSeller={onSelectSeller}
        />

        <ClientMarketShareChart
          clients={clients}
          logs={logs}
          sellers={sellers}
          selectedMonth={selectedMonth}
          selectedDate={selectedDate}
          selectedCompany={selectedCompany}
          selectedSellerId={selectedSellerId}
        />
      </React.Suspense>


      {/* Production & Approvals by Client Section */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Producción Diaria y Aprobación Acumulada por Cliente
            </h2>
            <p className="text-xs text-slate-500">
              Volumen generado y aprobaciones registradas con cada aseguradora / cuenta comercial.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={toggleExpandAllClients}
              className="text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1"
            >
              <span>{expandedClientIds.size === clientProductionList.length ? 'Colapsar Todas' : 'Desplegar Todas'}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${expandedClientIds.size === clientProductionList.length ? 'rotate-180' : ''}`} />
            </button>
            <button
              onClick={() => onOpenLogModal(selectedSellerId === 'all' ? undefined : selectedSellerId)}
              className="text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              + Registrar Producción de Cliente
            </button>
          </div>
        </div>

        {clientProductionList.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            No se encontraron registros de producción para el vendedor seleccionado.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-semibold bg-slate-50/70">
                  <th className="py-2.5 px-3">Empresa / Aseguradora</th>
                  <th className="py-2.5 px-3">Vendedor Responsable</th>
                  <th className="py-2.5 px-3 text-center">Aprobaciones</th>
                  <th className="py-2.5 px-3 text-right">Venta Aprobada</th>
                  <th className="py-2.5 px-3 text-right">Último Registro</th>
                  <th className="py-2.5 px-3 text-center">Desplegar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clientProductionList.map((cp, idx) => {
                  const seller = sellers.find((s) => s.id === cp.sellerId);
                  const isExpanded = expandedClientIds.has(cp.clientId);

                  return (
                    <React.Fragment key={cp.clientId || idx}>
                      <tr 
                        onClick={() => toggleExpandClient(cp.clientId)}
                        className={`hover:bg-slate-50/80 transition-colors cursor-pointer ${isExpanded ? 'bg-indigo-50/30' : ''}`}
                      >
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-7 rounded bg-white border border-slate-200 p-0.5 flex items-center justify-center shrink-0 shadow-2xs">
                              <img
                                src={cp.photo || resolveClientPhoto({ name: cp.clientName, company: cp.company })}
                                alt={cp.company}
                                className="max-w-full max-h-full object-contain"
                                onError={(e) => {
                                  (e.target as HTMLElement).style.display = 'none';
                                }}
                              />
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                                <span>{cp.company}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-medium text-slate-700">
                            {seller?.name || cp.sellerId}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="font-mono text-slate-800 font-bold bg-slate-100 px-2 py-0.5 rounded-full">
                            {cp.activityCount} aprobaciones
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span className={`font-mono font-bold text-sm ${cp.totalAmount > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                            ${cp.totalAmount.toLocaleString('es-ES')} USD
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-slate-500">
                          {cp.lastDate}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleExpandClient(cp.clientId);
                            }}
                            className="inline-flex items-center gap-1 text-2xs font-bold text-indigo-600 hover:text-indigo-800 px-2.5 py-1 rounded bg-indigo-50 hover:bg-indigo-100 transition-colors cursor-pointer"
                          >
                            <span>{isExpanded ? 'Ocultar' : 'Desplegar'}</span>
                            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                          </button>
                        </td>
                      </tr>

                      {/* DESPLIEGUE DE LAS APROBACIONES REGISTRADAS EN ESTA ASEGURADORA */}
                      {isExpanded && (
                        <tr className="bg-slate-50/70">
                          <td colSpan={6} className="p-3 sm:p-4 border-b border-indigo-100">
                            <div className="bg-white rounded-xl border border-indigo-100 p-4 shadow-2xs space-y-3">
                              
                              {/* Header del despliegue */}
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                                <div className="flex items-center gap-2">
                                  <ShieldCheck className="w-4 h-4 text-indigo-600" />
                                  <span className="font-bold text-slate-900 text-xs">
                                    Aprobaciones registradas en {cp.company} ({selectedDate || formatMonthSpanish(selectedMonth)})
                                  </span>
                                  <span className="text-3xs bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full font-bold border border-indigo-200">
                                    {cp.logs.length} aprobación(es)
                                  </span>
                                </div>
                                <div className="flex items-center gap-3">
                                  <div className="text-xs font-mono font-bold text-emerald-700">
                                    Total Aprobado: ${cp.totalAmount.toLocaleString('es-ES')} USD
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenLogModal(cp.sellerId, cp.clientId);
                                    }}
                                    className="px-2.5 py-1 text-2xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-md transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                                  >
                                    <span>+ Registrar Aprobación</span>
                                  </button>
                                </div>
                              </div>

                              {/* Tabla detallada de aprobaciones de la aseguradora */}
                              {cp.logs.length === 0 ? (
                                <div className="py-4 text-center text-slate-500 text-xs bg-slate-50/80 rounded-lg border border-dashed border-slate-200">
                                  <p className="font-medium">No hay aprobaciones registradas en este periodo para {cp.company}.</p>
                                  <button
                                    type="button"
                                    onClick={() => onOpenLogModal(cp.sellerId, cp.clientId)}
                                    className="mt-2 text-indigo-600 hover:text-indigo-800 font-bold text-2xs hover:underline cursor-pointer"
                                  >
                                    + Registrar primera cotización aprobada
                                  </button>
                                </div>
                              ) : (
                                <div className="overflow-x-auto">
                                  <table className="w-full text-left text-2xs">
                                    <thead>
                                        <tr className="text-slate-400 font-semibold border-b border-slate-100">
                                          <th className="py-2 px-2.5">Fecha y Hora</th>
                                          <th className="py-2 px-2.5">Asesor Responsable</th>
                                          <th className="py-2 px-2.5">Tipo / Producto</th>
                                          <th className="py-2 px-2.5 text-right">Monto Aprobado</th>
                                          <th className="py-2 px-2.5">Notas de la Aprobación</th>
                                          <th className="py-2 px-2.5 text-center">Estatus</th>
                                          {onDeleteApproval && <th className="py-2 px-2.5 text-center">Acción</th>}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {cp.logs.map((log) => {
                                        const logSeller = sellers.find((s) => s.id === log.sellerId);
                                        return (
                                          <tr key={log.id} className="hover:bg-slate-50/60">
                                            <td className="py-2.5 px-2.5 whitespace-nowrap font-mono text-slate-700 font-semibold">
                                              <span>{log.date}</span> <span className="text-slate-400">{log.time}</span>
                                            </td>
                                            <td className="py-2.5 px-2.5 whitespace-nowrap">
                                              <div className="flex items-center gap-1.5">
                                                {logSeller?.avatar && (
                                                  <img
                                                    src={logSeller.avatar}
                                                    alt={logSeller.name}
                                                    className="w-5 h-5 rounded-full object-cover border border-slate-200"
                                                  />
                                                )}
                                                <span className="font-bold text-slate-800">{logSeller?.name || log.sellerId}</span>
                                              </div>
                                            </td>
                                            <td className="py-2.5 px-2.5">
                                              <span className="font-semibold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                                                {log.productService || 'Cotización Aprobada'}
                                              </span>
                                            </td>
                                            <td className="py-2.5 px-2.5 text-right font-mono font-bold text-emerald-700 text-xs">
                                              ${log.amount.toLocaleString('es-ES')} USD
                                            </td>
                                            <td className="py-2.5 px-2.5 text-slate-600 max-w-xs">
                                              <span className="italic">{log.notes || 'Sin observaciones'}</span>
                                            </td>
                                            <td className="py-2.5 px-2.5 text-center">
                                              <span className="inline-flex items-center gap-1 text-3xs font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                                <Check className="w-3 h-3 text-emerald-600" />
                                                <span>Aprobada</span>
                                              </span>
                                            </td>
                                            {onDeleteApproval && (
                                              <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                                                <button
                                                  type="button"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    onDeleteApproval(log);
                                                  }}
                                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-3xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                                                  title="Eliminar aprobación (Solo supervisor)"
                                                >
                                                  <Trash2 className="w-3 h-3" />
                                                  <span>Eliminar</span>
                                                </button>
                                              </td>
                                            )}
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              )}

                            </div>
                          </td>
                        </tr>
                      )}

                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
});
