import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Calendar, 
  CheckCircle2, 
  ChevronRight, 
  Clock, 
  DollarSign, 
  FileSpreadsheet, 
  FolderClock, 
  History, 
  RotateCcw, 
  Sparkles, 
  TrendingUp, 
  Users, 
  X 
} from 'lucide-react';
import { DailyProductionLog, Seller } from '../types';
import { 
  formatMonthSpanish, 
  getCurrentMonthString, 
  getOffsetMonthString, 
  getAvailableMonthsList,
  isCurrentMonth 
} from '../utils/calendar';

interface MonthHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedMonth: string; // 'YYYY-MM' or 'all'
  onSelectMonth: (month: string, isDateFilter?: boolean) => void;
  logs: DailyProductionLog[];
  sellers: Seller[];
  onSelectDate?: (date: string) => void;
}

export const MonthHistoryModal: React.FC<MonthHistoryModalProps> = ({
  isOpen,
  onClose,
  selectedMonth,
  onSelectMonth,
  logs,
  sellers,
  onSelectDate,
}) => {
  const currentMonth = getCurrentMonthString();
  const [customMonthInput, setCustomMonthInput] = useState<string>(
    selectedMonth !== 'all' ? selectedMonth : currentMonth
  );
  const [customDateInput, setCustomDateInput] = useState<string>('');

  useEffect(() => {
    if (isOpen && selectedMonth && selectedMonth !== 'all') {
      setCustomMonthInput(selectedMonth);
    }
  }, [isOpen, selectedMonth]);

  // Compute available months from logs and recent months
  const availableMonths = getAvailableMonthsList(logs, currentMonth);

  // Group stats by month
  const getMonthStats = (monthKey: string) => {
    const monthLogs = logs.filter((l) => l.date && l.date.startsWith(monthKey));
    const closedWonLogs = monthLogs.filter(
      (l) => (l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada') && l.amount > 0
    );
    const revenue = closedWonLogs.reduce((sum, l) => sum + l.amount, 0);
    const dealsCount = closedWonLogs.length;
    const activitiesCount = monthLogs.length;

    // Top seller of that month
    const sellerRevenues: Record<string, number> = {};
    closedWonLogs.forEach((l) => {
      sellerRevenues[l.sellerId] = (sellerRevenues[l.sellerId] || 0) + l.amount;
    });

    let topSellerName = 'Sin cierres';
    let topSellerRev = 0;
    Object.entries(sellerRevenues).forEach(([sId, amount]) => {
      if (amount > topSellerRev) {
        topSellerRev = amount;
        topSellerName = sellers.find((s) => s.id === sId)?.name || sId;
      }
    });

    return {
      revenue,
      dealsCount,
      activitiesCount,
      topSellerName,
      topSellerRev,
      hasLogs: monthLogs.length > 0,
    };
  };

  const handlePickMonth = (monthKey: string) => {
    onSelectMonth(monthKey, false);
    onClose();
  };

  const handlePickCustomDate = () => {
    if (customDateInput && onSelectDate) {
      const monthOfDate = customDateInput.substring(0, 7);
      onSelectMonth(monthOfDate, true);
      onSelectDate(customDateInput);
      onClose();
    }
  };

  const currentMonthStats = getMonthStats(currentMonth);

  // Past months (excluding current month)
  const pastMonths = availableMonths.filter((m) => m !== currentMonth);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
          {/* Backdrop with fade in/out */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={onClose}
          />
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', damping: 26, stiffness: 360, duration: 0.25 }}
            className="relative bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh] z-10"
            onClick={(e) => e.stopPropagation()}
          >
        
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-cyan-300">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                <span>Histórico Mensual & Calendario de Cierre</span>
                <span className="px-2 py-0.5 rounded-full text-3xs font-extrabold bg-cyan-500/20 border border-cyan-400/40 text-cyan-300">
                  Regla 1ro de Mes
                </span>
              </h2>
              <p className="text-xs text-indigo-200/80 mt-0.5">
                Revisa los meses anteriores sin alterar los contadores del mes en curso.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Informative Rule Strip */}
        <div className="bg-indigo-50/80 border-b border-indigo-100 px-5 py-3 flex items-start gap-2.5 text-xs text-indigo-950">
          <History className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <span className="font-bold text-indigo-900">Funcionamiento de Reinicio Mensual:</span> El 1ro de cada mes (a las 00:01 horas), el reporte en curso se inicia en <strong>$0.00</strong> para el nuevo periodo. Todos los meses anteriores se preservan automáticamente en este historial para su consulta en cualquier momento.
          </div>
        </div>

        {/* Body Content */}
        <div className="p-5 overflow-y-auto space-y-5">
          
          {/* Active / Current Month Card */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                <span>Mes en Curso (Activo)</span>
              </h3>
              {isCurrentMonth(selectedMonth) && (
                <span className="text-3xs font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                  ✓ Seleccionado Actualmente
                </span>
              )}
            </div>

            <div 
              onClick={() => handlePickMonth(currentMonth)}
              className={`p-4 rounded-xl border-2 transition-all cursor-pointer ${
                isCurrentMonth(selectedMonth)
                  ? 'border-emerald-500 bg-emerald-50/50 shadow-xs ring-1 ring-emerald-500/30'
                  : 'border-slate-200 bg-white hover:border-indigo-400 hover:shadow-xs'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-extrabold text-slate-900">
                      {formatMonthSpanish(currentMonth)}
                    </span>
                    <span className="text-2xs font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                      Mes en curso
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Ciclo comercial activo. Inició en $0 el día 1 de este mes.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-xs text-slate-400 font-medium">Facturado este mes:</div>
                    <div className="text-base font-black font-mono text-emerald-700 tabular-nums">
                      ${currentMonthStats.revenue.toLocaleString('es-ES')} USD
                    </div>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePickMonth(currentMonth);
                    }}
                    className="px-3 py-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors flex items-center gap-1 shrink-0 shadow-2xs"
                  >
                    <span>Ver Mes Actual</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Past Months (Historical Archives) */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <FolderClock className="w-3.5 h-3.5 text-indigo-600" />
                <span>Meses Anteriores (Histórico Guardado)</span>
              </h3>
              <span className="text-2xs text-slate-400 font-medium">
                {pastMonths.length} periodo{pastMonths.length !== 1 ? 's' : ''} registrado{pastMonths.length !== 1 ? 's' : ''}
              </span>
            </div>

            <div className="space-y-2.5">
              {pastMonths.map((monthKey) => {
                const stats = getMonthStats(monthKey);
                const isSelected = selectedMonth === monthKey;

                return (
                  <div
                    key={monthKey}
                    onClick={() => handlePickMonth(monthKey)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-50/60 shadow-xs ring-1 ring-indigo-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 font-bold text-xs shrink-0">
                          <Calendar className="w-4 h-4 text-slate-500" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">
                              {formatMonthSpanish(monthKey)}
                            </span>
                            <span className="text-3xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                              Histórico Cerrado
                            </span>
                            {isSelected && (
                              <span className="text-3xs font-bold px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                                Seleccionado
                              </span>
                            )}
                          </div>
                          <div className="text-2xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                            <span>{stats.dealsCount} ventas cerradas</span>
                            <span>·</span>
                            <span>{stats.activitiesCount} actividades registradas</span>
                            {stats.topSellerRev > 0 && (
                              <>
                                <span>·</span>
                                <span className="text-indigo-600 font-medium">Líder: {stats.topSellerName}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-end sm:self-auto">
                        <div className="text-right">
                          <div className="text-xs font-mono font-bold text-slate-900 tabular-nums">
                            ${stats.revenue.toLocaleString('es-ES')} USD
                          </div>
                          <span className="text-3xs text-slate-400">Total facturado</span>
                        </div>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handlePickMonth(monthKey);
                          }}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 shrink-0 ${
                            isSelected
                              ? 'bg-indigo-600 text-white'
                              : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span>{isSelected ? 'Revisando' : 'Revisar Mes'}</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick Custom Picker / Date Picker */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <span>Otras Opciones de Consulta de Calendario</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              
              {/* Select ANY Month (Year-Month input) */}
              <div className="bg-white p-3 rounded-lg border border-slate-200">
                <label className="block text-2xs font-semibold text-slate-500 mb-1">
                  Elegir cualquier mes y año del calendario:
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="month"
                    value={customMonthInput}
                    onChange={(e) => setCustomMonthInput(e.target.value)}
                    className="flex-1 text-xs px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-800 font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  />
                  <button
                    onClick={() => {
                      if (customMonthInput) handlePickMonth(customMonthInput);
                    }}
                    className="px-2.5 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors"
                  >
                    Ir
                  </button>
                </div>
              </div>

              {/* Select Specific Day */}
              {onSelectDate && (
                <div className="bg-white p-3 rounded-lg border border-slate-200">
                  <label className="block text-2xs font-semibold text-slate-500 mb-1">
                    O consultar un día específico del calendario:
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={customDateInput}
                      onChange={(e) => setCustomDateInput(e.target.value)}
                      className="flex-1 text-xs px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-800 font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    />
                    <button
                      disabled={!customDateInput}
                      onClick={handlePickCustomDate}
                      className="px-2.5 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg transition-colors"
                    >
                      Filtrar Día
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* View All Months Consolidated Option */}
            <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-2xs text-slate-500">
                ¿Deseas sumar todos los meses históricos juntos en lugar de revisar un solo mes?
              </span>
              <button
                onClick={() => handlePickMonth('all')}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 underline flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>Ver Histórico Global (Suma todos los meses)</span>
              </button>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <div className="text-2xs text-slate-500">
            Periodo visualizado actualmente: <strong className="text-slate-800 font-bold">{formatMonthSpanish(selectedMonth)}</strong>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>

        </motion.div>
      </div>
    )}
  </AnimatePresence>
);
};
