import React, { useState, useMemo, useEffect } from 'react';
import { 
  Ban,
  Building2, 
  Calendar, 
  DollarSign, 
  Download, 
  Filter, 
  HelpCircle, 
  PlusCircle, 
  Search, 
  TrendingUp, 
  Trophy, 
  Users, 
  Zap,
  ArrowUpDown,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { Client, DailyProductionLog, Seller, SellerId, CompanyFilter } from '../types';
import { formatMonthSpanish, getCurrentMonthString, isCurrentMonth, shiftDateStr } from '../utils/calendar';
import { getEcuadorDateString } from '../utils/whatsapp';
import { isClientBlocked } from '../utils/clientBlock';

interface WeeklySummaryViewProps {
  logs: DailyProductionLog[];
  clients: Client[];
  sellers: Seller[];
  selectedCompany?: CompanyFilter;
  selectedMonth?: string;
  selectedDate?: string | null;
  selectedSellerId?: SellerId | 'all';
  onOpenLogModalWithClient?: (clientId: string, sellerId: SellerId) => void;
}

export const WeeklySummaryView: React.FC<WeeklySummaryViewProps> = ({
  logs,
  clients,
  sellers,
  selectedCompany = 'all',
  selectedMonth = getCurrentMonthString(),
  selectedDate = null,
  selectedSellerId = 'all',
  onOpenLogModalWithClient,
}) => {
  const [selectedSellerFilter, setSelectedSellerFilter] = useState<SellerId | 'all'>(selectedSellerId);
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyWithSales, setOnlyWithSales] = useState(false);
  const [sortBy, setSortBy] = useState<'revenue_desc' | 'revenue_asc' | 'deals_desc' | 'name_asc'>('revenue_desc');
  const [timeRange, setTimeRange] = useState<'7days' | '14days' | '30days'>('7days');

  const companySellers = useMemo(() => {
    return sellers.filter((s) => {
      if (!selectedCompany || selectedCompany === 'all') return true;
      const co = s.dealerCompany || (s.id === 'rodolfo' ? 'Lanzoty' : 'Surmotor');
      return co === selectedCompany;
    });
  }, [sellers, selectedCompany]);

  const companySellerIds = useMemo(() => new Set(companySellers.map((s) => s.id)), [companySellers]);
  const companyMonthlyTarget = useMemo(
    () => companySellers.reduce((sum, s) => sum + s.monthlyTarget, 0) || 70000,
    [companySellers]
  );

  useEffect(() => {
    if (selectedSellerId && selectedSellerId !== 'all' && companySellerIds.has(selectedSellerId)) {
      setSelectedSellerFilter(selectedSellerId);
    } else {
      setSelectedSellerFilter('all');
    }
  }, [selectedCompany, selectedSellerId, companySellerIds]);

  const isCurrentSelectedMonth = !selectedMonth || isCurrentMonth(selectedMonth);
  const hasWindowAnchor = Boolean(selectedDate) || isCurrentSelectedMonth;

  // Compute date thresholds
  const { startDateStr, endDateStr, dateRangeLabel } = useMemo(() => {
    const days = timeRange === '7days' ? 7 : timeRange === '14days' ? 14 : 30;

    if (selectedDate) {
      const endDateStr = selectedDate;
      const startDateStr = shiftDateStr(endDateStr, -(days - 1));
      const label = timeRange === '7days'
        ? `7 días hasta ${endDateStr}`
        : timeRange === '14days'
          ? `14 días hasta ${endDateStr}`
          : `30 días hasta ${endDateStr}`;
      return { startDateStr, endDateStr, dateRangeLabel: label };
    }

    if (!isCurrentSelectedMonth) {
      const label = selectedMonth === 'all' ? 'Histórico Global' : formatMonthSpanish(selectedMonth);
      return {
        startDateStr: selectedMonth === 'all' ? 'Histórico' : `${selectedMonth}-01`,
        endDateStr: selectedMonth === 'all' ? 'Todos los meses' : `${selectedMonth}-31`,
        dateRangeLabel: label,
      };
    }

    const endDateStr = getEcuadorDateString();
    const startDateStr = shiftDateStr(endDateStr, -(days - 1));

    const label = timeRange === '7days' 
      ? 'Últimos 7 días' 
      : timeRange === '14days' 
        ? 'Últimos 14 días' 
        : 'Últimos 30 días';

    return { startDateStr, endDateStr, dateRangeLabel: label };
  }, [timeRange, isCurrentSelectedMonth, selectedMonth, selectedDate]);

  // Filter logs within the active company, month/date window, seller, and financial amount
  const periodLogs = useMemo(() => {
    return logs.filter((l) => {
      const inPeriod = hasWindowAnchor
        ? Boolean(l.date && l.date >= startDateStr && l.date <= endDateStr)
        : selectedMonth === 'all' || (l.date && l.date.startsWith(selectedMonth));
      const isSale = l.amount > 0 || l.activityType === 'venta_cerrada';
      const matchesCompany = companySellerIds.has(l.sellerId);
      const matchesSeller = selectedSellerFilter === 'all' || l.sellerId === selectedSellerFilter;
      return inPeriod && isSale && matchesCompany && matchesSeller;
    });
  }, [logs, hasWindowAnchor, selectedMonth, startDateStr, endDateStr, companySellerIds, selectedSellerFilter]);

  // Consolidate sales by client
  const clientSummaries = useMemo(() => {
    // Total revenue in the entire period to calculate percentages
    const totalPeriodRevenue = periodLogs.reduce((acc, l) => acc + l.amount, 0);

    // Group logs by client
    const map = new Map<string, {
      clientId: string;
      companyName: string;
      assignedSellerId: SellerId;
      totalRevenue: number;
      dealsCount: number;
      latestDate: string;
      latestTime: string;
      notesSample: string;
    }>();

    // Initialize with clients matching the active company & seller filter
    clients.forEach((c) => {
      const assigned = c.assignedSellerId || 'jorge';
      const matchesScope = selectedSellerFilter === 'all'
        ? companySellerIds.has(assigned)
        : assigned === selectedSellerFilter;
      if (matchesScope) {
        map.set(c.id, {
          clientId: c.id,
          companyName: c.company,
          assignedSellerId: assigned,
          totalRevenue: 0,
          dealsCount: 0,
          latestDate: '',
          latestTime: '',
          notesSample: '',
        });
      }
    });

    // Populate with actual logs
    periodLogs.forEach((l) => {
      let item = map.get(l.clientId);
      if (!item) {
        item = {
          clientId: l.clientId,
          companyName: l.clientCompany || l.clientName,
          assignedSellerId: l.sellerId,
          totalRevenue: 0,
          dealsCount: 0,
          latestDate: l.date,
          latestTime: l.time,
          notesSample: l.notes,
        };
        map.set(l.clientId, item);
      }

      item.totalRevenue += l.amount;
      item.dealsCount += 1;
      if (!item.latestDate || l.date > item.latestDate) {
        item.latestDate = l.date;
        item.latestTime = l.time;
        item.notesSample = l.notes;
      }
    });

    // Convert map to array and compute analytics
    let list = Array.from(map.values()).map((item) => {
      const share = totalPeriodRevenue > 0 ? (item.totalRevenue / totalPeriodRevenue) * 100 : 0;
      const averageTicket = item.dealsCount > 0 ? Math.round(item.totalRevenue / item.dealsCount) : 0;
      
      // Categorize productivity level
      let productivityLevel: 'alta' | 'media' | 'baja' = 'baja';
      if (item.totalRevenue >= 5000 || share >= 20) {
        productivityLevel = 'alta';
      } else if (item.totalRevenue > 0) {
        productivityLevel = 'media';
      }

      const assignedSeller = sellers.find((s) => s.id === item.assignedSellerId);

      return {
        ...item,
        share,
        averageTicket,
        productivityLevel,
        sellerName: assignedSeller ? assignedSeller.name : 'No asignado',
        sellerAvatar: assignedSeller?.avatar,
      };
    });

    // Search filter
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter(
        (i) =>
          i.companyName.toLowerCase().includes(q) ||
          i.sellerName.toLowerCase().includes(q)
      );
    }

    // Only with sales filter
    if (onlyWithSales) {
      list = list.filter((i) => i.totalRevenue > 0);
    }

    // Sorting
    list.sort((a, b) => {
      if (sortBy === 'revenue_desc') return b.totalRevenue - a.totalRevenue;
      if (sortBy === 'revenue_asc') return a.totalRevenue - b.totalRevenue;
      if (sortBy === 'deals_desc') return b.dealsCount - a.dealsCount;
      if (sortBy === 'name_asc') return a.companyName.localeCompare(b.companyName);
      return 0;
    });

    return {
      list,
      totalPeriodRevenue,
      totalDealsCount: periodLogs.length,
      activeClientsCount: list.filter((i) => i.totalRevenue > 0).length,
      totalTrackedClients: list.length,
    };
  }, [periodLogs, clients, sellers, companySellerIds, selectedSellerFilter, searchTerm, onlyWithSales, sortBy]);

  // Identify top productive account
  const topClient = useMemo(() => {
    if (!clientSummaries.list.length) return null;
    const sorted = [...clientSummaries.list].sort((a, b) => b.totalRevenue - a.totalRevenue);
    return sorted[0].totalRevenue > 0 ? sorted[0] : null;
  }, [clientSummaries.list]);

  // Average ticket of the period
  const overallAverageTicket = useMemo(() => {
    return clientSummaries.totalDealsCount > 0
      ? Math.round(clientSummaries.totalPeriodRevenue / clientSummaries.totalDealsCount)
      : 0;
  }, [clientSummaries.totalPeriodRevenue, clientSummaries.totalDealsCount]);

  return (
    <div className="space-y-6">
      {/* Top Header & Context */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Resumen Semanal de Cuentas
            </h1>
            <span className="text-2xs font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              {dateRangeLabel}
            </span>
            {selectedCompany !== 'all' && (
              <span className="text-2xs font-semibold px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-800 border border-cyan-200">
                Empresa: {selectedCompany}
              </span>
            )}
            <span className="text-2xs font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
              📅 Días hábiles: Lunes a Viernes
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Consolidado de ventas acumuladas en días hábiles (Lunes a Viernes) por compañía aseguradora ({startDateStr} al {endDateStr}). Identifica qué cuentas generan el mayor volumen y productividad comercial.
          </p>
        </div>

        {/* Time Window Selector (cuando se usa ventana móvil o fecha específica) */}
        {hasWindowAnchor && (
          <div className="flex items-center gap-1.5 p-1 bg-slate-200/60 rounded-lg self-start md:self-auto">
            <button
              onClick={() => setTimeRange('7days')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                timeRange === '7days' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {selectedDate ? '7 días' : 'Últimos 7 días'}
            </button>
            <button
              onClick={() => setTimeRange('14days')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                timeRange === '14days' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              14 días
            </button>
            <button
              onClick={() => setTimeRange('30days')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                timeRange === '30days' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {selectedDate ? '30 días' : 'Mes completo'}
            </button>
          </div>
        )}
      </div>

      {/* KPI Cards: Weekly Snapshot */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* KPI 1: Ventas Totales en el Período */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Ventas Semanales</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
              ${clientSummaries.totalPeriodRevenue.toLocaleString('es-ES')} USD
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <span>{clientSummaries.totalDealsCount} operaciones cerradas</span>
            <span className="text-emerald-600 font-semibold font-mono">Consolidado</span>
          </div>
          <div className="mt-2 w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
            <div 
              className="bg-emerald-500 h-1.5 rounded-full" 
              style={{ width: `${Math.min(100, Math.round((clientSummaries.totalPeriodRevenue / companyMonthlyTarget) * 100))}%` }} 
            />
          </div>
        </div>

        {/* KPI 2: Cuenta Más Productiva */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Cuenta Más Productiva</span>
            <Trophy className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 truncate">
            <span className="text-xl font-bold text-slate-900 truncate">
              {topClient ? topClient.companyName : 'Sin ventas aún'}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <span>
              {topClient ? `$${topClient.totalRevenue.toLocaleString('es-ES')} USD (${topClient.share.toFixed(1)}%)` : 'Registra ventas para ver líder'}
            </span>
            {topClient && <span className="text-amber-600 font-semibold">Líder</span>}
          </div>
          <div className="mt-2 w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
            <div 
              className="bg-amber-500 h-1.5 rounded-full" 
              style={{ width: `${topClient ? Math.min(100, Math.round(topClient.share)) : 0}%` }} 
            />
          </div>
        </div>

        {/* KPI 3: Cuentas Activas con Producción */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Cuentas con Ventas</span>
            <Building2 className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {clientSummaries.activeClientsCount} / {clientSummaries.totalTrackedClients}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <span>
              {clientSummaries.totalTrackedClients > 0 
                ? `${Math.round((clientSummaries.activeClientsCount / clientSummaries.totalTrackedClients) * 100)}% de penetración` 
                : `${clients.length} cuentas oficiales`}
            </span>
            <span className="text-indigo-600 font-medium font-mono">Cobertura</span>
          </div>
          <div className="mt-2 w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
            <div 
              className="bg-indigo-500 h-1.5 rounded-full" 
              style={{ width: `${(clientSummaries.activeClientsCount / Math.max(1, clientSummaries.totalTrackedClients)) * 100}%` }} 
            />
          </div>
        </div>

        {/* KPI 4: Ticket Promedio Semanal */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Ticket Promedio Semanal</span>
            <Zap className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              ${overallAverageTicket.toLocaleString('es-ES')} USD
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <span>Por operación registrada</span>
            <span className="text-blue-600 font-medium">B2B Seguros</span>
          </div>
          <div className="mt-2 w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
            <div className="bg-blue-500 h-1.5 rounded-full" style={{ width: '75%' }} />
          </div>
        </div>

      </div>

      {/* Visual Productivity Ranking Bar Chart */}
      {clientSummaries.totalPeriodRevenue > 0 && (
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Distribución de Productividad por Compañía Aseguradora
              </h2>
              <p className="text-2xs text-slate-500">
                Aporte porcentual al volumen total de ventas de los {dateRangeLabel.toLowerCase()}
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-emerald-700">
              ${clientSummaries.totalPeriodRevenue.toLocaleString('es-ES')} USD Total
            </span>
          </div>

          <div className="space-y-2.5">
            {clientSummaries.list
              .filter((i) => i.totalRevenue > 0)
              .slice(0, 6)
              .map((item, idx) => (
                <div key={item.clientId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-2xs text-slate-400 w-4">#{idx + 1}</span>
                      <span className="text-slate-800 font-semibold">{item.companyName}</span>
                      <span className="text-2xs text-slate-400">({item.sellerName})</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono">
                      <span className="text-emerald-700 font-bold">${item.totalRevenue.toLocaleString('es-ES')} USD</span>
                      <span className="text-slate-400 text-2xs w-12 text-right">{item.share.toFixed(1)}%</span>
                    </div>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div 
                      className={`h-2 rounded-full transition-all duration-500 ${
                        idx === 0 
                          ? 'bg-amber-500' 
                          : idx === 1 
                            ? 'bg-indigo-600' 
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.max(4, item.share)}%` }}
                    />
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Consolidation Table Container */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Table Filter Toolbar */}
        <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          
          <div className="flex flex-wrap items-center gap-2">
            {/* Search Box */}
            <div className="relative min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar aseguradora..."
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs placeholder:text-slate-400 focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            {/* Seller Filter */}
            <div className="flex items-center gap-1">
              <button
                onClick={() => setSelectedSellerFilter('all')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  selectedSellerFilter === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Todo el equipo
              </button>
              {companySellers.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setSelectedSellerFilter(s.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                    selectedSellerFilter === s.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {s.name.split(' ')[0]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Toggle: Only accounts with sales */}
            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyWithSales}
                onChange={(e) => setOnlyWithSales(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-3.5 h-3.5"
              />
              <span>Solo cuentas con ventas</span>
            </label>

            {/* Sort Dropdown */}
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-medium text-slate-700"
              >
                <option value="revenue_desc">Mayor Venta ($)</option>
                <option value="revenue_asc">Menor Venta ($)</option>
                <option value="deals_desc">Más Operaciones</option>
                <option value="name_asc">Aseguradora (A-Z)</option>
              </select>
            </div>
          </div>

        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-3 text-center w-12">#</th>
                <th className="py-3 px-3">Compañía Aseguradora</th>
                <th className="py-3 px-3">Vendedor Responsable</th>
                <th className="py-3 px-3 text-right">Ventas ({dateRangeLabel})</th>
                <th className="py-3 px-3 text-center">% Participación</th>
                <th className="py-3 px-3 text-center">Operaciones</th>
                <th className="py-3 px-3 text-right">Ticket Promedio</th>
                <th className="py-3 px-3 text-center">Nivel Productividad</th>
                <th className="py-3 px-3">Última Venta</th>
                <th className="py-3 px-3 text-center">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {clientSummaries.list.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-xs text-slate-400">
                    No se encontraron cuentas con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                clientSummaries.list.map((item, index) => {
                  const hasSales = item.totalRevenue > 0;
                  const isTop3 = index < 3 && hasSales;
                  const clientRecord = clients.find((c) => c.id === item.clientId);
                  const isBlocked = clientRecord ? isClientBlocked(clientRecord) : false;

                  return (
                    <tr 
                      key={item.clientId}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isBlocked ? 'bg-rose-50/25' : isTop3 && index === 0 ? 'bg-amber-50/20' : ''
                      }`}
                    >
                      {/* Ranking # */}
                      <td className="py-3 px-3 text-center font-mono font-bold">
                        {isTop3 ? (
                          <span className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-2xs font-bold ${
                            index === 0 
                              ? 'bg-amber-100 text-amber-800 border border-amber-300' 
                              : index === 1 
                                ? 'bg-slate-200 text-slate-700' 
                                : 'bg-orange-100 text-orange-800'
                          }`}>
                            {index + 1}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-2xs">{index + 1}</span>
                        )}
                      </td>

                      {/* Company Name */}
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                          <span className={isBlocked ? 'text-rose-900' : ''}>{item.companyName}</span>
                          {index === 0 && hasSales && (
                            <span className="text-[10px] font-bold text-amber-700 bg-amber-100/70 px-1.5 py-0.5 rounded border border-amber-300">
                              Líder
                            </span>
                          )}
                          {isBlocked && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold uppercase text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded border border-rose-300">
                              <Ban className="w-2.5 h-2.5" />
                              Bloqueado
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {isBlocked ? 'Cuenta bloqueada (requiere Admin)' : 'Cuenta Corporativa Oficial'}
                        </span>
                      </td>

                      {/* Seller */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {item.sellerAvatar && (
                            <img
                              src={item.sellerAvatar}
                              alt={item.sellerName}
                              className="w-5 h-5 rounded-full object-cover border border-slate-200"
                            />
                          )}
                          <span className="font-medium text-slate-800">
                            {item.sellerName}
                          </span>
                        </div>
                      </td>

                      {/* Total Revenue in Period */}
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <span className={`font-mono font-bold text-sm ${
                          hasSales ? 'text-emerald-700' : 'text-slate-400'
                        }`}>
                          {hasSales ? `$${item.totalRevenue.toLocaleString('es-ES')} USD` : '$0 USD'}
                        </span>
                      </td>

                      {/* Share % */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {hasSales ? (
                          <div className="inline-flex items-center gap-1.5">
                            <div className="w-12 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                              <div 
                                className="bg-emerald-500 h-1.5 rounded-full" 
                                style={{ width: `${Math.min(100, item.share)}%` }} 
                              />
                            </div>
                            <span className="font-mono text-2xs font-semibold text-slate-700">
                              {item.share.toFixed(1)}%
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-300 font-mono text-2xs">0.0%</span>
                        )}
                      </td>

                      {/* Deals Count */}
                      <td className="py-3 px-3 text-center whitespace-nowrap font-mono">
                        <span className={`font-semibold ${hasSales ? 'text-slate-800' : 'text-slate-400'}`}>
                          {item.dealsCount}
                        </span>
                      </td>

                      {/* Average Ticket */}
                      <td className="py-3 px-3 text-right whitespace-nowrap font-mono">
                        <span className={hasSales ? 'text-slate-800 font-semibold' : 'text-slate-400'}>
                          {hasSales ? `$${item.averageTicket.toLocaleString('es-ES')}` : '—'}
                        </span>
                      </td>

                      {/* Productivity Level */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {item.productivityLevel === 'alta' ? (
                          <span className="inline-flex items-center gap-1 text-2xs font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                            🟢 Alta Productividad
                          </span>
                        ) : item.productivityLevel === 'media' ? (
                          <span className="inline-flex items-center gap-1 text-2xs font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                            🔵 Productiva
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-2xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">
                            ⚪ Sin ventas recientes
                          </span>
                        )}
                      </td>

                      {/* Latest Sale Timestamp */}
                      <td className="py-3 px-3 whitespace-nowrap text-2xs text-slate-600">
                        {item.latestDate ? (
                          <div>
                            <span className="font-semibold text-slate-800 block">
                              {item.latestDate}
                            </span>
                            <span className="text-slate-400">{item.latestTime || '17:00'}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400">Sin registro</span>
                        )}
                      </td>

                      {/* Action */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <button
                          onClick={() => {
                            if (onOpenLogModalWithClient) {
                              onOpenLogModalWithClient(item.clientId, item.assignedSellerId);
                            }
                          }}
                          className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-md font-semibold text-2xs transition-colors cursor-pointer inline-flex items-center gap-1"
                          title={`Registrar venta inmutable para ${item.companyName}`}
                        >
                          <PlusCircle className="w-3 h-3" />
                          <span>Registrar</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer Summary */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-2xs text-slate-500 gap-2">
          <div className="flex items-center gap-3">
            <span>Mostrando {clientSummaries.list.length} cuentas aseguradoras</span>
            <span>·</span>
            <span>{clientSummaries.activeClientsCount} con ventas activas en el período</span>
          </div>

          <div className="font-mono font-semibold text-slate-700 flex items-center gap-2">
            <span>Gran Total Semanal:</span>
            <span className="text-emerald-700 font-bold text-xs">
              ${clientSummaries.totalPeriodRevenue.toLocaleString('es-ES')} USD
            </span>
          </div>
        </div>

      </div>
    </div>
  );
};
