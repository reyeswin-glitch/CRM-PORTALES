import React, { useState, useEffect } from 'react';
import { 
  AlertTriangle,
  Calendar, 
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSpreadsheet, 
  FolderClock,
  RotateCcw,
  Search, 
  Trash2,
  XCircle 
} from 'lucide-react';
import { DailyProductionLog, Seller, Client, SellerId, CompanyFilter } from '../types';
import { 
  getRepStatusToday, 
  getEcuadorDateString, 
  getEcuadorDateTime,
  getEcuadorDateTimeForDateStr 
} from '../utils/whatsapp';
import { 
  formatMonthSpanish, 
  getCurrentMonthString, 
  getOffsetMonthString, 
  isCurrentMonth,
  getAvailableMonthsList 
} from '../utils/calendar';
import { MonthHistoryModal } from './MonthHistoryModal';

interface DailyProductionReportProps {
  logs: DailyProductionLog[];
  sellers: Seller[];
  clients: Client[];
  selectedCompany?: CompanyFilter;
  onSelectCompany?: (company: CompanyFilter) => void;
  selectedSellerId?: SellerId | 'all';
  onOpenLogModal: (sellerId?: string) => void;
  selectedMonth?: string;
  onSelectMonth?: (month: string) => void;
  selectedDate?: string | null;
  onSelectDate?: (date: string | null) => void;
  onNavigateToMetrics?: () => void;
  onDeleteApproval?: (log: DailyProductionLog) => void;
}

export const DailyProductionReport: React.FC<DailyProductionReportProps> = ({
  logs,
  sellers,
  clients,
  selectedCompany: propSelectedCompany = 'all',
  onSelectCompany,
  selectedSellerId: propSelectedSellerId = 'all',
  onOpenLogModal,
  selectedMonth: propSelectedMonth,
  onSelectMonth: propOnSelectMonth,
  selectedDate: propSelectedDate = null,
  onSelectDate: propOnSelectDate,
  onNavigateToMetrics,
  onDeleteApproval,
}) => {
  const today = getEcuadorDateString();
  const currentMonth = getCurrentMonthString();
  
  // Controlled or internal active month (defaults to current month)
  const [internalMonth, setInternalMonth] = useState<string>(propSelectedMonth || currentMonth);
  const activeMonth = propSelectedMonth !== undefined ? propSelectedMonth : internalMonth;

  // Month modal state
  const [isMonthModalOpen, setIsMonthModalOpen] = useState(false);

  // Date range, seller, client, and company filters
  const [dateFrom, setDateFrom] = useState<string>(propSelectedDate || '');
  const [dateTo, setDateTo] = useState<string>(propSelectedDate || '');
  const [selectedSeller, setSelectedSeller] = useState<SellerId | 'all'>(propSelectedSellerId);
  const [searchQuery, setSearchQuery] = useState('');
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [companyFilter, setCompanyFilter] = useState<CompanyFilter>(propSelectedCompany);
  const [expandedRepId, setExpandedRepId] = useState<string | null>(null);

  // Keep internal month, selected date, company, and seller in sync with top Header menu filters
  useEffect(() => {
    if (propSelectedMonth) {
      setInternalMonth(propSelectedMonth);
    }
    if (propSelectedDate) {
      setDateFrom(propSelectedDate);
      setDateTo(propSelectedDate);
    } else {
      setDateFrom('');
      setDateTo('');
    }
  }, [propSelectedMonth, propSelectedDate]);

  useEffect(() => {
    setCompanyFilter(propSelectedCompany);
  }, [propSelectedCompany]);

  useEffect(() => {
    setSelectedSeller(propSelectedSellerId);
  }, [propSelectedSellerId]);

  const handleSelectMonth = (monthKey: string, preserveDateFilter = false) => {
    setInternalMonth(monthKey);
    if (propOnSelectMonth) {
      propOnSelectMonth(monthKey);
    }
    if (!preserveDateFilter) {
      // When switching months manually, clear custom date range to show full month
      setDateFrom('');
      setDateTo('');
      if (propOnSelectDate) {
        propOnSelectDate(null);
      }
    }
  };

  const handlePrevMonth = () => {
    const prev = getOffsetMonthString(activeMonth === 'all' ? currentMonth : activeMonth, -1);
    handleSelectMonth(prev);
  };

  const handleNextMonth = () => {
    const next = getOffsetMonthString(activeMonth === 'all' ? currentMonth : activeMonth, 1);
    handleSelectMonth(next);
  };

  const availableMonths = getAvailableMonthsList(logs, currentMonth);

  const companySellers = sellers.filter((s) => {
    if (!companyFilter || companyFilter === 'all') return true;
    const co = s.dealerCompany || (s.id === 'rodolfo' ? 'Lanzoty' : 'Surmotor');
    return co === companyFilter;
  });
  const companySellerIds = new Set(companySellers.map((s) => s.id));

  const hasDateRange = Boolean(dateFrom || dateTo);
  const isSingleDaySelected = Boolean(dateFrom && dateTo && dateFrom === dateTo);
  const dateRangeLabel = dateFrom && dateTo
    ? (dateFrom === dateTo ? dateFrom : `${dateFrom} al ${dateTo}`)
    : dateFrom
      ? `Desde ${dateFrom}`
      : `Hasta ${dateTo}`;

  // Filter logs:
  // 1. If a Desde/Hasta range is set, filter by [dateFrom, dateTo]; otherwise filter by activeMonth (unless 'all')
  // 2. Company, Seller, Client, and Search filters
  const filteredLogs = logs.filter((log) => {
    if (hasDateRange) {
      if (dateFrom && (!log.date || log.date < dateFrom)) return false;
      if (dateTo && (!log.date || log.date > dateTo)) return false;
    } else if (activeMonth !== 'all' && (!log.date || !log.date.startsWith(activeMonth))) {
      return false;
    }
    if (companyFilter !== 'all' && !companySellerIds.has(log.sellerId)) return false;
    if (selectedSeller !== 'all' && log.sellerId !== selectedSeller) return false;
    if (clientFilter !== 'all' && log.clientId !== clientFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchClient = log.clientName.toLowerCase().includes(q);
      const matchCompany = log.clientCompany.toLowerCase().includes(q);
      const matchProduct = log.productService.toLowerCase().includes(q);
      const matchNotes = log.notes.toLowerCase().includes(q);
      if (!matchClient && !matchCompany && !matchProduct && !matchNotes) return false;
    }
    return true;
  });

  // Calculate totals
  // Note: On day 1 of a month, if there are 0 sales in that month, totalProductionRevenue starts cleanly at 0!
  const totalProductionRevenue = filteredLogs.reduce((sum, l) => sum + l.amount, 0);
  const totalClosedSalesCount = filteredLogs.filter(
    (l) => (l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada') && l.amount > 0
  ).length;
  const totalActivitiesCount = filteredLogs.length;

  // Group by client
  const uniqueClientsCount = new Set(filteredLogs.map((l) => l.clientId)).size;

  const isViewingCurrentMonth = isCurrentMonth(activeMonth);

  return (
    <div className="space-y-6 animate-fadeIn">

      {/* Persistent Historical Notification Banner when viewing previous months */}
      {!isViewingCurrentMonth && (
        <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-200/60 border border-amber-300 flex items-center justify-center text-amber-800 shrink-0">
              <FolderClock className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-amber-900 text-sm flex items-center gap-2">
                <span>Modo Archivo Histórico: {formatMonthSpanish(activeMonth)}</span>
                <span className="px-2 py-0.5 rounded-full text-3xs font-extrabold bg-amber-200 text-amber-900 border border-amber-300">
                  {filteredLogs.length} Registros Guardados
                </span>
              </div>
              <p className="text-amber-800/90 mt-0.5">
                Estás consultando el historial cerrado de {formatMonthSpanish(activeMonth)}. Los contadores del mes en curso están en cero para el ciclo actual.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
            <button
              onClick={() => setIsMonthModalOpen(true)}
              className="px-3 py-1.5 text-xs font-semibold bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 rounded-lg transition-colors flex items-center gap-1 shadow-2xs cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Cambiar Mes</span>
            </button>
            <button
              onClick={() => handleSelectMonth(currentMonth)}
              className="px-3 py-1.5 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-lg transition-colors flex items-center gap-1 shadow-2xs cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Volver a Mes Actual ({formatMonthSpanish(currentMonth)})</span>
            </button>
          </div>
        </div>
      )}


      {/* Compact Single-Row Filter Bar */}
      <div className="bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-xs flex flex-wrap lg:flex-nowrap items-center gap-1.5 overflow-x-auto">
        
        {/* Quick Month Switcher */}
        <div className="flex items-center rounded-lg border border-slate-300 bg-slate-50 px-0.5 py-0.5 shrink-0">
          <button
            onClick={handlePrevMonth}
            title="Mes anterior"
            className="p-1 text-slate-600 hover:text-slate-900 hover:bg-white rounded transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <select
            value={activeMonth}
            onChange={(e) => handleSelectMonth(e.target.value)}
            className="text-[11px] bg-transparent border-0 px-1.5 py-0.5 font-bold text-slate-800 focus:outline-hidden cursor-pointer max-w-[145px] truncate"
          >
            <option value={currentMonth}>
              {formatMonthSpanish(currentMonth)} (Actual)
            </option>
            <optgroup label="Histórico de Meses Pasados">
              {availableMonths
                .filter((m) => m !== currentMonth)
                .map((m) => (
                  <option key={m} value={m}>
                    {formatMonthSpanish(m)} (Histórico)
                  </option>
                ))}
            </optgroup>
            <option value="all">Todos los Meses</option>
          </select>

          <button
            onClick={handleNextMonth}
            title="Mes siguiente"
            className="p-1 text-slate-600 hover:text-slate-900 hover:bg-white rounded transition-colors cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Desde Calendar Input */}
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[11px] font-medium text-slate-500">Desde:</span>
          <input
            type="date"
            title="Fecha desde"
            value={dateFrom}
            onChange={(e) => {
              const nextFrom = e.target.value;
              setDateFrom(nextFrom);
              if (nextFrom && dateTo && nextFrom > dateTo) {
                setDateTo(nextFrom);
              }
            }}
            className="text-[11px] bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 font-mono text-slate-700 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden cursor-pointer w-[124px]"
          />
        </div>

        {/* Hasta Calendar Input */}
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[11px] font-medium text-slate-500">Hasta:</span>
          <input
            type="date"
            title="Fecha hasta"
            value={dateTo}
            onChange={(e) => {
              const nextTo = e.target.value;
              setDateTo(nextTo);
              if (nextTo && dateFrom && nextTo < dateFrom) {
                setDateFrom(nextTo);
              }
            }}
            className="text-[11px] bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 font-mono text-slate-700 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden cursor-pointer w-[124px]"
          />
          {hasDateRange && (
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
                if (propOnSelectDate) {
                  propOnSelectDate(null);
                }
              }}
              title="Limpiar rango de fechas"
              className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Vendedor Filter */}
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[11px] font-medium text-slate-500">Vendedor:</span>
          <select
            value={selectedSeller}
            onChange={(e) => setSelectedSeller(e.target.value as SellerId | 'all')}
            className="text-[11px] bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden cursor-pointer max-w-[125px] truncate"
          >
            <option value="all">Todos</option>
            {companySellers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {/* Clientes Filter */}
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[11px] font-medium text-slate-500">Clientes:</span>
          <select
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            className="text-[11px] bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden cursor-pointer max-w-[125px] truncate"
          >
            <option value="all">Todos</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.company || c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Empresa Filter */}
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[11px] font-medium text-slate-500">Empresa:</span>
          <select
            value={companyFilter}
            onChange={(e) => {
              const nextCompany = e.target.value as CompanyFilter;
              setCompanyFilter(nextCompany);
              setSelectedSeller('all');
              if (onSelectCompany) {
                onSelectCompany(nextCompany);
              }
            }}
            className="text-[11px] bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden cursor-pointer max-w-[100px]"
          >
            <option value="all">Todas</option>
            <option value="Surmotor">Surmotor</option>
            <option value="Lanzoty">Lanzoty</option>
          </select>
        </div>

        {/* Search Input */}
        <div className="relative flex-1 min-w-[140px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-7 pr-2.5 py-1 text-[11px] bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
          />
        </div>
      </div>

      {/* Status de Cierre por Asesor (17:01 Cero Ventas / 00:01 Pendiente / Feriados Ecuador Excluidos) */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-600" />
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Estatus Oficial de Cumplimiento por Vendedor ({hasDateRange ? dateRangeLabel : (isViewingCurrentMonth ? today : activeMonth)})
            </h2>
          </div>
          <span className="text-3xs text-slate-500 font-medium bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200">
            ⏰ 17:01: &quot;Cero ventas&quot; · 00:01: &quot;Pendiente&quot; · Feriados y fines de semana no se toman en cuenta
          </span>
        </div>

        <div className={`grid grid-cols-1 ${companySellers.length === 1 || selectedSeller !== 'all' ? 'md:grid-cols-1 max-w-md' : companySellers.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'} gap-3`}>
          {companySellers
            .filter((s) => selectedSeller === 'all' || s.id === selectedSeller)
            .map((seller) => {
            const isPeriodRangeView = (!hasDateRange && !isViewingCurrentMonth) || (hasDateRange && !isSingleDaySelected);
            const effectiveDate = isSingleDaySelected ? dateFrom : (isViewingCurrentMonth ? today : `${activeMonth}-01`);

            // Compute total monthly/range production for this seller
            const sellerMonthLogs = logs.filter(
              (l) =>
                l.sellerId === seller.id &&
                (hasDateRange
                  ? ((!dateFrom || (l.date && l.date >= dateFrom)) && (!dateTo || (l.date && l.date <= dateTo)))
                  : (activeMonth === 'all' || (l.date && l.date.startsWith(activeMonth)))) &&
                (clientFilter === 'all' || l.clientId === clientFilter)
            );
            const sellerMonthClosedLogs = sellerMonthLogs
              .filter((l) => (l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada') && l.amount > 0)
              .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
            const sellerMonthRevenue = sellerMonthClosedLogs.reduce((sum, l) => sum + l.amount, 0);

            const repStatus = isPeriodRangeView
              ? null
              : getRepStatusToday(
                  seller,
                  logs,
                  effectiveDate,
                  getEcuadorDateTimeForDateStr(effectiveDate, getEcuadorDateTime())
                );

            // Determine visual badge colors according to live day status or closed historical month/range
            let badgeBg = 'bg-amber-50 border-amber-200 text-amber-800';
            let badgeIcon = <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />;
            if (isPeriodRangeView) {
              badgeBg = sellerMonthClosedLogs.length > 0
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-slate-100 border-slate-200 text-slate-600';
              badgeIcon = <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />;
            } else if (repStatus?.statusKey === 'al_dia') {
              badgeBg = 'bg-emerald-50 border-emerald-200 text-emerald-800';
              badgeIcon = <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />;
            } else if (repStatus?.statusKey === 'cero_ventas') {
              badgeBg = 'bg-rose-50 border-rose-200 text-rose-800';
              badgeIcon = <XCircle className="w-3.5 h-3.5 text-rose-600" />;
            } else if (repStatus?.statusKey === 'no_laborable') {
              badgeBg = 'bg-slate-100 border-slate-200 text-slate-600';
              badgeIcon = <Calendar className="w-3.5 h-3.5 text-slate-500" />;
            }

            const isUpToDate = isPeriodRangeView
              ? sellerMonthClosedLogs.length > 0
              : repStatus?.statusKey === 'al_dia';
            const isRepExpanded = expandedRepId === seller.id;
            const sellerApprovalsToday = isPeriodRangeView
              ? sellerMonthClosedLogs
              : (repStatus?.logsToday || logs.filter((l) => l.sellerId === seller.id && l.date === effectiveDate));
            const expandableHeaderTotal = isPeriodRangeView
              ? sellerMonthRevenue
              : (repStatus?.totalSalesToday || 0);

            return (
              <div 
                key={seller.id}
                className={`p-3.5 rounded-xl border flex flex-col gap-2.5 ${badgeBg} transition-all`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={seller.avatar}
                      alt={seller.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-lg object-cover border border-white shadow-2xs shrink-0"
                      onLoad={(e) => {
                        (e.target as HTMLElement).style.display = '';
                      }}
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                        <span>{seller.name}</span>
                        <span className="text-3xs font-semibold px-1 py-0.2 rounded bg-white/70 border border-slate-200">
                          {seller.dealerCompany}
                        </span>
                      </div>
                      <div className="text-3xs text-slate-600 font-mono">
                        Ventas {hasDateRange ? (isSingleDaySelected ? dateFrom : 'rango') : formatMonthSpanish(activeMonth)}: ${(isSingleDaySelected ? (repStatus?.totalSalesToday || 0) : sellerMonthRevenue).toLocaleString('es-ES')} USD
                      </div>
                    </div>
                  </div>

                  {/* Status badge: cuando está Al día o tiene cierres en el periodo permite desplegar */}
                  {isUpToDate ? (
                    <button
                      type="button"
                      onClick={() => setExpandedRepId(isRepExpanded ? null : seller.id)}
                      className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-2xs transition-all hover:scale-105 cursor-pointer"
                      title={isPeriodRangeView ? `Clic para ver cierres (${hasDateRange ? dateRangeLabel : formatMonthSpanish(activeMonth)})` : 'Estatus Al Día: Clic para desplegar las aprobaciones del día'}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isPeriodRangeView ? `${sellerMonthClosedLogs.length} cierres` : 'Al día'}</span>
                      <span className="text-3xs bg-emerald-700/90 px-1 py-0.2 rounded font-normal">Desplegar</span>
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isRepExpanded ? 'rotate-180' : ''}`} />
                    </button>
                  ) : (
                    <div className="shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white font-bold text-xs shadow-2xs border">
                      {badgeIcon}
                      <span>{isPeriodRangeView ? 'Sin cierres' : repStatus?.statusLabel}</span>
                    </div>
                  )}
                </div>

                {/* Despliegue de aprobaciones del asesor */}
                {isUpToDate && isRepExpanded && (
                  <div className="mt-1 pt-2 border-t border-emerald-200 text-xs space-y-1.5 bg-white/95 p-3 rounded-lg border shadow-xs animate-fadeIn">
                    <div className="text-3xs font-bold text-emerald-950 uppercase tracking-wider flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>
                          {isPeriodRangeView
                            ? `Aprobaciones (${hasDateRange ? dateRangeLabel : formatMonthSpanish(activeMonth)})`
                            : `Aprobaciones (${effectiveDate})`}
                        </span>
                      </span>
                      <span className="font-mono text-emerald-700 font-bold text-xs bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        ${expandableHeaderTotal.toLocaleString('es-ES')} USD
                      </span>
                    </div>

                    {sellerApprovalsToday.length === 0 ? (
                      <p className="text-3xs text-slate-400 italic py-1">Sin registros para este periodo.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {sellerApprovalsToday.map((log) => (
                          <div key={log.id} className="p-2 bg-slate-50 rounded-lg border border-slate-200 text-2xs flex items-center justify-between gap-1.5 hover:bg-slate-100/80 transition-colors">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-slate-500 font-bold bg-white px-1.5 py-0.2 rounded border border-slate-200">
                                  {isPeriodRangeView ? `${log.date} · ${log.time}` : log.time}
                                </span>
                                <span className="font-bold text-slate-900">{log.clientCompany || log.clientName}</span>
                              </div>
                              {log.notes && (
                                <p className="text-3xs text-slate-500 italic mt-0.5 truncate">{log.notes}</p>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                +${log.amount.toLocaleString('es-ES')} USD
                              </span>
                              {onDeleteApproval && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteApproval(log)}
                                  className="p-1 rounded-md text-rose-600 hover:text-rose-800 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer"
                                  title="Eliminar aprobación (Solo supervisor)"
                                  aria-label="Eliminar aprobación"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Summary KPI Strip: Displays $0.00 cleanly if 0 sales in the selected month! */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex flex-col justify-between">
          <span className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider block">
            Facturado ({hasDateRange ? dateRangeLabel : formatMonthSpanish(activeMonth)})
          </span>
          <div className="text-lg sm:text-xl font-extrabold text-slate-900 font-mono tabular-nums mt-1">
            ${totalProductionRevenue.toLocaleString('es-ES')} <span className="text-xs font-sans font-normal text-slate-400">USD</span>
          </div>
        </div>
        <div className="flex flex-col justify-between">
          <span className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider block">
            Cierres Ganados
          </span>
          <div className="text-lg sm:text-xl font-extrabold text-emerald-600 font-mono tabular-nums mt-1">
            {totalClosedSalesCount} <span className="text-xs font-sans font-normal text-slate-500">ventas</span>
          </div>
        </div>
        <div className="flex flex-col justify-between">
          <span className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider block">
            Actividades
          </span>
          <div className="text-lg sm:text-xl font-extrabold text-slate-900 font-mono tabular-nums mt-1">
            {totalActivitiesCount} <span className="text-xs font-sans font-normal text-slate-500">registros</span>
          </div>
        </div>
        <div className="flex flex-col justify-between">
          <span className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider block">
            Cuentas Impactadas
          </span>
          <div className="text-lg sm:text-xl font-extrabold text-indigo-600 font-mono tabular-nums mt-1">
            {uniqueClientsCount} <span className="text-xs font-sans font-normal text-slate-500">clientes</span>
          </div>
        </div>
      </div>

      {/* Production Logs Ledger Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {filteredLogs.length === 0 ? (
          <div className="p-12 text-center">
            <FileSpreadsheet className="w-9 h-9 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-800">
              No hay actividades registradas en {hasDateRange ? dateRangeLabel : formatMonthSpanish(activeMonth)} ($0.00 USD)
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              El reporte se pone en cero el 1ro de cada mes para el nuevo ciclo. Los meses anteriores se conservan íntegros en el historial.
            </p>
            <div className="flex items-center justify-center gap-2 mt-4">
              <button
                onClick={() => onOpenLogModal()}
                className="px-3 py-1.5 text-xs font-bold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 cursor-pointer"
              >
                + Registrar Producción de Hoy
              </button>
              <button
                onClick={() => setIsMonthModalOpen(true)}
                className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                <span>Revisar Meses Anteriores</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="py-3 px-3">Hora / Fecha</th>
                  <th className="py-3 px-3">Vendedor</th>
                  <th className="py-3 px-3">Compañía Aseguradora</th>
                  <th className="py-3 px-3">Actividad / Producto</th>
                  <th className="py-3 px-3 text-right">Venta ($)</th>
                  <th className="py-3 px-3">Notas de Producción</th>
                  <th className="py-3 px-3">Estado de Registro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((log) => {
                  const seller = sellers.find((s) => s.id === log.sellerId);

                  return (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                      
                      {/* Date & Time */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-mono font-semibold text-slate-800">{log.time}</span>
                        <div className="text-2xs text-slate-400 font-mono">{log.date}</div>
                      </td>

                      {/* Rep */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <img
                            src={seller?.avatar}
                            alt={seller?.name}
                            referrerPolicy="no-referrer"
                            className="w-6 h-6 rounded-full object-cover border border-slate-200"
                          />
                          <span className="font-medium text-slate-800">
                            {seller?.name.split(' ')[0]}
                          </span>
                        </div>
                      </td>

                      {/* Client */}
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{log.clientCompany}</div>
                      </td>

                      {/* Activity & Product */}
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-800 capitalize">
                          {log.activityType.replace('_', ' ')}
                        </div>
                        {log.productService && (
                          <div className="text-2xs text-slate-500 truncate max-w-xs">
                            {log.productService}
                          </div>
                        )}
                      </td>

                      {/* Amount */}
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <span className={`font-mono font-bold ${log.amount > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                          {log.amount > 0 ? `$${log.amount.toLocaleString('es-ES')}` : '—'}
                        </span>
                      </td>

                      {/* Production Notes */}
                      <td className="py-3 px-3 max-w-xs">
                        <p className="text-slate-700 line-clamp-2 text-2xs leading-relaxed">
                          {log.notes}
                        </p>
                      </td>

                      {/* Status & Supervisor Delete */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-2xs px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200">
                            ✓ Guardado
                          </span>
                          {onDeleteApproval && (log.activityType === 'cotizacion_aprobada' || log.activityType === 'venta_cerrada') && (
                            <button
                              type="button"
                              onClick={() => onDeleteApproval(log)}
                              className="inline-flex items-center gap-1 text-2xs px-2 py-0.5 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold border border-rose-200 transition-colors cursor-pointer"
                              title="Eliminar aprobación (Solo supervisor)"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Eliminar</span>
                            </button>
                          )}
                        </div>
                      </td>

                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Month History Modal */}
      <MonthHistoryModal
        isOpen={isMonthModalOpen}
        onClose={() => setIsMonthModalOpen(false)}
        selectedMonth={activeMonth}
        onSelectMonth={(month, isDateFilter) => {
          handleSelectMonth(month, isDateFilter);
          if (!isDateFilter && onNavigateToMetrics) {
            onNavigateToMetrics();
          }
        }}
        logs={logs}
        sellers={sellers}
        onSelectDate={(date) => {
          setDateFrom(date);
          setDateTo(date);
          if (propOnSelectDate) {
            propOnSelectDate(date);
          }
        }}
      />

    </div>
  );
};
