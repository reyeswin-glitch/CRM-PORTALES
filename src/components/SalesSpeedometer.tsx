import React from 'react';
import { Gauge, Target, TrendingUp, DollarSign } from 'lucide-react';

interface SalesSpeedometerProps {
  currentSales: number;
  targetSales: number;
  sellerName?: string;
}

export const SalesSpeedometer: React.FC<SalesSpeedometerProps> = React.memo(({
  currentSales,
  targetSales = 70000,
  sellerName,
}) => {
  const percentage = targetSales > 0 ? (currentSales / targetSales) * 100 : 0;
  const clampedPercentage = Math.min(120, Math.max(0, percentage));

  // Gauge geometry
  const cx = 160;
  const cy = 135;
  const r = 105;
  const strokeWidth = 18;

  // Angle in radians: 0% is PI (180 deg, left), 100% is 0 rad (0 deg, right)
  // We clamp visual rotation between 0% and 100% (or up to 110% over-achievement)
  const visualPct = Number.isFinite(clampedPercentage) ? Math.min(100, Math.max(0, clampedPercentage)) : 0;
  const needleAngleRad = Math.PI - (visualPct / 100) * Math.PI;

  // Needle tip coordinates
  const needleLength = 80;
  const needleTipX = Number.isFinite(needleAngleRad) ? cx + needleLength * Math.cos(needleAngleRad) : cx;
  const needleTipY = Number.isFinite(needleAngleRad) ? cy - needleLength * Math.sin(needleAngleRad) : cy - needleLength;

  // Active arc end coordinates
  const activeEndX = Number.isFinite(needleAngleRad) ? cx + r * Math.cos(needleAngleRad) : cx - r;
  const activeEndY = Number.isFinite(needleAngleRad) ? cy - r * Math.sin(needleAngleRad) : cy;

  // SVG large arc flag: if visualPct > 50, large arc flag is 0 because we sweep upper semicircle
  // Full background arc from (cx - r, cy) to (cx + r, cy)
  const bgArc = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  
  // Active progress arc
  const activeArc = visualPct > 0.5 
    ? `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${activeEndX} ${activeEndY}` 
    : '';

  // Determine color theme based on percentage
  const getSpeedometerStatus = (pct: number) => {
    if (pct >= 100) {
      return {
        label: 'Meta Cumplida (100%+)',
        color: '#10b981', // emerald
        textColor: 'text-emerald-700',
        bgColor: 'bg-emerald-50',
        borderColor: 'border-emerald-200',
      };
    }
    if (pct >= 70) {
      return {
        label: 'Ritmo Acelerado (Óptimo)',
        color: '#059669',
        textColor: 'text-emerald-600',
        bgColor: 'bg-emerald-50/70',
        borderColor: 'border-emerald-200',
      };
    }
    if (pct >= 35) {
      return {
        label: 'Ritmo Moderado (En Curso)',
        color: '#f59e0b', // amber
        textColor: 'text-amber-600',
        bgColor: 'bg-amber-50',
        borderColor: 'border-amber-200',
      };
    }
    return {
      label: 'Inicio de Período / Acelerar',
      color: '#ef4444', // red
      textColor: 'text-rose-600',
      bgColor: 'bg-rose-50',
      borderColor: 'border-rose-200',
    };
  };

  const status = getSpeedometerStatus(percentage);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col justify-between h-full">
      {/* Header */}
      <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
            <Gauge className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 leading-tight">
              Velocímetro de Avance Comercial
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {sellerName ? `Objetivo para ${sellerName}` : 'Objetivo Mensual General (70.000 USD)'}
            </p>
          </div>
        </div>

        <span className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${status.bgColor} ${status.textColor} ${status.borderColor} shrink-0`}>
          {status.label}
        </span>
      </div>

      {/* Speedometer Gauge Visual */}
      <div className="relative flex flex-col items-center justify-center pt-3 my-auto">
        <svg
          viewBox="0 0 320 170"
          className="w-full max-w-[280px] sm:max-w-[320px] overflow-hidden"
        >
          <defs>
            {/* Gradient for progress arc */}
            <linearGradient id="speedometerGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="35%" stopColor="#f59e0b" />
              <stop offset="70%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>

            <filter id="needleShadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="2" stdDeviation="2" floodOpacity="0.25" />
            </filter>
          </defs>

          {/* Background Track Arc */}
          <path
            d={bgArc}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />

          {/* Color Indicator Zones (Segment guides) */}
          {/* Zone 1: 0 - 33% (Red) */}
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx - r * 0.5} ${cy - r * 0.866}`}
            fill="none"
            stroke="#fecdd3"
            strokeWidth={4}
          />
          {/* Zone 2: 33 - 66% (Amber) */}
          <path
            d={`M ${cx - r * 0.5} ${cy - r * 0.866} A ${r} ${r} 0 0 1 ${cx + r * 0.5} ${cy - r * 0.866}`}
            fill="none"
            stroke="#fde68a"
            strokeWidth={4}
          />
          {/* Zone 3: 66 - 100% (Emerald) */}
          <path
            d={`M ${cx + r * 0.5} ${cy - r * 0.866} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke="#a7f3d0"
            strokeWidth={4}
          />

          {/* Active Progress Arc */}
          {activeArc && (
            <path
              d={activeArc}
              fill="none"
              stroke="url(#speedometerGrad)"
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              className="transition-all duration-700 ease-out"
            />
          )}

          {/* Ticks and Markings */}
          {/* 0% */}
          <text x={cx - r - 2} y={cy + 18} fontSize="10" fill="#64748b" textAnchor="middle" fontWeight="bold">
            0%
          </text>
          {/* 50% */}
          <text x={cx} y={cy - r - 8} fontSize="10" fill="#64748b" textAnchor="middle" fontWeight="bold">
            50%
          </text>
          {/* 100% */}
          <text x={cx + r + 2} y={cy + 18} fontSize="10" fill="#10b981" textAnchor="middle" fontWeight="bold">
            100%
          </text>

          {/* Needle */}
          <g filter="url(#needleShadow)" className="transition-all duration-700 ease-out">
            <line
              x1={cx}
              y1={cy}
              x2={needleTipX}
              y2={needleTipY}
              stroke="#0f172a"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            {/* Needle accent line */}
            <line
              x1={cx}
              y1={cy}
              x2={needleTipX}
              y2={needleTipY}
              stroke={status.color}
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>

          {/* Center Pivot Hub */}
          <circle cx={cx} cy={cy} r="10" fill="#0f172a" />
          <circle cx={cx} cy={cy} r="5" fill="#f8fafc" />
          <circle cx={cx} cy={cy} r="2.5" fill={status.color} />
        </svg>

        {/* Digital Speedometer Readout */}
        <div className="mt-[-10px] text-center">
          <div className="text-3xl sm:text-4xl font-black font-mono tracking-tight text-slate-900 tabular-nums">
            {percentage.toFixed(1)}%
          </div>
          <div className="text-xs text-slate-500 font-medium mt-1">
            de la meta mensual completada
          </div>
        </div>
      </div>

      {/* Target & Sales Stats Strip */}
      <div className="mt-5 pt-3.5 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs font-mono">
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col justify-between">
          <span className="text-[11px] text-slate-500 font-sans font-medium block">Ventas Totales</span>
          <span className="text-sm sm:text-base font-bold text-emerald-700 mt-1">
            ${currentSales.toLocaleString('es-ES')} <span className="text-xs font-sans font-normal text-slate-500">USD</span>
          </span>
        </div>

        <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col justify-between">
          <span className="text-[11px] text-slate-500 font-sans font-medium block">Objetivo Mensual</span>
          <span className="text-sm sm:text-base font-bold text-slate-900 mt-1">
            ${targetSales.toLocaleString('es-ES')} <span className="text-xs font-sans font-normal text-slate-500">USD</span>
          </span>
        </div>
      </div>
    </div>
  );
});
