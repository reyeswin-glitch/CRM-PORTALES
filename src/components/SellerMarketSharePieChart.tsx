import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as d3 from 'd3';
import { 
  PieChart as PieIcon, 
  Award, 
  TrendingUp, 
  Users, 
  Building2, 
  DollarSign, 
  Sparkles, 
  Percent, 
  Info,
  Layers,
  ChevronRight
} from 'lucide-react';
import { Seller, DailyProductionLog, SellerId, CompanyFilter } from '../types';
import { formatMonthSpanish, formatDateSpanish } from '../utils/calendar';

interface SellerMarketSharePieChartProps {
  sellers: Seller[];
  logs: DailyProductionLog[];
  selectedMonth: string;
  selectedDate?: string | null;
  selectedCompany?: CompanyFilter;
  selectedSellerId?: SellerId | 'all';
  onSelectSeller?: (sellerId: SellerId | 'all') => void;
}

interface SellerMarketData {
  id: SellerId;
  name: string;
  shortName: string;
  avatar: string;
  dealerCompany: string;
  monthlyTarget: number;
  salesVolume: number;
  dealsCount: number;
  percentage: number;
  targetFulfillment: number;
  color: string;
  hoverColor: string;
}

// Distinct high-contrast palette for sellers
const SELLER_COLORS: Record<string, { base: string; hover: string; gradient: [string, string] }> = {
  jorge: {
    base: '#6366f1', // Indigo
    hover: '#4f46e5',
    gradient: ['#818cf8', '#4f46e5'],
  },
  juan: {
    base: '#10b981', // Emerald
    hover: '#059669',
    gradient: ['#34d399', '#059669'],
  },
  rodolfo: {
    base: '#f59e0b', // Amber
    hover: '#d97706',
    gradient: ['#fbbf24', '#d97706'],
  },
};

export const SellerMarketSharePieChart: React.FC<SellerMarketSharePieChartProps> = React.memo(({
  sellers,
  logs,
  selectedMonth,
  selectedDate = null,
  selectedCompany = 'all',
  selectedSellerId = 'all',
  onSelectSeller,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoveredSellerId, setHoveredSellerId] = useState<SellerId | null>(null);
  const [chartType, setChartType] = useState<'donut' | 'pie'>('donut');
  const [metricMode, setMetricMode] = useState<'revenue' | 'deals'>('revenue');
  const [dimensions, setDimensions] = useState({ width: 340, height: 320 });

  // 1. Process market data for the selected day/month and company
  const marketData: SellerMarketData[] = useMemo(() => {
    // Filter sellers by company if applicable
    const activeSellers = sellers.filter((s) => {
      if (selectedCompany === 'all') return true;
      const co = s.dealerCompany || (s.id === 'rodolfo' ? 'Lanzoty' : 'Surmotor');
      return co === selectedCompany;
    });

    // Month or specific day logs
    const monthLogs = logs.filter((l) => {
      const matchPeriod = selectedDate
        ? l.date === selectedDate
        : selectedMonth === 'all' || (l.date && l.date.startsWith(selectedMonth));
      const isClosedSale = (l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada') && l.amount > 0;
      return matchPeriod && isClosedSale;
    });

    // Calculate per-seller stats
    const sellerStats = activeSellers.map((seller) => {
      const sellerLogs = monthLogs.filter((l) => l.sellerId === seller.id);
      const salesVolume = sellerLogs.reduce((acc, l) => acc + l.amount, 0);
      const dealsCount = sellerLogs.length;
      const palette = SELLER_COLORS[seller.id] || { base: '#3b82f6', hover: '#2563eb', gradient: ['#60a5fa', '#2563eb'] };

      return {
        id: seller.id,
        name: seller.name,
        shortName: seller.name.split(' ')[0],
        avatar: seller.avatar,
        dealerCompany: seller.dealerCompany || (seller.id === 'rodolfo' ? 'Lanzoty' : 'Surmotor'),
        monthlyTarget: seller.monthlyTarget,
        salesVolume,
        dealsCount,
        percentage: 0,
        targetFulfillment: seller.monthlyTarget > 0 ? Math.round((salesVolume / seller.monthlyTarget) * 100) : 0,
        color: palette.base,
        hoverColor: palette.hover,
      };
    });

    // Compute total sum depending on metric mode
    const totalVolume = sellerStats.reduce((acc, s) => acc + (metricMode === 'revenue' ? s.salesVolume : s.dealsCount), 0);

    return sellerStats.map((s) => {
      const rawVal = metricMode === 'revenue' ? s.salesVolume : s.dealsCount;
      const pct = totalVolume > 0 ? Number(((rawVal / totalVolume) * 100).toFixed(1)) : 0;
      return {
        ...s,
        percentage: pct,
      };
    }).sort((a, b) => b.salesVolume - a.salesVolume);
  }, [sellers, logs, selectedMonth, selectedDate, selectedCompany, metricMode]);

  // Overall totals
  const totalTeamVolume = useMemo(() => {
    return marketData.reduce((acc, s) => acc + s.salesVolume, 0);
  }, [marketData]);

  const totalTeamDeals = useMemo(() => {
    return marketData.reduce((acc, s) => acc + s.dealsCount, 0);
  }, [marketData]);

  // Market Leader
  const leader = marketData[0] || null;
  const runnerUp = marketData[1] || null;
  const gapWithRunnerUp = leader && runnerUp ? Math.max(0, leader.salesVolume - runnerUp.salesVolume) : 0;

  // 2. Responsive resize observer for D3 container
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

  // 3. Render D3 Pie / Donut Chart
  useEffect(() => {
    if (!svgRef.current || marketData.length === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const { width, height } = dimensions;
    const margin = 20;
    const radius = Math.min(width, height) / 2 - margin;
    const innerRadius = chartType === 'donut' ? radius * 0.58 : 0;

    // Filter data for slices (only items with value > 0 for proper pie math, or dummy equal slices if 0 total)
    const hasValues = marketData.some((d) => (metricMode === 'revenue' ? d.salesVolume : d.dealsCount) > 0);
    const chartDataset = hasValues 
      ? marketData 
      : marketData.map((d) => ({ ...d, salesVolume: 1, dealsCount: 1 }));

    // Container group centered
    const g = svg
      .attr('width', width)
      .attr('height', height)
      .append('g')
      .attr('transform', `translate(${width / 2}, ${height / 2})`);

    // Add SVG definitions for drop-shadow and gradients
    const defs = svg.append('defs');

    // Filter for slice shadow
    const filter = defs.append('filter').attr('id', 'd3-pie-shadow').attr('height', '130%');
    filter
      .append('feDropShadow')
      .attr('dx', '0')
      .attr('dy', '4')
      .attr('stdDeviation', '4')
      .attr('flood-color', '#0f172a')
      .attr('flood-opacity', '0.12');

    // Create D3 Pie Layout
    const pieGenerator = d3
      .pie<SellerMarketData>()
      .value((d) => (metricMode === 'revenue' ? d.salesVolume : d.dealsCount))
      .sort(null)
      .padAngle(chartType === 'donut' ? 0.025 : 0.015);

    // Standard Arc Generator
    const arcGenerator = d3
      .arc<d3.PieArcDatum<SellerMarketData>>()
      .innerRadius(innerRadius)
      .outerRadius(radius)
      .cornerRadius(chartType === 'donut' ? 6 : 4);

    // Hovered Arc Generator (Expanded outward)
    const arcHoverGenerator = d3
      .arc<d3.PieArcDatum<SellerMarketData>>()
      .innerRadius(innerRadius > 0 ? innerRadius - 3 : 0)
      .outerRadius(radius + 9)
      .cornerRadius(chartType === 'donut' ? 8 : 4);

    const pieArcs = pieGenerator(chartDataset);

    // Render Slices
    const pathGroup = g.append('g').attr('class', 'slices');

    const paths = pathGroup
      .selectAll('path')
      .data(pieArcs)
      .enter()
      .append('path')
      .attr('d', (d) => arcGenerator(d) || '')
      .attr('fill', (d) => d.data.color)
      .attr('stroke', '#ffffff')
      .attr('stroke-width', 2.5)
      .attr('cursor', 'pointer')
      .style('filter', 'url(#d3-pie-shadow)')
      .style('transition', 'opacity 0.2s ease, transform 0.2s ease')
      .style('opacity', (d) => {
        if (!hoveredSellerId) return 1;
        return d.data.id === hoveredSellerId ? 1 : 0.45;
      });

    // Mouse Interactions without fragile .transition() calls
    paths
      .on('mouseenter', function (event, d) {
        setHoveredSellerId(d.data.id);
        d3.select(this)
          .attr('d', () => arcHoverGenerator(d) || '')
          .style('opacity', '1');

        paths.filter((other) => other.data.id !== d.data.id)
          .style('opacity', '0.45');
      })
      .on('mouseleave', function () {
        setHoveredSellerId(null);
        paths.each(function (d) {
          d3.select(this)
            .attr('d', () => arcGenerator(d) || '')
            .style('opacity', '1');
        });
      })
      .on('click', function (event, d) {
        if (onSelectSeller) {
          onSelectSeller(selectedSellerId === d.data.id ? 'all' : d.data.id);
        }
      });

    // Slice percentage labels for large enough slices
    const labelsGroup = g.append('g').attr('class', 'slice-labels');

    labelsGroup
      .selectAll('text')
      .data(pieArcs)
      .enter()
      .filter((d) => (d.endAngle - d.startAngle) > 0.45) // only if slice arc > ~25 degrees
      .append('text')
      .attr('transform', (d) => {
        const centroid = arcGenerator.centroid(d);
        // Slightly nudge outward for donut
        return `translate(${centroid[0]}, ${centroid[1]})`;
      })
      .attr('dy', '0.35em')
      .attr('text-anchor', 'middle')
      .attr('fill', '#ffffff')
      .attr('font-size', '11px')
      .attr('font-weight', '800')
      .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .attr('pointer-events', 'none')
      .style('opacity', 1)
      .text((d) => `${d.data.percentage}%`);

  }, [dimensions, marketData, chartType, metricMode, selectedSellerId]);

  // Center display data
  const centerDisplay = useMemo(() => {
    if (hoveredSellerId) {
      const target = marketData.find((s) => s.id === hoveredSellerId);
      if (target) {
        return {
          title: target.shortName,
          value: metricMode === 'revenue' ? `$${target.salesVolume.toLocaleString('es-ES')}` : `${target.dealsCount} ventas`,
          sub: `${target.percentage}% del total`,
          color: target.color,
          company: target.dealerCompany,
        };
      }
    }
    return {
      title: 'Total Equipo',
      value: metricMode === 'revenue' ? `$${totalTeamVolume.toLocaleString('es-ES')}` : `${totalTeamDeals} operaciones`,
      sub: selectedDate ? formatDateSpanish(selectedDate) : selectedMonth ? formatMonthSpanish(selectedMonth) : 'Mes Actual',
      color: '#475569',
      company: selectedCompany === 'all' ? 'Surmotor & Lanzoty' : selectedCompany,
    };
  }, [hoveredSellerId, marketData, metricMode, totalTeamVolume, totalTeamDeals, selectedMonth, selectedDate, selectedCompany]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
      
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shrink-0">
              <PieIcon className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <span>Cuota de Mercado por Vendedor (Market Share D3)</span>
                <span className="text-xs font-bold uppercase px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                  D3.js
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedDate
                  ? `Volumen y porcentaje de ventas del día ${formatDateSpanish(selectedDate)} (${selectedDate}) comparado contra el equipo.`
                  : `Volumen y porcentaje de ventas acumulado en ${formatMonthSpanish(selectedMonth)} comparado contra el equipo.`}
              </p>
            </div>
          </div>
        </div>

        {/* View and Metric Toggles */}
        <div className="flex items-center gap-2 self-start sm:self-center flex-wrap">
          {/* Metric Selector: Revenue vs Deals */}
          <div className="flex items-center p-1 bg-slate-100 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMetricMode('revenue')}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                metricMode === 'revenue' 
                  ? 'bg-white text-indigo-700 font-bold shadow-xs' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              $ Facturación
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('deals')}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                metricMode === 'deals' 
                  ? 'bg-white text-indigo-700 font-bold shadow-xs' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              # Operaciones
            </button>
          </div>

          {/* Chart Style: Donut vs Pie */}
          <div className="flex items-center p-1 bg-slate-100 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => setChartType('donut')}
              className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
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
              className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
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

      {/* Main Grid: D3 SVG Chart + Interactive Comparative Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        
        {/* Left Side: D3 Chart with Centered Dynamic Badge */}
        <div 
          ref={containerRef} 
          className="lg:col-span-5 flex flex-col items-center justify-center relative min-h-[300px]"
        >
          <div className="relative overflow-hidden">
            <svg 
              ref={svgRef} 
              className="overflow-hidden select-none drop-shadow-xs max-w-full"
            />

            {/* Centered Donut Label (When in donut mode) */}
            {chartType === 'donut' && (
              <div 
                className="absolute inset-0 m-auto flex flex-col items-center justify-center pointer-events-none text-center"
                style={{ width: dimensions.width * 0.45, height: dimensions.height * 0.45 }}
              >
                <span 
                  className="text-2xs font-extrabold uppercase tracking-wider truncate max-w-[110px]"
                  style={{ color: centerDisplay.color }}
                >
                  {centerDisplay.title}
                </span>
                <span className="text-base sm:text-lg font-black font-mono text-slate-900 tracking-tight leading-none mt-1">
                  {centerDisplay.value}
                </span>
                <span className="text-3xs font-semibold text-slate-500 mt-0.5">
                  {centerDisplay.sub}
                </span>
              </div>
            )}
          </div>

          <p className="text-3xs text-slate-400 mt-2 text-center">
            Pasa el cursor sobre cada segmento para enfocar al asesor o haz clic para filtrar.
          </p>
        </div>

        {/* Right Side: Detailed Comparative Breakdown by Seller */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500 px-1 font-medium">
            <span>Participación por Asesor Comercial</span>
            <span>Volumen / Meta Mes</span>
          </div>

          <div className="space-y-2.5">
            {marketData.map((seller, index) => {
              const isHovered = hoveredSellerId === seller.id;
              const isSelected = selectedSellerId === seller.id;
              const isLeader = index === 0 && seller.salesVolume > 0;

              return (
                <div
                  key={seller.id}
                  onMouseEnter={() => setHoveredSellerId(seller.id)}
                  onMouseLeave={() => setHoveredSellerId(null)}
                  onClick={() => onSelectSeller && onSelectSeller(isSelected ? 'all' : seller.id)}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected 
                      ? 'bg-indigo-50/70 border-indigo-400 ring-2 ring-indigo-400/30 shadow-xs' 
                      : isHovered
                      ? 'bg-slate-50 border-slate-300 shadow-xs'
                      : 'bg-white border-slate-200/90 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    
                    {/* Left: Avatar, Color Dot, and Name */}
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <img
                          src={seller.avatar}
                          alt={seller.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover border-2 p-0.5"
                          style={{ borderColor: seller.color }}
                        />
                        <span 
                          className="w-3 h-3 rounded-full absolute -bottom-0.5 -right-0.5 border-2 border-white shadow-xs"
                          style={{ backgroundColor: seller.color }}
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="text-xs font-bold text-slate-900 truncate">
                            {seller.name}
                          </h4>
                          {isLeader && (
                            <span className="text-3xs font-extrabold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-0.5">
                              <Award className="w-2.5 h-2.5" />
                              <span>Líder</span>
                            </span>
                          )}
                          <span className="text-3xs px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-medium">
                            {seller.dealerCompany}
                          </span>
                        </div>
                        <div className="text-2xs text-slate-500 mt-0.5 flex items-center gap-2">
                          <span>{seller.dealsCount} {seller.dealsCount === 1 ? 'operación' : 'operaciones'}</span>
                          <span>·</span>
                          <span>{seller.targetFulfillment}% de cuota (${seller.monthlyTarget.toLocaleString('es-ES')})</span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Percentage & Volume */}
                    <div className="text-right shrink-0">
                      <div className="flex items-baseline justify-end gap-1 font-mono">
                        <span className="text-base font-black text-slate-900">
                          {seller.percentage}%
                        </span>
                      </div>
                      <div className="text-2xs font-mono font-bold text-emerald-700">
                        ${seller.salesVolume.toLocaleString('es-ES')} USD
                      </div>
                    </div>

                  </div>

                  {/* Progress Bar of market share */}
                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                      <div 
                        className="h-2 rounded-full transition-all duration-500"
                        style={{ 
                          width: `${seller.percentage}%`,
                          backgroundColor: seller.color 
                        }}
                      />
                    </div>
                    <span className="text-3xs font-mono text-slate-400 w-12 text-right">
                      {seller.percentage > 33.3 
                        ? `+${(seller.percentage - 33.3).toFixed(1)}%` 
                        : `${(seller.percentage - 33.3).toFixed(1)}%`}
                    </span>
                  </div>

                </div>
              );
            })}
          </div>

          {/* Insight Summary Banner */}
          {leader && totalTeamVolume > 0 && (
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80 text-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="text-slate-700">
                  <strong>{leader.name}</strong> lidera el mercado con el <strong>{leader.percentage}%</strong> de las ventas (${leader.salesVolume.toLocaleString('es-ES')} USD)
                  {runnerUp && gapWithRunnerUp > 0 && (
                    <span className="text-slate-500">, superando a {runnerUp.shortName} por ${gapWithRunnerUp.toLocaleString('es-ES')} USD.</span>
                  )}
                </span>
              </div>
              <span className="font-mono text-2xs font-bold text-indigo-700 bg-white px-2 py-0.5 rounded border border-slate-200 shrink-0">
                Total: ${totalTeamVolume.toLocaleString('es-ES')}
              </span>
            </div>
          )}

        </div>

      </div>

    </div>
  );
});
