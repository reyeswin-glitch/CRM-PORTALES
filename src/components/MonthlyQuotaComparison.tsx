import React, { useState } from 'react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ReferenceLine 
} from 'recharts';
import { 
  Award, 
  BarChart3, 
  CheckCircle2, 
  ChevronRight, 
  DollarSign, 
  Percent, 
  Sparkles, 
  Target, 
  TrendingUp, 
  Users,
  Camera 
} from 'lucide-react';
import { Seller, Client, DailyProductionLog, SellerId, CompanyFilter } from '../types';
import { formatMonthSpanish, formatDateSpanish, getCurrentMonthString, isCurrentMonth } from '../utils/calendar';

interface MonthlyQuotaComparisonProps {
  sellers: Seller[];
  clients: Client[];
  logs: DailyProductionLog[];
  selectedCompany?: CompanyFilter;
  selectedMonth?: string;
  selectedDate?: string | null;
  onSelectMonth?: (month: string) => void;
  onOpenLogModal: (sellerId?: string) => void;
  onSelectSeller: (id: SellerId | 'all') => void;
  onOpenAvatarModal?: (sellerId?: SellerId) => void;
}

export const MonthlyQuotaComparison: React.FC<MonthlyQuotaComparisonProps> = ({
  sellers,
  clients,
  logs,
  selectedCompany = 'all',
  selectedMonth = getCurrentMonthString(),
  selectedDate = null,
  onOpenLogModal,
  onSelectSeller,
  onOpenAvatarModal,
}) => {
  const [displayMode, setDisplayMode] = useState<'currency' | 'percentage'>('currency');

  const isDayFilter = Boolean(selectedDate);
  const isCurrentSelectedMonth = !isDayFilter && isCurrentMonth(selectedMonth);
  const periodLabel = isDayFilter && selectedDate ? selectedDate : formatMonthSpanish(selectedMonth);

  // Days remaining in month estimation (only applies to current active month)
  const now = new Date();
  const currentDay = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysRemaining = isCurrentSelectedMonth ? Math.max(1, daysInMonth - currentDay) : 0;

  const displaySellers = sellers.filter((s) => {
    if (!selectedCompany || selectedCompany === 'all') return true;
    const co = s.dealerCompany || (s.id === 'rodolfo' ? 'Lanzoty' : 'Surmotor');
    return co === selectedCompany;
  });

  // Compute stats for each seller strictly for the selected day (if active) or selected month
  const sellerStats = displaySellers.map((seller) => {
    // 1. Facturado / Cerrado ganado filtrado por día específico o mes
    const closedLogs = logs.filter(
      (l) => l.sellerId === seller.id && 
        (isDayFilter
          ? l.date === selectedDate
          : (selectedMonth === 'all' || (l.date && l.date.startsWith(selectedMonth)))) &&
        (l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada') && 
        l.amount > 0
    );
    const facturado = closedLogs.reduce((sum, l) => sum + l.amount, 0);

    // 2. Active pipeline from clients assigned to this rep ONLY applies to current active month view
    const sellerClients = clients.filter((c) => c.assignedSellerId === seller.id);
    const pipelineClients = isCurrentSelectedMonth
      ? sellerClients.filter((c) => c.stage === 'propuesta' || c.stage === 'negociacion')
      : [];
    
    // Weighted pipeline (e.g. estimatedValue * probability%)
    const pipelineTotal = isCurrentSelectedMonth
      ? pipelineClients.reduce((sum, c) => sum + (c.estimatedValue || 0), 0)
      : 0;
    const pipelinePonderado = isCurrentSelectedMonth
      ? Math.round(
          pipelineClients.reduce((sum, c) => sum + ((c.estimatedValue || 0) * ((c.probability || 50) / 100)), 0)
        )
      : 0;

    // 3. Gap remaining to reach target
    const target = seller.monthlyTarget;
    const gapTotal = Math.max(0, target - facturado);
    const gapAfterPipeline = Math.max(0, target - facturado - pipelinePonderado);

    // 4. Percentage compliance
    const percentFacturado = target > 0 ? (facturado / target) * 100 : 0;
    const percentPipeline = target > 0 ? (pipelinePonderado / target) * 100 : 0;
    const percentGap = Math.max(0, 100 - percentFacturado - percentPipeline);

    // Required daily sales run rate to hit quota in remaining days (0 for closed historical months)
    const dailyRunRateNeeded = isCurrentSelectedMonth && daysRemaining > 0
      ? Math.round(gapTotal / daysRemaining)
      : 0;

    // Commissions
    const commissionsEarned = Math.round(facturado * seller.commissionRate);
    const potentialCommissions = Math.round(target * seller.commissionRate);

    return {
      seller,
      id: seller.id,
      name: seller.name,
      displayName: `${seller.name.split(' ')[0]} ($${(target / 1000).toFixed(0)}k)`,
      target,
      facturado,
      pipelineTotal,
      pipelinePonderado,
      gapTotal,
      gapAfterPipeline,
      percentFacturado: Number(percentFacturado.toFixed(1)),
      percentPipeline: Number(percentPipeline.toFixed(1)),
      percentGap: Number(percentGap.toFixed(1)),
      dealsCount: closedLogs.length,
      clientsCount: sellerClients.length,
      pipelineClientsCount: pipelineClients.length,
      dailyRunRateNeeded,
      commissionsEarned,
      potentialCommissions,
      commissionRatePercent: (seller.commissionRate * 100).toFixed(1),
    };
  });

  // Team totals
  const teamTotalTarget = sellerStats.reduce((sum, s) => sum + s.target, 0);
  const teamTotalFacturado = sellerStats.reduce((sum, s) => sum + s.facturado, 0);
  const teamTotalPipeline = sellerStats.reduce((sum, s) => sum + s.pipelinePonderado, 0);
  const teamTotalGap = Math.max(0, teamTotalTarget - teamTotalFacturado);
  const teamPercent = teamTotalTarget > 0 ? Math.round((teamTotalFacturado / teamTotalTarget) * 100) : 0;

  // Chart data for Recharts (stacked horizontal bar chart)
  const chartData = sellerStats.map((item) => {
    if (displayMode === 'percentage') {
      return {
        name: item.name,
        target: 100,
        facturado: item.percentFacturado,
        pipeline: item.percentPipeline,
        gap: item.percentGap,
        targetRaw: item.target,
        facturadoRaw: item.facturado,
        pipelineRaw: item.pipelinePonderado,
        gapRaw: item.gapAfterPipeline,
        seller: item.seller,
      };
    } else {
      return {
        name: item.name,
        target: item.target,
        facturado: item.facturado,
        pipeline: item.pipelinePonderado,
        gap: item.gapAfterPipeline,
        targetRaw: item.target,
        facturadoRaw: item.facturado,
        pipelineRaw: item.pipelinePonderado,
        gapRaw: item.gapAfterPipeline,
        seller: item.seller,
      };
    }
  });

  // Custom Tooltip for Stacked Bar Chart
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      const targetVal = data.targetRaw;
      const facturadoVal = data.facturadoRaw;
      const pipelineVal = data.pipelineRaw;
      const gapVal = data.gapRaw;
      const pctFacturado = targetVal > 0 ? ((facturadoVal / targetVal) * 100).toFixed(1) : '0';
      const pctPipeline = targetVal > 0 ? ((pipelineVal / targetVal) * 100).toFixed(1) : '0';

      return (
        <div className="bg-slate-900 text-white p-3.5 rounded-xl shadow-xl border border-slate-700 text-xs min-w-[240px]">
          <div className="pb-2 border-b border-slate-800 mb-2">
            <span className="font-bold text-slate-100 text-sm">{data.name}</span>
            <div className="text-2xs text-slate-400 mt-0.5">
              Meta Mensual Asignada: <strong className="text-slate-200 font-mono">${targetVal.toLocaleString('es-ES')} USD</strong>
            </div>
          </div>

          <div className="space-y-1.5 font-mono">
            <div className="flex items-center justify-between text-emerald-400">
              <span className="flex items-center gap-1.5 font-sans font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                Ventas Facturadas:
              </span>
              <span className="font-bold tabular-nums">
                ${facturadoVal.toLocaleString('es-ES')} ({pctFacturado}%)
              </span>
            </div>

            <div className="flex items-center justify-between text-indigo-300">
              <span className="flex items-center gap-1.5 font-sans font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 inline-block" />
                Pipeline Ponderado:
              </span>
              <span className="font-bold tabular-nums">
                ${pipelineVal.toLocaleString('es-ES')} ({pctPipeline}%)
              </span>
            </div>

            <div className="flex items-center justify-between text-amber-300">
              <span className="flex items-center gap-1.5 font-sans font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
                Brecha por Cerrar:
              </span>
              <span className="font-bold tabular-nums">
                ${gapVal.toLocaleString('es-ES')}
              </span>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6">
      
      {/* View Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Target className="w-5 h-5 text-indigo-600" />
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Comparativa de Cumplimiento de Meta Mensual
            </h1>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
              isDayFilter
                ? 'bg-cyan-50 text-cyan-800 border-cyan-300'
                : isCurrentSelectedMonth
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}>
              {isDayFilter && selectedDate
                ? `Día seleccionado: ${formatDateSpanish(selectedDate)} (${selectedDate})`
                : isCurrentSelectedMonth
                  ? `${periodLabel} (En curso)`
                  : `Archivo Histórico: ${periodLabel}`}
            </span>
            {selectedCompany !== 'all' && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                Empresa: {selectedCompany}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isDayFilter && selectedDate
              ? `Ventas registradas exclusivamente el ${selectedDate} comparadas contra la cuota asignada.`
              : `Análisis visual del avance por vendedor en ${periodLabel} vs meta fijada: ${displaySellers.map((s) => `${s.name.split(' ')[0]} ($${(s.monthlyTarget / 1000).toFixed(0)}k)`).join(', ')}.`}
          </p>
        </div>

        {/* Display Mode Toggle */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            onClick={() => setDisplayMode('currency')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 ${
              displayMode === 'currency'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>Valores Absolutos (USD)</span>
          </button>
          <button
            onClick={() => setDisplayMode('percentage')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 ${
              displayMode === 'percentage'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Percent className="w-3.5 h-3.5" />
            <span>Proporción Normalizada (%)</span>
          </button>
        </div>
      </div>

      {/* Team Summary Metric Ribbon */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Meta Global Equipo</span>
            <Target className="w-4 h-4 text-slate-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            ${teamTotalTarget.toLocaleString('es-ES')} USD
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {displaySellers.map((s) => `${s.name.split(' ')[0]} ($${(s.monthlyTarget / 1000).toFixed(0)}k)`).join(' + ')}
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Facturación Lograda</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 font-mono tabular-nums">
            ${teamTotalFacturado.toLocaleString('es-ES')} USD
          </div>
          <div className="mt-1 text-xs text-slate-500 flex items-center justify-between">
            <span>Progreso general:</span>
            <span className="font-bold text-emerald-600 font-mono">{teamPercent}%</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Pipeline Ponderado</span>
            <TrendingUp className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-indigo-700 font-mono tabular-nums">
            ${teamTotalPipeline.toLocaleString('es-ES')} USD
          </div>
          <div className="mt-1 text-xs text-slate-500">
            En propuesta y negociación activa
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Brecha Restante del Mes</span>
            <Award className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            ${teamTotalGap.toLocaleString('es-ES')} USD
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {isDayFilter && selectedDate
              ? `Solo actividad del día ${selectedDate}`
              : isCurrentSelectedMonth
                ? `${daysRemaining} días calendario restantes`
                : `Periodo cerrado (${periodLabel})`}
          </div>
        </div>

      </div>

      {/* Main Chart Card: Stacked Horizontal Bars */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-600" />
              <span>Comparativa Horizontal Apilada de Metas</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Barras horizontales apiladas que contrastan la facturación actual, el volumen en negociación y la brecha restante.
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1.5 text-slate-600 font-medium">
              <span className="w-3 h-3 rounded-xs bg-emerald-500 inline-block" />
              <span>Venta Facturada</span>
            </span>
            <span className="flex items-center gap-1.5 text-slate-600 font-medium">
              <span className="w-3 h-3 rounded-xs bg-indigo-500 inline-block" />
              <span>Pipeline Ponderado</span>
            </span>
            <span className="flex items-center gap-1.5 text-slate-600 font-medium">
              <span className="w-3 h-3 rounded-xs bg-slate-300 inline-block" />
              <span>Brecha Restante</span>
            </span>
          </div>
        </div>

        {/* Recharts Container: layout="vertical" for Horizontal Bars */}
        <div className="w-full h-80 pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              layout="vertical"
              data={chartData}
              margin={{ top: 20, right: 30, left: 40, bottom: 10 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
              
              {/* X Axis is numeric in vertical layout */}
              <XAxis
                type="number"
                domain={displayMode === 'percentage' ? [0, 100] : [0, 27000]}
                stroke="#64748b"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#cbd5e1' }}
                tickFormatter={(val) => 
                  displayMode === 'percentage' 
                    ? `${val}%` 
                    : `$${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`
                }
              />

              {/* Y Axis is category (seller names) */}
              <YAxis
                type="category"
                dataKey="name"
                stroke="#334155"
                fontSize={12}
                fontWeight={600}
                tickLine={false}
                axisLine={{ stroke: '#cbd5e1' }}
                width={140}
              />

              <Tooltip content={<CustomTooltip />} />

              {/* Stacked Horizontal Bars */}
              <Bar
                dataKey="facturado"
                name="Ventas Facturadas"
                stackId="quota"
                fill="#10b981"
                radius={[0, 0, 0, 0]}
                barSize={32}
              />
              <Bar
                dataKey="pipeline"
                name="Pipeline Ponderado"
                stackId="quota"
                fill="#6366f1"
                radius={[0, 0, 0, 0]}
                barSize={32}
              />
              <Bar
                dataKey="gap"
                name="Brecha para Meta"
                stackId="quota"
                fill="#e2e8f0"
                radius={[0, 4, 4, 0]}
                barSize={32}
              />

              {/* Reference line for 100% or Meta */}
              {displayMode === 'percentage' && (
                <ReferenceLine 
                  x={100} 
                  stroke="#ef4444" 
                  strokeDasharray="4 4" 
                  label={{ value: 'Meta 100%', position: 'top', fill: '#ef4444', fontSize: 10, fontWeight: 700 }} 
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Legend notes */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between text-2xs text-slate-500">
          <span>
            * Las barras reflejan el cumplimiento acumulado en base a los registros de ventas y oportunidades en cartera.
          </span>
          <span className="font-mono">
            Meta asignada: {displaySellers.map((s) => `${s.name} ($${(s.monthlyTarget / 1000).toFixed(0)}k)`).join(' · ')}
          </span>
        </div>
      </div>

      {/* Individual Seller Quota Drilldown Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {sellerStats.map((item) => {
          const isAtTarget = item.facturado >= item.target;
          return (
            <div
              key={item.id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between"
            >
              <div>
                {/* Header with Avatar & Target */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div 
                      className="relative group/avatar shrink-0 cursor-pointer"
                      onClick={() => {
                        if (onOpenAvatarModal) onOpenAvatarModal(item.seller.id);
                      }}
                      title={`Clic para cambiar foto de ${item.seller.name}`}
                    >
                      <img
                        src={item.seller.avatar}
                        alt={item.seller.name}
                        referrerPolicy="no-referrer"
                        className="w-13 h-13 rounded-xl object-cover border-2 border-indigo-200 group-hover/avatar:border-indigo-600 transition-all shadow-2xs"
                      />
                      <div className="absolute inset-0 bg-slate-950/50 rounded-xl opacity-0 group-hover/avatar:opacity-100 flex items-center justify-center transition-opacity text-white">
                        <Camera className="w-5 h-5 drop-shadow" />
                      </div>
                      <div className="absolute -bottom-1 -right-1 p-1 rounded-full bg-indigo-600 text-white shadow-md">
                        <Camera className="w-2.5 h-2.5" />
                      </div>
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{item.seller.name}</h3>
                      {onOpenAvatarModal && (
                        <button
                          type="button"
                          onClick={() => onOpenAvatarModal(item.seller.id)}
                          className="mt-1 text-3xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 hover:underline cursor-pointer"
                        >
                          <Camera className="w-3 h-3" />
                          <span>Cambiar foto</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-2xs text-slate-400 block font-medium">Meta Mensual</span>
                    <span className="text-base font-bold text-slate-900 font-mono">
                      ${item.target.toLocaleString('es-ES')}
                    </span>
                  </div>
                </div>

                {/* Progress bar and percentages */}
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <div className="flex justify-between items-center text-xs mb-1.5">
                    <span className="text-slate-600 font-medium">Cumplimiento Actual:</span>
                    <span className="font-mono font-bold text-slate-900">
                      {item.percentFacturado}%
                    </span>
                  </div>

                  {/* Multi-segment stacked progress bar */}
                  <div className="w-full bg-slate-100 rounded-full h-3 flex overflow-hidden">
                    <div
                      className="bg-emerald-500 h-3 transition-all duration-500"
                      style={{ width: `${Math.min(100, item.percentFacturado)}%` }}
                      title={`Ventas Totales: $${item.facturado.toLocaleString('es-ES')}`}
                    />
                    <div
                      className="bg-indigo-500 h-3 transition-all duration-500"
                      style={{ width: `${Math.min(100 - item.percentFacturado, item.percentPipeline)}%` }}
                      title={`Pipeline Ponderado: $${item.pipelinePonderado.toLocaleString('es-ES')}`}
                    />
                  </div>
                  
                  <div className="flex justify-between text-2xs text-slate-400 mt-1 font-mono">
                    <span>$0</span>
                    <span>${(item.target / 1000).toFixed(0)}k</span>
                  </div>
                </div>

                {/* Financial breakdown */}
                <div className="mt-3 space-y-2 text-xs font-mono bg-slate-50 p-3 rounded-lg border border-slate-200/80">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-sans">Ventas Totales:</span>
                    <span className="font-bold text-emerald-700">
                      ${item.facturado.toLocaleString('es-ES')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-sans">En Negociación:</span>
                    <span className="text-indigo-700">
                      ${item.pipelinePonderado.toLocaleString('es-ES')}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-1.5">
                    <span className="text-slate-500 font-sans">Brecha por cubrir:</span>
                    <span className="font-bold text-slate-800">
                      ${item.gapTotal.toLocaleString('es-ES')}
                    </span>
                  </div>
                  <div className="flex justify-between text-2xs pt-1 border-t border-slate-200 text-slate-500">
                    <span className="font-sans">
                      {isDayFilter ? 'Actividad del día:' : isCurrentSelectedMonth ? 'Ritmo requerido:' : 'Estado periodo:'}
                    </span>
                    <span className="text-amber-700 font-bold">
                      {isDayFilter
                        ? `${item.dealsCount} ${item.dealsCount === 1 ? 'operación' : 'operaciones'}`
                        : isCurrentSelectedMonth
                          ? `$${item.dailyRunRateNeeded.toLocaleString('es-ES')} / día`
                          : `Cerrado (${item.dealsCount} ops)`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  onClick={() => onSelectSeller(item.seller.id)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
                >
                  Ver Perfil
                </button>
                <button
                  onClick={() => onOpenLogModal(item.seller.id)}
                  className="px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-2xs"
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
