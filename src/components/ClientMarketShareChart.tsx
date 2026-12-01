import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as d3 from 'd3';
import { 
  Building2, 
  DollarSign, 
  Layers, 
  Award, 
  TrendingUp, 
  PieChart as PieIcon, 
  Percent, 
  Filter, 
  Users, 
  Sparkles,
  ArrowUpRight,
  Receipt,
  CheckCircle2,
  Calendar,
  Hash
} from 'lucide-react';
import { Client, DailyProductionLog, Seller, SellerId, CompanyFilter } from '../types';
import { resolveClientPhoto } from '../utils/clientLogos';
import { formatMonthSpanish, formatDateSpanish } from '../utils/calendar';

interface ClientMarketShareChartProps {
  clients: Client[];
  logs: DailyProductionLog[];
  sellers: Seller[];
  selectedMonth?: string;
  selectedDate?: string | null;
  selectedCompany?: CompanyFilter;
  selectedSellerId?: SellerId | 'all';
}

interface ClientShareItem {
  id: string;
  name: string;
  photo: string;
  company: string;
  sellerId?: SellerId;
  sellerName?: string;
  dealerCompany?: string;
  salesVolume: number;
  dealsCount: number;
  averageTicket: number;
  activeValue: number;
  activePercentage: number;
  percentageRevenue: number;
  percentageDeals: number;
  color: string;
}

const PALETTE = [
  '#4f46e5', // Indigo 600
  '#06b6d4', // Cyan 500
  '#10b981', // Emerald 500
  '#f59e0b', // Amber 500
  '#ec4899', // Pink 500
  '#8b5cf6', // Violet 500
  '#3b82f6', // Blue 500
  '#14b8a6', // Teal 500
  '#f97316', // Orange 500
  '#84cc16', // Lime 500
  '#e11d48', // Rose 600
  '#a855f7', // Purple 500
  '#0284c7', // Sky 600
  '#64748b', // Slate 500
];

export const ClientMarketShareChart: React.FC<ClientMarketShareChartProps> = React.memo(({
  clients,
  logs,
  sellers,
  selectedMonth,
  selectedDate = null,
  selectedCompany = 'all',
  selectedSellerId = 'all',
}) => {
  const [metricMode, setMetricMode] = useState<'revenue' | 'deals'>('revenue');
  const [chartType, setChartType] = useState<'donut' | 'pie'>('donut');
  const [hoveredClientId, setHoveredClientId] = useState<string | null>(null);
  const [selectedClientFilter, setSelectedClientFilter] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState({ width: 340, height: 320 });

  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // 1. Filter sellers and logs strictly respecting selectedDate, selectedCompany and selectedSellerId
  const { filteredLogs, filteredClients } = useMemo(() => {
    // 1a. Sellers matching company
    const matchingSellers = sellers.filter((s) => {
      if (selectedCompany === 'all') return true;
      const co = s.dealerCompany || (s.id === 'rodolfo' ? 'Lanzoty' : 'Surmotor');
      return co === selectedCompany;
    });

    const matchingSellerIds = new Set(matchingSellers.map((s) => s.id));

    // 1b. Active sellers matching both company and seller filter
    const activeSellerIds = new Set<string>();
    if (selectedSellerId !== 'all') {
      if (matchingSellerIds.has(selectedSellerId)) {
        activeSellerIds.add(selectedSellerId);
      }
    } else {
      matchingSellerIds.forEach((id) => activeSellerIds.add(id));
    }

    // 1c. Month or single-day filtered closed sales logs
    const monthLogs = logs.filter((l) => {
      const matchPeriod = selectedDate
        ? l.date === selectedDate
        : !selectedMonth || selectedMonth === 'all' || (l.date && l.date.startsWith(selectedMonth));
      const matchSeller = activeSellerIds.has(l.sellerId);
      const isClosedSale = (l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada') && l.amount > 0;
      return matchPeriod && matchSeller && isClosedSale;
    });

    // 1d. Clients matching seller/company filter
    const validClients = clients.filter((c) => {
      const assigned = c.assignedSellerId || 'jorge';
      return activeSellerIds.has(assigned);
    });

    return { filteredLogs: monthLogs, filteredClients: validClients };
  }, [clients, logs, sellers, selectedMonth, selectedDate, selectedCompany, selectedSellerId]);

  // 2. Aggregate metrics by client
  const { shareData, totalRevenue, totalDeals, leaderByRevenue, leaderByDeals } = useMemo(() => {
    const clientStatsMap = new Map<string, {
      id: string;
      name: string;
      photo: string;
      company: string;
      sellerId?: SellerId;
      salesVolume: number;
      dealsCount: number;
    }>();

    // Initialize map with known filtered clients
    filteredClients.forEach((c) => {
      clientStatsMap.set(c.id, {
        id: c.id,
        name: c.name || c.company,
        photo: c.photo || resolveClientPhoto(c),
        company: c.company || c.name,
        sellerId: c.assignedSellerId,
        salesVolume: 0,
        dealsCount: 0,
      });
    });

    // Accumulate logs into client stats
    filteredLogs.forEach((l) => {
      const existing = clientStatsMap.get(l.clientId);
      if (existing) {
        existing.salesVolume += l.amount;
        existing.dealsCount += 1;
      } else {
        // Log references client not in filteredClients list
        clientStatsMap.set(l.clientId, {
          id: l.clientId,
          name: l.clientName || l.clientCompany || 'Cliente',
          photo: resolveClientPhoto({ id: l.clientId, name: l.clientName, company: l.clientCompany }),
          company: l.clientCompany || l.clientName || 'Empresa',
          sellerId: l.sellerId,
          salesVolume: l.amount,
          dealsCount: 1,
        });
      }
    });

    const totalRev = Array.from(clientStatsMap.values()).reduce((acc, c) => acc + c.salesVolume, 0);
    const totalD = Array.from(clientStatsMap.values()).reduce((acc, c) => acc + c.dealsCount, 0);

    const activeTotalSum = metricMode === 'revenue' ? totalRev : totalD;

    // Compute shares and assign colors
    const items: ClientShareItem[] = Array.from(clientStatsMap.values())
      .map((c, index) => {
        const sellerObj = sellers.find((s) => s.id === c.sellerId);
        const pctRev = totalRev > 0 ? Number(((c.salesVolume / totalRev) * 100).toFixed(1)) : 0;
        const pctDeals = totalD > 0 ? Number(((c.dealsCount / totalD) * 100).toFixed(1)) : 0;
        const avgTicket = c.dealsCount > 0 ? Math.round(c.salesVolume / c.dealsCount) : 0;

        const val = metricMode === 'revenue' ? c.salesVolume : c.dealsCount;
        const activePct = activeTotalSum > 0 ? Number(((val / activeTotalSum) * 100).toFixed(1)) : 0;

        return {
          id: c.id,
          name: c.name,
          photo: c.photo,
          company: c.company,
          sellerId: c.sellerId,
          sellerName: sellerObj?.name || 'Asignado',
          dealerCompany: sellerObj?.dealerCompany || 'Concesionaria',
          salesVolume: c.salesVolume,
          dealsCount: c.dealsCount,
          averageTicket: avgTicket,
          activeValue: val,
          activePercentage: activePct,
          percentageRevenue: pctRev,
          percentageDeals: pctDeals,
          color: PALETTE[index % PALETTE.length],
        };
      })
      .sort((a, b) => {
        if (metricMode === 'revenue') {
          return b.salesVolume - a.salesVolume || b.dealsCount - a.dealsCount;
        }
        return b.dealsCount - a.dealsCount || b.salesVolume - a.salesVolume;
      });

    const leaderRev = [...items].sort((a, b) => b.salesVolume - a.salesVolume)[0] || null;
    const leaderD = [...items].sort((a, b) => b.dealsCount - a.dealsCount)[0] || null;

    return {
      shareData: items,
      totalRevenue: totalRev,
      totalDeals: totalD,
      leaderByRevenue: leaderRev && leaderRev.salesVolume > 0 ? leaderRev : null,
      leaderByDeals: leaderD && leaderD.dealsCount > 0 ? leaderD : null,
    };
  }, [filteredClients, filteredLogs, sellers, metricMode]);

  // 3. Responsive Resize Observer
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      if (!entries || !entries[0]) return;
      const { width } = entries[0].contentRect;
      const newWidth = Math.max(260, Math.min(width, 420));
      const newHeight = Math.max(260, Math.min(newWidth * 0.95, 360));
      setDimensions({ width: newWidth, height: newHeight });
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // 4. Render D3 Pie / Donut Chart with Slices and Percentage Labels (Identical to Seller D3 Chart)
  useEffect(() => {
    if (!svgRef.current || shareData.length === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const { width, height } = dimensions;
    const margin = 20;
    const radius = Math.min(width, height) / 2 - margin;
    const innerRadius = chartType === 'donut' ? radius * 0.58 : 0;

    // Filter slices that have value > 0 for proper pie math
    const activeDataset = shareData.filter((d) => (metricMode === 'revenue' ? d.salesVolume : d.dealsCount) > 0);
    const hasValues = activeDataset.length > 0;
    const chartDataset = hasValues 
      ? activeDataset 
      : shareData.slice(0, 5).map((d) => ({ ...d, salesVolume: 1, dealsCount: 1, activeValue: 1, activePercentage: 20 }));

    const g = svg
      .attr('width', width)
      .attr('height', height)
      .append('g')
      .attr('transform', `translate(${width / 2}, ${height / 2})`);

    const defs = svg.append('defs');
    const filter = defs.append('filter').attr('id', 'client-pie-shadow').attr('height', '130%');
    filter
      .append('feDropShadow')
      .attr('dx', '0')
      .attr('dy', '4')
      .attr('stdDeviation', '4')
      .attr('flood-color', '#0f172a')
      .attr('flood-opacity', '0.12');

    // D3 Pie layout using exact metric mode value
    const pieGenerator = d3
      .pie<ClientShareItem>()
      .value((d) => (metricMode === 'revenue' ? d.salesVolume : d.dealsCount))
      .sort(null)
      .padAngle(chartType === 'donut' ? 0.025 : 0.015);

    const arcGenerator = d3
      .arc<d3.PieArcDatum<ClientShareItem>>()
      .innerRadius(innerRadius)
      .outerRadius(radius)
      .cornerRadius(chartType === 'donut' ? 6 : 4);

    const arcHoverGenerator = d3
      .arc<d3.PieArcDatum<ClientShareItem>>()
      .innerRadius(innerRadius > 0 ? innerRadius - 3 : 0)
      .outerRadius(radius + 9)
      .cornerRadius(chartType === 'donut' ? 8 : 4);

    const pieArcs = pieGenerator(chartDataset);
    const pathGroup = g.append('g').attr('class', 'client-slices');

    const paths = pathGroup
      .selectAll('path')
      .data(pieArcs)
      .enter()
      .append('path')
      .attr('class', 'client-slice-path')
      .attr('d', (d) => arcGenerator(d) || '')
      .attr('fill', (d) => d.data.color)
      .attr('stroke', '#ffffff')
      .attr('stroke-width', 2.5)
      .attr('cursor', 'pointer')
      .style('filter', 'url(#client-pie-shadow)')
      .style('transition', 'opacity 0.2s ease, transform 0.2s ease')
      .style('opacity', (d) => {
        if (!selectedClientFilter) return 1;
        return d.data.id === selectedClientFilter ? 1 : 0.45;
      });

    // Mouse Interactions without fragile .transition() calls
    paths
      .on('mouseenter', function (event, d) {
        if (!hasValues) return;
        setHoveredClientId(d.data.id);
        d3.select(this)
          .attr('d', () => arcHoverGenerator(d) || '')
          .style('opacity', '1');

        paths.filter((other) => other.data.id !== d.data.id)
          .style('opacity', '0.45');
      })
      .on('mouseleave', function () {
        setHoveredClientId(null);
        paths.each(function (d) {
          d3.select(this)
            .attr('d', () => arcGenerator(d) || '')
            .style('opacity', '1');
        });
      })
      .on('click', function (event, d) {
        setSelectedClientFilter((prev) => (prev === d.data.id ? null : d.data.id));
      });

    // Slice percentage text labels on large enough slices
    const labelsGroup = g.append('g').attr('class', 'client-slice-labels');

    labelsGroup
      .selectAll('text')
      .data(pieArcs)
      .enter()
      .filter((d) => (d.endAngle - d.startAngle) > 0.35) // Only if slice angle > ~20 degrees
      .append('text')
      .attr('transform', (d) => {
        const centroid = arcGenerator.centroid(d);
        return `translate(${centroid[0]}, ${centroid[1]})`;
      })
      .attr('dy', '0.35em')
      .attr('text-anchor', 'middle')
      .attr('fill', '#ffffff')
      .attr('font-size', '10px')
      .attr('font-weight', '800')
      .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .attr('pointer-events', 'none')
      .style('opacity', 1)
      .text((d) => `${d.data.activePercentage}%`);

  }, [shareData, dimensions, chartType, metricMode, selectedClientFilter]);

  // 5. Lightweight hover synchronizer for list card hover (smooth highlight without chart re-creation)
  useEffect(() => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);
    const paths = svg.selectAll<SVGPathElement, d3.PieArcDatum<ClientShareItem>>('path.client-slice-path');
    if (paths.empty()) return;

    const { width, height } = dimensions;
    const margin = 20;
    const radius = Math.min(width, height) / 2 - margin;
    const innerRadius = chartType === 'donut' ? radius * 0.58 : 0;

    const arcGenerator = d3
      .arc<d3.PieArcDatum<ClientShareItem>>()
      .innerRadius(innerRadius)
      .outerRadius(radius)
      .cornerRadius(chartType === 'donut' ? 6 : 4);

    const arcHoverGenerator = d3
      .arc<d3.PieArcDatum<ClientShareItem>>()
      .innerRadius(innerRadius > 0 ? innerRadius - 3 : 0)
      .outerRadius(radius + 9)
      .cornerRadius(chartType === 'donut' ? 8 : 4);

    if (hoveredClientId) {
      paths.each(function (d) {
        const isHovered = d.data.id === hoveredClientId;
        d3.select(this)
          .attr('d', () => (isHovered ? arcHoverGenerator(d) : arcGenerator(d)) || '')
          .style('opacity', isHovered ? '1' : '0.45');
      });
    } else {
      paths.each(function (d) {
        d3.select(this)
          .attr('d', () => arcGenerator(d) || '')
          .style('opacity', '1');
      });
    }
  }, [hoveredClientId, chartType, dimensions]);

  // Center display data
  const centerDisplay = useMemo(() => {
    if (hoveredClientId) {
      const target = shareData.find((s) => s.id === hoveredClientId);
      if (target) {
        return {
          title: target.name,
          value: metricMode === 'revenue' 
            ? `$${target.salesVolume.toLocaleString('es-ES')}` 
            : `${target.dealsCount} ${target.dealsCount === 1 ? 'operación' : 'operaciones'}`,
          sub: `${target.activePercentage}% del total`,
          color: target.color,
          photo: target.photo,
        };
      }
    }
    return {
      title: metricMode === 'revenue' ? 'Total Facturación' : 'Total Operaciones',
      value: metricMode === 'revenue' 
        ? `$${totalRevenue.toLocaleString('es-ES')}` 
        : `${totalDeals} ${totalDeals === 1 ? 'cierre' : 'cierres'}`,
      sub: selectedDate ? formatDateSpanish(selectedDate) : selectedMonth ? formatMonthSpanish(selectedMonth) : 'Mes Actual',
      color: '#475569',
      photo: undefined,
    };
  }, [hoveredClientId, shareData, metricMode, totalRevenue, totalDeals, selectedMonth, selectedDate]);

  // Reusable Pill Switcher for Metric Mode ($ Facturación vs # Operaciones)
  const renderMetricToggle = () => (
    <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg text-xs font-semibold shadow-2xs">
      <button
        type="button"
        onClick={() => setMetricMode('revenue')}
        className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1 cursor-pointer ${
          metricMode === 'revenue' 
            ? 'bg-white text-indigo-700 font-bold shadow-xs' 
            : 'text-slate-600 hover:text-slate-900'
        }`}
        title="Ver por volumen de facturación en dólares"
      >
        <DollarSign className="w-3.5 h-3.5 text-indigo-600" />
        <span>$ Facturación</span>
      </button>
      <button
        type="button"
        onClick={() => setMetricMode('deals')}
        className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1 cursor-pointer ${
          metricMode === 'deals' 
            ? 'bg-white text-indigo-700 font-bold shadow-xs' 
            : 'text-slate-600 hover:text-slate-900'
        }`}
        title="Ver por número de operaciones y cierres"
      >
        <Hash className="w-3.5 h-3.5 text-indigo-600" />
        <span># Operaciones</span>
      </button>
    </div>
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
      
      {/* HEADER PRINCIPAL CON CONTROLES INTEGRADOS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shrink-0">
              <PieIcon className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <span>Cuota de Mercado por Cliente (Market Share D3)</span>
                <span className="text-xs font-bold uppercase px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                  D3.js
                </span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                  {metricMode === 'revenue' ? 'Facturación USD' : '# Operaciones'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Participación porcentual y volumen por cliente en{' '}
                {selectedDate ? `${formatDateSpanish(selectedDate)} (${selectedDate})` : selectedMonth ? formatMonthSpanish(selectedMonth) : 'el periodo actual'}{' '}
                ({selectedCompany === 'all' ? 'Todas las empresas' : selectedCompany}).
              </p>
            </div>
          </div>
        </div>

        {/* View and Metric Toggles (Exact replica of Seller Chart controls) */}
        <div className="flex items-center gap-2 self-start sm:self-center flex-wrap">
          
          {/* Selector de Métrica: $ Facturación vs # Operaciones */}
          {renderMetricToggle()}

          {/* Selector de Estilo: Anillo / Donut vs Pastel */}
          <div className="flex items-center p-1 bg-slate-100 rounded-lg text-xs font-semibold shadow-2xs">
            <button
              type="button"
              onClick={() => setChartType('donut')}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                chartType === 'donut' 
                  ? 'bg-white text-slate-900 font-bold shadow-xs' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Gráfico de Anillo / Donut"
            >
              Anillo
            </button>
            <button
              type="button"
              onClick={() => setChartType('pie')}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                chartType === 'pie' 
                  ? 'bg-white text-slate-900 font-bold shadow-xs' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Gráfico de Pastel Sólido"
            >
              Pastel
            </button>
          </div>

        </div>
      </div>

      {/* 4 KPI SUMMARY CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* KPI 1: Facturación Total */}
        <div className={`p-4 rounded-xl border transition-all flex flex-col justify-between h-full ${
          metricMode === 'revenue' 
            ? 'bg-indigo-50/70 border-indigo-300 ring-1 ring-indigo-400/20' 
            : 'bg-slate-50/80 border-slate-200/80'
        }`}>
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-bold flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5 text-indigo-600" />
                <span>Facturación Total</span>
              </span>
              {metricMode === 'revenue' && (
                <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700">
                  Activa
                </span>
              )}
            </div>
            <div className="mt-2 font-mono font-black text-lg sm:text-2xl text-slate-900">
              ${totalRevenue.toLocaleString('es-ES')} <span className="text-xs font-sans font-normal text-slate-500">USD</span>
            </div>
          </div>
          <div className="text-xs text-slate-500 mt-2 pt-2 border-t border-slate-200/60">
            Cierres financieros acumulados
          </div>
        </div>

        {/* KPI 2: Operaciones Totales */}
        <div className={`p-4 rounded-xl border transition-all flex flex-col justify-between h-full ${
          metricMode === 'deals' 
            ? 'bg-cyan-50/70 border-cyan-300 ring-1 ring-cyan-400/20' 
            : 'bg-slate-50/80 border-slate-200/80'
        }`}>
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-bold flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-cyan-600" />
                <span>Total Operaciones</span>
              </span>
              {metricMode === 'deals' && (
                <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-cyan-100 text-cyan-800">
                  Activa
                </span>
              )}
            </div>
            <div className="mt-2 font-mono font-black text-lg sm:text-2xl text-slate-900">
              {totalDeals} <span className="text-xs font-sans font-normal text-slate-500">operaciones</span>
            </div>
          </div>
          <div className="text-xs text-slate-500 mt-2 pt-2 border-t border-slate-200/60">
            Cierres exitosos completados
          </div>
        </div>

        {/* KPI 3: Cliente Líder en Facturación */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between text-indigo-700 text-xs">
              <span className="font-bold flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-indigo-600" />
                <span>Líder en Ventas</span>
              </span>
              {leaderByRevenue && (
                <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded font-mono">
                  {leaderByRevenue.percentageRevenue}% share
                </span>
              )}
            </div>
            <div className="mt-2 flex items-center gap-2">
              {leaderByRevenue ? (
                <>
                  <img
                    src={leaderByRevenue.photo}
                    alt={leaderByRevenue.name}
                    className="w-7 h-7 rounded-lg object-contain border border-slate-200 bg-white shrink-0 p-0.5"
                  />
                  <span className="font-bold text-xs sm:text-sm text-slate-900 truncate">
                    {leaderByRevenue.name}
                  </span>
                </>
              ) : (
                <span className="text-xs text-slate-400">Sin datos de ventas</span>
              )}
            </div>
          </div>
          <div className="text-xs text-indigo-700 font-mono mt-2 pt-2 border-t border-slate-100 font-bold">
            {leaderByRevenue ? `$${leaderByRevenue.salesVolume.toLocaleString('es-ES')} USD` : '—'}
          </div>
        </div>

        {/* KPI 4: Cliente con Más Operaciones */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between text-cyan-800 text-xs">
              <span className="font-bold flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-cyan-600" />
                <span>Líder Operaciones</span>
              </span>
              {leaderByDeals && (
                <span className="text-xs font-bold text-cyan-700 bg-cyan-50 px-1.5 py-0.5 rounded font-mono">
                  {leaderByDeals.percentageDeals}% share
                </span>
              )}
            </div>
            <div className="mt-2 flex items-center gap-2">
              {leaderByDeals ? (
                <>
                  <img
                    src={leaderByDeals.photo}
                    alt={leaderByDeals.name}
                    className="w-7 h-7 rounded-lg object-contain border border-slate-200 bg-white shrink-0 p-0.5"
                  />
                  <span className="font-bold text-xs sm:text-sm text-slate-900 truncate">
                    {leaderByDeals.name}
                  </span>
                </>
              ) : (
                <span className="text-xs text-slate-400">Sin datos de operaciones</span>
              )}
            </div>
          </div>
          <div className="text-xs text-cyan-700 font-mono mt-2 pt-2 border-t border-slate-100 font-bold">
            {leaderByDeals ? `${leaderByDeals.dealsCount} operaciones cerradas` : '—'}
          </div>
        </div>
      </div>

      {/* MAIN GRID: D3 CHART + DETAILED COMPARATIVE RANKING BREAKDOWN */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* ============================================================ */}
        {/* COLUMNA IZQUIERDA: "DISTRIBUCIÓN GRÁFICA" CON SU TOGGLE PROPIO */}
        {/* ============================================================ */}
        <div 
          ref={containerRef}
          className="lg:col-span-5 flex flex-col items-center justify-center p-4 bg-slate-50/50 rounded-2xl border border-slate-200/80 relative"
        >
          {/* Header de Distribución Gráfica con selector interactivo */}
          <div className="w-full flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-200/60">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                Distribución Gráfica D3
              </span>
              <span className="text-xs font-bold text-slate-800">
                {metricMode === 'revenue' ? 'Cuota por Facturación ($)' : 'Cuota por # de Operaciones'}
              </span>
            </div>
            {/* Toggle de Métrica directo en Distribución Gráfica */}
            <div>
              {renderMetricToggle()}
            </div>
          </div>

          <div className="relative w-full flex items-center justify-center min-h-[300px] overflow-hidden">
            <svg 
              ref={svgRef} 
              className="overflow-hidden select-none drop-shadow-xs max-w-full" 
            />

            {/* CENTRO DE LA DONA D3 (Exacto al gráfico del vendedor) */}
            {chartType === 'donut' && (
              <div 
                className="absolute inset-0 m-auto flex flex-col items-center justify-center pointer-events-none text-center"
                style={{ width: dimensions.width * 0.46, height: dimensions.height * 0.46 }}
              >
                {centerDisplay.photo && (
                  <img
                    src={centerDisplay.photo}
                    alt={centerDisplay.title}
                    className="w-7 h-7 rounded-md object-contain border border-slate-200 bg-white mb-0.5 p-0.5"
                  />
                )}
                <span 
                  className="text-[11px] font-bold uppercase tracking-wider truncate max-w-[120px] px-1"
                  style={{ color: centerDisplay.color }}
                >
                  {centerDisplay.title}
                </span>
                <span className="text-base sm:text-lg font-black font-mono text-slate-900 tracking-tight leading-none mt-1">
                  {centerDisplay.value}
                </span>
                <span className="text-xs font-bold text-indigo-600 mt-1">
                  {centerDisplay.sub}
                </span>
              </div>
            )}
          </div>

          <p className="text-xs text-slate-400 mt-2 text-center">
            Pasa el cursor sobre cada segmento para enfocar al cliente o haz clic para seleccionarlo.
          </p>
        </div>

        {/* ============================================================ */}
        {/* COLUMNA DERECHA: "RANKING POR CUOTA" CON SU TOGGLE PROPIO    */}
        {/* ============================================================ */}
        <div className="lg:col-span-7 space-y-3">
          
          {/* Header de Ranking por Cuota con selector interactivo */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/60">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  Ranking por Cuota de Mercado ({metricMode === 'revenue' ? 'Facturación' : '# Operaciones'})
                </h3>
                <span className="text-xs font-mono font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                  {shareData.length} Clientes
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {metricMode === 'revenue' 
                  ? 'Ordenado de mayor a menor importe facturado en USD' 
                  : 'Ordenado de mayor a menor número de operaciones cerradas'}
              </p>
            </div>

            {/* Toggle de Métrica directo en Ranking por Cuota */}
            <div>
              {renderMetricToggle()}
            </div>
          </div>

          {shareData.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300">
              <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-600">No hay clientes con ventas u operaciones en este periodo.</p>
              <p className="text-xs text-slate-400 mt-1">Prueba seleccionando otro mes o cambiando el filtro de empresa.</p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-1">
              {shareData.map((client, index) => {
                const isHovered = hoveredClientId === client.id;
                const isSelected = selectedClientFilter === client.id;
                const isLeader = index === 0 && client.activeValue > 0;
                const rankBadge = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`;

                return (
                  <div
                    key={client.id}
                    onMouseEnter={() => setHoveredClientId(client.id)}
                    onMouseLeave={() => setHoveredClientId(null)}
                    onClick={() => setSelectedClientFilter((prev) => (prev === client.id ? null : client.id))}
                    className={`p-3.5 sm:p-4 rounded-xl border transition-all cursor-pointer ${
                      isSelected 
                        ? 'bg-indigo-50/70 border-indigo-400 ring-2 ring-indigo-400/30 shadow-xs' 
                        : isHovered
                        ? 'bg-slate-50 border-slate-300 shadow-xs'
                        : 'bg-white border-slate-200/90 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      
                      {/* Left: Avatar / Logo, Color Dot, Name, Rank */}
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xs font-mono font-bold text-slate-400 w-5 text-center shrink-0">
                          {rankBadge}
                        </span>

                        <div className="relative shrink-0">
                          <div 
                            className="w-10 h-10 rounded-xl bg-white border-2 p-1 flex items-center justify-center shadow-2xs"
                            style={{ borderColor: client.color }}
                          >
                            <img
                              src={client.photo}
                              alt={client.name}
                              className="max-w-full max-h-full object-contain"
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = 'none';
                              }}
                            />
                          </div>
                          <span 
                            className="w-3 h-3 rounded-full absolute -bottom-0.5 -right-0.5 border-2 border-white shadow-xs"
                            style={{ backgroundColor: client.color }}
                          />
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                              {client.name}
                            </h4>
                            {isLeader && (
                              <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1">
                                <Award className="w-3 h-3 text-amber-600" />
                                <span>Líder en {metricMode === 'revenue' ? 'Ventas' : 'Operaciones'}</span>
                              </span>
                            )}
                            <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                              {client.dealerCompany}
                            </span>
                          </div>

                          <div className="text-xs text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                            <span>Asesor: <strong className="text-slate-700">{client.sellerName}</strong></span>
                            <span>·</span>
                            <span>Ticket Prom: <strong className="font-mono text-slate-700">${client.averageTicket.toLocaleString('es-ES')} USD</strong></span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Primary Metric Value & Percentage (Dynamically matches metricMode) */}
                      <div className="text-right shrink-0">
                        <div className="flex items-baseline justify-end gap-1 font-mono">
                          <span className="text-base sm:text-lg font-black text-slate-900">
                            {client.activePercentage}%
                          </span>
                          <span className="text-xs text-slate-400 font-sans">share</span>
                        </div>
                        <div className={`text-xs font-mono font-bold ${
                          metricMode === 'revenue' ? 'text-emerald-700' : 'text-cyan-700'
                        }`}>
                          {metricMode === 'revenue' 
                            ? `$${client.salesVolume.toLocaleString('es-ES')} USD` 
                            : `${client.dealsCount} ${client.dealsCount === 1 ? 'operación' : 'operaciones'}`}
                        </div>
                        <div className="text-xs text-slate-400 font-mono">
                          {metricMode === 'revenue' 
                            ? `${client.dealsCount} ops` 
                            : `$${client.salesVolume.toLocaleString('es-ES')} USD`}
                        </div>
                      </div>

                    </div>

                    {/* Progress Bar of market share (Identical to Seller D3 Chart) */}
                    <div className="mt-2.5 flex items-center gap-2">
                      <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div 
                          className="h-2 rounded-full transition-all duration-500"
                          style={{ 
                            width: `${client.activePercentage}%`,
                            backgroundColor: client.color 
                          }}
                        />
                      </div>
                      <span className="text-3xs font-mono text-slate-500 font-bold w-12 text-right">
                        {client.activePercentage}%
                      </span>
                    </div>

                  </div>
                );
              })}
            </div>
          )}

          {/* Insight Summary Banner (Same as Seller D3 Chart) */}
          {((metricMode === 'revenue' && leaderByRevenue) || (metricMode === 'deals' && leaderByDeals)) && (
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80 text-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="text-slate-700">
                  {metricMode === 'revenue' && leaderByRevenue ? (
                    <>
                      <strong>{leaderByRevenue.name}</strong> lidera la facturación con el <strong>{leaderByRevenue.activePercentage}%</strong> de las ventas (${leaderByRevenue.salesVolume.toLocaleString('es-ES')} USD en {leaderByRevenue.dealsCount} operaciones).
                    </>
                  ) : leaderByDeals ? (
                    <>
                      <strong>{leaderByDeals.name}</strong> lidera la frecuencia con el <strong>{leaderByDeals.activePercentage}%</strong> de las operaciones ({leaderByDeals.dealsCount} operaciones por ${leaderByDeals.salesVolume.toLocaleString('es-ES')} USD).
                    </>
                  ) : null}
                </span>
              </div>
              <span className="font-mono text-2xs font-bold text-indigo-700 bg-white px-2 py-0.5 rounded border border-slate-200 shrink-0">
                {metricMode === 'revenue' 
                  ? `Total: $${totalRevenue.toLocaleString('es-ES')}` 
                  : `Total: ${totalDeals} ops`}
              </span>
            </div>
          )}

        </div>

      </div>

    </div>
  );
});
