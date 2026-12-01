import React, { useState } from 'react';
import { 
  AreaChart, 
  Area, 
  BarChart, 
  Bar, 
  LineChart as RechartsLineChart,
  Line,
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Legend,
  ReferenceLine
} from 'recharts';
import { TrendingUp, BarChart3, LineChart, Calendar, Award } from 'lucide-react';
import { DailyProductionLog, Seller, SellerId } from '../types';
import { getEcuadorDateTime } from '../utils/whatsapp';
import { getCurrentMonthString, isCurrentMonth, formatMonthSpanish } from '../utils/calendar';

interface SalesEvolutionChartProps {
  logs: DailyProductionLog[];
  sellers: Seller[];
  selectedSellerId: SellerId | 'all';
  selectedMonth?: string;
  selectedDate?: string | null;
  simulatedDay?: number;
}

export const SalesEvolutionChart: React.FC<SalesEvolutionChartProps> = React.memo(({
  logs,
  sellers,
  selectedSellerId,
  selectedMonth,
  selectedDate = null,
  simulatedDay,
}) => {
  // Line chart is the primary and default view
  const [chartType, setChartType] = useState<'line' | 'area' | 'bar'>('line');

  // Target month to review (defaults to current month YYYY-MM)
  const currentMonthStr = getCurrentMonthString();
  const effectiveMonthBase = selectedDate ? selectedDate.substring(0, 7) : selectedMonth;
  const activeMonthStr = effectiveMonthBase && effectiveMonthBase !== 'all' ? effectiveMonthBase : currentMonthStr;
  const isThisMonth = isCurrentMonth(activeMonthStr);

  // Parse active year and month
  const ecuadorToday = getEcuadorDateTime();
  const parsedParts = (selectedDate || activeMonthStr).split('-').map(Number);
  const activeYear: number = parsedParts[0] || ecuadorToday.year;
  const activeMonthNum: number = parsedParts[1] || ecuadorToday.month;
  const explicitSelectedDay: number | undefined = selectedDate ? parsedParts[2] : undefined;

  // Total days in the selected month
  const daysInSelectedMonth = new Date(activeYear, activeMonthNum, 0).getDate();

  // Anchor day: explicit selectedDate if provided; otherwise today (if active month) or month closing day
  const targetDay = explicitSelectedDay !== undefined
    ? Math.min(explicitSelectedDay, daysInSelectedMonth)
    : isThisMonth
      ? (simulatedDay !== undefined ? Math.min(simulatedDay, daysInSelectedMonth) : Math.min(ecuadorToday.day, daysInSelectedMonth))
      : daysInSelectedMonth;

  const last7DaysData = Array.from({ length: 7 }).map((_, index) => {
    const d = new Date(activeYear, activeMonthNum - 1, targetDay);
    const dayOffset = -6 + index;
    d.setDate(d.getDate() + dayOffset);
    
    // Construct local YYYY-MM-DD
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;

    // Day name in Spanish (e.g. "Lun 29", "Mar 30")
    const dayName = d.toLocaleDateString('es-ES', { weekday: 'short' });
    const capitalizedDay = dayName.charAt(0).toUpperCase() + dayName.slice(1, 3);
    const dayNumber = d.getDate();
    const label = `${capitalizedDay} ${dayNumber}`;

    // REGLA: El 1ro de cada mes los contadores del MES EN CURSO inician en $0.00.
    // Cuando el usuario consulta una fecha específica o mes histórico, se muestran los datos reales de la ventana.
    const isPriorMonth = !selectedDate && isThisMonth && !dateStr.startsWith(activeMonthStr);

    // Get closed sales on this date (including cotizaciones aprobadas)
    const dayLogs = isPriorMonth
      ? []
      : logs.filter(
          (l) => l.date === dateStr && (l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada') && l.amount > 0
        );

    const jorgeSales = dayLogs
      .filter((l) => l.sellerId === 'jorge')
      .reduce((sum, l) => sum + l.amount, 0);

    const juanSales = dayLogs
      .filter((l) => l.sellerId === 'juan')
      .reduce((sum, l) => sum + l.amount, 0);

    const rodolfoSales = dayLogs
      .filter((l) => l.sellerId === 'rodolfo')
      .reduce((sum, l) => sum + l.amount, 0);

    const totalSales = dayLogs.reduce((sum, l) => sum + l.amount, 0);
    const dealsCount = dayLogs.length;

    // Filtered total if a specific seller is selected
    let displayTotal = totalSales;
    if (selectedSellerId === 'jorge') displayTotal = jorgeSales;
    if (selectedSellerId === 'juan') displayTotal = juanSales;
    if (selectedSellerId === 'rodolfo') displayTotal = rodolfoSales;

    return {
      date: dateStr,
      label,
      total: displayTotal,
      jorge: jorgeSales,
      juan: juanSales,
      rodolfo: rodolfoSales,
      dealsCount,
      isPriorMonth,
    };
  });

  // Calculate 7-day stats
  const total7Days = last7DaysData.reduce((sum, d) => sum + d.total, 0);
  const totalDeals7Days = last7DaysData.reduce((sum, d) => sum + d.dealsCount, 0);
  const avgDaily = Math.round(total7Days / 7);
  
  // Best sales day
  const bestDay = [...last7DaysData].sort((a, b) => b.total - a.total)[0];

  // Custom Recharts Tooltip
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const dataPoint = payload[0].payload;
      return (
        <div className="bg-slate-900 text-white p-3 rounded-lg shadow-xl border border-slate-700 text-xs min-w-[200px] z-50">
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-800 mb-2">
            <span className="font-bold text-slate-200">{label} ({dataPoint.date})</span>
            <span className="font-mono text-2xs text-slate-400">
              {dataPoint.dealsCount} cierre{dataPoint.dealsCount !== 1 ? 's' : ''}
            </span>
          </div>

          <div className="space-y-1 font-mono">
            <div className="flex justify-between items-center text-emerald-400 font-bold">
              <span>Venta Total:</span>
              <span className="tabular-nums">${dataPoint.total.toLocaleString('es-ES')} USD</span>
            </div>

            {dataPoint.isPriorMonth && (
              <span className="text-3xs text-slate-400 font-sans block pt-0.5">
                Mes anterior cerrado (Encerado en ciclo actual)
              </span>
            )}

            {selectedSellerId === 'all' && (
              <div className="pt-2 border-t border-slate-800/80 space-y-1 text-2xs text-slate-300">
                <div className="flex justify-between items-center">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-500 inline-block" />
                    Jorge Rubio:
                  </span>
                  <span className="tabular-nums">${dataPoint.jorge.toLocaleString('es-ES')}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-purple-500 inline-block" />
                    Juan Carranza:
                  </span>
                  <span className="tabular-nums">${dataPoint.juan.toLocaleString('es-ES')}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                    Rodolfo Q.:
                  </span>
                  <span className="tabular-nums">${dataPoint.rodolfo.toLocaleString('es-ES')}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col justify-between h-full space-y-4">
      
      {/* Header and Toggle Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
            <h2 className="text-sm font-bold text-slate-900 leading-tight">
              {selectedDate
                ? `Tendencia de Ventas (7 Días hasta ${selectedDate})`
                : isThisMonth
                  ? 'Tendencia de Ventas Diarias (Últimos 7 Días)'
                  : `Tendencia de Ventas - Cierre de ${formatMonthSpanish(activeMonthStr)}`}
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {selectedDate
              ? `Evolución de 7 días terminando en el día seleccionado (${selectedDate}).`
              : selectedSellerId === 'all'
                ? (isThisMonth
                    ? 'Volumen diario facturado consolidado del equipo de 3 vendedores.'
                    : `Volumen facturado en los últimos 7 días de cierre de ${formatMonthSpanish(activeMonthStr)}.`)
                : (isThisMonth
                    ? `Seguimiento de facturación diaria para ${sellers.find((s) => s.id === selectedSellerId)?.name}.`
                    : `Facturación en los últimos 7 días de cierre de ${formatMonthSpanish(activeMonthStr)} para ${sellers.find((s) => s.id === selectedSellerId)?.name}.`)}
          </p>
        </div>

        {/* Chart View Toggle Controls */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-center shrink-0">
          <button
            type="button"
            onClick={() => setChartType('line')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
              chartType === 'line'
                ? 'bg-white text-emerald-800 shadow-2xs ring-1 ring-emerald-500/20'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LineChart className="w-3.5 h-3.5 text-emerald-600" />
            <span>Líneas</span>
          </button>
          <button
            type="button"
            onClick={() => setChartType('area')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
              chartType === 'area'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Área</span>
          </button>
          <button
            type="button"
            onClick={() => setChartType('bar')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
              chartType === 'bar'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Barras</span>
          </button>
        </div>
      </div>

      {/* 7-Day Performance Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 sm:p-4 rounded-xl border border-slate-200/80">
        <div className="flex flex-col justify-between">
          <span className="text-[11px] text-slate-500 font-medium block">
            {isThisMonth ? 'Total 7 Días' : 'Total 7 Días Cierre'}
          </span>
          <span className="text-sm sm:text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5">
            ${total7Days.toLocaleString('es-ES')} <span className="text-xs font-sans font-normal text-slate-500">USD</span>
          </span>
        </div>
        <div className="flex flex-col justify-between">
          <span className="text-[11px] text-slate-500 font-medium block">Promedio Diario</span>
          <span className="text-sm sm:text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5">
            ${avgDaily.toLocaleString('es-ES')}<span className="text-xs font-sans font-normal text-slate-500">/día</span>
          </span>
        </div>
        <div className="flex flex-col justify-between">
          <span className="text-[11px] text-slate-500 font-medium block">Cierres Logrados</span>
          <span className="text-sm sm:text-base font-bold text-emerald-600 font-mono tabular-nums mt-0.5">
            {totalDeals7Days} operaciones
          </span>
        </div>
        <div className="flex flex-col justify-between">
          <span className="text-[11px] text-slate-500 font-medium block">Pico de Ventas</span>
          <span className="text-sm sm:text-base font-bold text-indigo-600 font-mono tabular-nums mt-0.5">
            {bestDay && bestDay.total > 0 ? `${bestDay.label} ($${bestDay.total.toLocaleString('es-ES')})` : (isThisMonth ? 'Encerado ($0)' : '$0')}
          </span>
        </div>
      </div>

      {/* Recharts Chart Viewport */}
      <div className="w-full h-72 pt-2">
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'line' ? (
            <RechartsLineChart data={last7DaysData} margin={{ top: 15, right: 15, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis 
                dataKey="label" 
                stroke="#64748b" 
                fontSize={11} 
                tickLine={false} 
                axisLine={{ stroke: '#cbd5e1' }}
              />
              <YAxis 
                domain={[0, (dataMax: number) => Math.max(dataMax * 1.15, 2000)]}
                stroke="#64748b" 
                fontSize={11} 
                tickLine={false} 
                axisLine={false}
                tickFormatter={(value) => `$${value >= 1000 ? `${Math.round(value / 1000)}k` : value}`}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend 
                verticalAlign="top" 
                align="right" 
                iconType="circle"
                wrapperStyle={{ paddingBottom: '10px', fontSize: '11px' }}
              />

              {/* Promedio de 7 días */}
              {avgDaily > 0 && (
                <ReferenceLine 
                  y={avgDaily} 
                  stroke="#94a3b8" 
                  strokeDasharray="4 4" 
                  label={{ 
                    value: `Promedio: $${avgDaily.toLocaleString('es-ES')}`, 
                    fill: '#64748b', 
                    fontSize: 10, 
                    position: 'insideTopRight' 
                  }} 
                />
              )}

              {/* Línea Principal de Ventas Diarias */}
              <Line
                type="monotone"
                dataKey="total"
                name={selectedSellerId === 'all' ? "Total Ventas Equipo" : `Venta ${sellers.find((s) => s.id === selectedSellerId)?.name.split(' ')[0]}`}
                stroke="#10b981"
                strokeWidth={3}
                dot={{ r: 4.5, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
                activeDot={{ r: 7, fill: '#059669', stroke: '#ffffff', strokeWidth: 2 }}
              />

              {/* Líneas por Asesor para el Equipo */}
              {selectedSellerId === 'all' && (
                <>
                  <Line
                    type="monotone"
                    dataKey="jorge"
                    name="Jorge Rubio"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    dot={{ r: 3, fill: '#3b82f6', stroke: '#ffffff', strokeWidth: 1.5 }}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="juan"
                    name="Juan Carranza"
                    stroke="#a855f7"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    dot={{ r: 3, fill: '#a855f7', stroke: '#ffffff', strokeWidth: 1.5 }}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="rodolfo"
                    name="Rodolfo Q."
                    stroke="#f59e0b"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    dot={{ r: 3, fill: '#f59e0b', stroke: '#ffffff', strokeWidth: 1.5 }}
                    activeDot={{ r: 5 }}
                  />
                </>
              )}
            </RechartsLineChart>
          ) : chartType === 'area' ? (
            <AreaChart data={last7DaysData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="colorTotalSales" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis 
                dataKey="label" 
                stroke="#64748b" 
                fontSize={11} 
                tickLine={false} 
                axisLine={{ stroke: '#cbd5e1' }}
              />
              <YAxis 
                domain={[0, (dataMax: number) => Math.max(dataMax * 1.15, 2000)]}
                stroke="#64748b" 
                fontSize={11} 
                tickLine={false} 
                axisLine={false}
                tickFormatter={(value) => `$${value >= 1000 ? `${value / 1000}k` : value}`}
              />
              <Tooltip content={<CustomTooltip />} />

              {selectedSellerId === 'all' ? (
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Total Ventas Equipo"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorTotalSales)"
                  activeDot={{ r: 6, stroke: '#047857', strokeWidth: 2, fill: '#fff' }}
                />
              ) : (
                <Area
                  type="monotone"
                  dataKey="total"
                  name={`Ventas ${sellers.find((s) => s.id === selectedSellerId)?.name.split(' ')[0]}`}
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorTotalSales)"
                  activeDot={{ r: 6, stroke: '#4f46e5', strokeWidth: 2, fill: '#fff' }}
                />
              )}
            </AreaChart>
          ) : (
            <BarChart data={last7DaysData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis 
                dataKey="label" 
                stroke="#64748b" 
                fontSize={11} 
                tickLine={false} 
                axisLine={{ stroke: '#cbd5e1' }}
              />
              <YAxis 
                domain={[0, (dataMax: number) => Math.max(dataMax * 1.15, 2000)]}
                stroke="#64748b" 
                fontSize={11} 
                tickLine={false} 
                axisLine={false}
                tickFormatter={(value) => `$${value >= 1000 ? `${value / 1000}k` : value}`}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend 
                verticalAlign="top" 
                align="right" 
                iconType="circle"
                wrapperStyle={{ paddingBottom: '10px', fontSize: '11px' }}
              />

              {selectedSellerId === 'all' ? (
                <>
                  <Bar dataKey="jorge" name="Jorge Rubio" stackId="team" fill="#3b82f6" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="juan" name="Juan Carranza" stackId="team" fill="#a855f7" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="rodolfo" name="Rodolfo Quillupangui" stackId="team" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </>
              ) : (
                <Bar 
                  dataKey="total" 
                  name={`Ventas ${sellers.find((s) => s.id === selectedSellerId)?.name}`} 
                  fill="#6366f1" 
                  radius={[4, 4, 0, 0]} 
                />
              )}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Legend & Note Footer */}
      <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 pt-3 border-t border-slate-100 gap-2">
        <div className="flex items-center gap-4 flex-wrap">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
            <strong className="text-slate-800">Línea Verde:</strong>
            <span>Venta Total del Equipo</span>
          </span>
          {selectedSellerId === 'all' && (
            <>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-1 bg-blue-500 rounded-xs inline-block" />
                <span>Jorge Rubio</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-1 bg-purple-500 rounded-xs inline-block" />
                <span>Juan Carranza</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-1 bg-amber-500 rounded-xs inline-block" />
                <span>Rodolfo Q.</span>
              </span>
            </>
          )}
        </div>

        <span className="font-mono text-[11px] text-slate-400">
          Tendencia en tiempo real (Últimos 7 días)
        </span>
      </div>

    </div>
  );
});
