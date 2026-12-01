import React, { useState, useMemo } from 'react';
import { 
  Activity, 
  ArrowDownToLine, 
  Check, 
  CheckCircle2, 
  ChevronDown, 
  Clock, 
  Copy, 
  DollarSign, 
  ExternalLink, 
  FileSpreadsheet, 
  FileText, 
  Printer, 
  Send, 
  ShieldCheck, 
  ShoppingBag, 
  Sparkles, 
  User, 
  Users, 
  X, 
  XCircle,
  AlertTriangle
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { DailyProductionLog, Seller, Client, SellerId, CompanyFilter } from '../types';
import { 
  getRepStatusToday, 
  generateDailyWhatsAppExecutiveReport, 
  getEcuadorDateString, 
  getEcuadorTimeString, 
  getEcuadorDateTime 
} from '../utils/whatsapp';

interface RealTimeDailyMetricsPanelProps {
  sellers: Seller[];
  logs: DailyProductionLog[];
  clients: Client[];
  onOpenLogModal: (sellerId?: string, clientId?: string) => void;
  selectedCompany?: CompanyFilter;
  selectedSellerId?: SellerId | 'all';
}

export const RealTimeDailyMetricsPanel: React.FC<RealTimeDailyMetricsPanelProps> = ({
  sellers,
  logs,
  clients,
  onOpenLogModal,
  selectedCompany = 'all',
  selectedSellerId = 'all',
}) => {
  const ecuadorNow = getEcuadorDateTime();
  const todayDateStr = ecuadorNow.dateStr;
  const currentTimeStr = ecuadorNow.timeStr;

  // Filter sellers by company if company filter is active
  const filteredSellers = useMemo(() => {
    return sellers.filter((s) => {
      if (selectedCompany !== 'all') {
        const co = s.dealerCompany || (s.id === 'rodolfo' ? 'Lanzoty' : 'Surmotor');
        if (co !== selectedCompany) return false;
      }
      if (selectedSellerId !== 'all') {
        return s.id === selectedSellerId;
      }
      return true;
    });
  }, [sellers, selectedCompany, selectedSellerId]);

  // Logs strictly belonging to today with positive sales/approvals
  const todayLogs = useMemo(() => {
    return logs.filter(
      (l) => l.date === todayDateStr && (l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada') && l.amount > 0
    );
  }, [logs, todayDateStr]);

  // Overall Team stats for today
  const teamTotalRevenue = useMemo(() => {
    return todayLogs
      .filter((l) => {
        if (selectedCompany !== 'all') {
          const seller = sellers.find((s) => s.id === l.sellerId);
          const co = seller?.dealerCompany || (l.sellerId === 'rodolfo' ? 'Lanzoty' : 'Surmotor');
          return co === selectedCompany;
        }
        if (selectedSellerId !== 'all') {
          return l.sellerId === selectedSellerId;
        }
        return true;
      })
      .reduce((sum, l) => sum + l.amount, 0);
  }, [todayLogs, selectedCompany, selectedSellerId, sellers]);

  const teamTotalDealsCount = useMemo(() => {
    return todayLogs.filter((l) => {
      if (selectedCompany !== 'all') {
        const seller = sellers.find((s) => s.id === l.sellerId);
        const co = seller?.dealerCompany || (l.sellerId === 'rodolfo' ? 'Lanzoty' : 'Surmotor');
        return co === selectedCompany;
      }
      if (selectedSellerId !== 'all') {
        return l.sellerId === selectedSellerId;
      }
      return true;
    }).length;
  }, [todayLogs, selectedCompany, selectedSellerId, sellers]);

  const teamAverageTicket = teamTotalDealsCount > 0 ? Math.round(teamTotalRevenue / teamTotalDealsCount) : 0;

  // Track expanded client details per seller
  const [expandedSellerClients, setExpandedSellerClients] = useState<Record<string, boolean>>({
    jorge: true,
    juan: true,
    rodolfo: true,
  });

  const toggleSellerClients = (sellerId: string) => {
    setExpandedSellerClients((prev) => ({
      ...prev,
      [sellerId]: !prev[sellerId],
    }));
  };

  // State for summary modal & notification feedback
  const [isSummaryModalOpen, setIsSummaryModalOpen] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(false);

  // Group today's logs for each seller and breakdown by client
  const sellerMetrics = useMemo(() => {
    return filteredSellers.map((seller) => {
      const sLogs = todayLogs.filter((l) => l.sellerId === seller.id);
      const totalRevenue = sLogs.reduce((sum, l) => sum + l.amount, 0);
      const salesCount = sLogs.length;
      const averageTicket = salesCount > 0 ? Math.round(totalRevenue / salesCount) : 0;
      const repStatus = getRepStatusToday(seller, logs, todayDateStr, ecuadorNow);

      // Group sales by client / insurance company
      const clientMap = new Map<
        string,
        {
          clientId: string;
          clientName: string;
          clientCompany: string;
          totalAmount: number;
          dealsCount: number;
          logs: DailyProductionLog[];
        }
      >();

      sLogs.forEach((log) => {
        const key = log.clientCompany || log.clientName || 'Cliente';
        const existing = clientMap.get(key) || {
          clientId: log.clientId,
          clientName: log.clientName,
          clientCompany: key,
          totalAmount: 0,
          dealsCount: 0,
          logs: [],
        };

        existing.totalAmount += log.amount;
        existing.dealsCount += 1;
        existing.logs.push(log);
        clientMap.set(key, existing);
      });

      const clientBreakdown = Array.from(clientMap.values()).sort((a, b) => b.totalAmount - a.totalAmount);

      return {
        seller,
        totalRevenue,
        salesCount,
        averageTicket,
        repStatus,
        sLogs,
        clientBreakdown,
      };
    });
  }, [filteredSellers, todayLogs, logs, todayDateStr, ecuadorNow]);

  // Export Daily Summary to CSV / Excel
  const handleExportCSV = () => {
    const csvRows: string[][] = [
      ['REPORTE DIARIO RESUMIDO DE VENTAS Y APROBACIONES - VENTASSYNC CRM'],
      [`Fecha de Corte: ${todayDateStr}`, `Hora de Generación: ${currentTimeStr} (America/Guayaquil)`],
      [''],
      ['--- RESUMEN EJECUTIVO GENERAL DEL DÍA ---'],
      ['Ventas Totales del Equipo (USD)', `$${teamTotalRevenue.toLocaleString('es-ES')}`],
      ['Operaciones / Cierres del Día', `${teamTotalDealsCount}`],
      ['Ticket Promedio del Día (USD)', `$${teamAverageTicket.toLocaleString('es-ES')}`],
      [''],
      ['--- DESGLOSE CONSOLIDADO POR VENDEDOR ---'],
      ['Asesor Comercial', 'Concesionaria', 'Estatus Jornada', 'N° Ventas Hoy', 'Total Facturado USD', 'Ticket Promedio USD'],
      ...sellerMetrics.map((sm) => [
        sm.seller.name,
        sm.seller.dealerCompany,
        sm.repStatus.statusLabel,
        sm.salesCount.toString(),
        `$${sm.totalRevenue.toLocaleString('es-ES')}`,
        `$${sm.averageTicket.toLocaleString('es-ES')}`,
      ]),
      [''],
      ['--- DETALLE DE VENTAS Y APROBACIONES POR CLIENTE / ASEGURADORA ---'],
      ['Hora', 'Asesor', 'Cliente / Aseguradora', 'Producto / Póliza', 'Monto USD', 'Estado', 'Notas'],
      ...todayLogs.map((l) => [
        l.time,
        sellers.find((s) => s.id === l.sellerId)?.name || l.sellerId,
        l.clientCompany || l.clientName,
        l.productService || 'Cotización Aprobada',
        `$${l.amount.toLocaleString('es-ES')}`,
        'Aprobado / Cerrado',
        l.notes ? `"${l.notes.replace(/"/g, '""')}"` : 'Sin observaciones',
      ]),
    ];

    const csvContent = '\uFEFF' + csvRows.map((e) => e.join(';')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Reporte_Diario_Ventas_${todayDateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Copy Executive Report for WhatsApp
  const handleCopyWhatsApp = () => {
    const text = generateDailyWhatsAppExecutiveReport(sellers, logs, todayDateStr);
    navigator.clipboard.writeText(text).then(() => {
      setCopyFeedback(true);
      setTimeout(() => setCopyFeedback(false), 2500);
    });
  };

  // Print Daily Summary Report
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-6">
      
      {/* HEADER: Live Status & Export Action Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5 animate-pulse text-emerald-600" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 tracking-tight">
                  Panel de Métricas en Tiempo Real
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-3xs font-black bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                  EN VIVO · {currentTimeStr} (UTC-5)
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Ventas del día, facturación en curso y desglose por cliente para cada asesor.
              </p>
            </div>
          </div>
        </div>

        {/* EXPORT ACTION CONTROLS */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Export CSV / Excel */}
          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3 py-1.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
            title="Descargar reporte diario resumido en formato Excel / CSV"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            <span>Exportar CSV</span>
          </button>

          {/* Copy WhatsApp Executive Report */}
          <button
            type="button"
            onClick={handleCopyWhatsApp}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs ${
              copyFeedback 
                ? 'bg-emerald-600 text-white' 
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-300'
            }`}
            title="Copiar reporte diario formateado para WhatsApp"
          >
            {copyFeedback ? (
              <>
                <Check className="w-3.5 h-3.5 text-white" />
                <span>¡Copiado!</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5 text-emerald-600" />
                <span>Reporte WhatsApp</span>
              </>
            )}
          </button>

          {/* Print / Save PDF */}
          <button
            type="button"
            onClick={handlePrint}
            className="px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Imprimir o guardar reporte diario como PDF"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            <span>Imprimir</span>
          </button>

          {/* View Full Summary Modal */}
          <button
            type="button"
            onClick={() => setIsSummaryModalOpen(true)}
            className="px-3 py-1.5 text-xs font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Abrir resumen ejecutivo consolidado del día"
          >
            <FileText className="w-3.5 h-3.5 text-indigo-600" />
            <span>Ver Resumen</span>
          </button>
        </div>
      </div>

      {/* TEAM TOTALS STRIP (TODAY) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80">
        <div>
          <span className="text-3xs font-semibold text-slate-500 uppercase tracking-wider block">
            Ventas Totales Hoy
          </span>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-xl font-extrabold font-mono text-emerald-700 tabular-nums">
              ${teamTotalRevenue.toLocaleString('es-ES')}
            </span>
            <span className="text-3xs font-mono text-slate-500">USD</span>
          </div>
        </div>

        <div>
          <span className="text-3xs font-semibold text-slate-500 uppercase tracking-wider block">
            Operaciones del Día
          </span>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-xl font-extrabold font-mono text-slate-900 tabular-nums">
              {teamTotalDealsCount}
            </span>
            <span className="text-3xs font-sans text-slate-500">cierres</span>
          </div>
        </div>

        <div>
          <span className="text-3xs font-semibold text-slate-500 uppercase tracking-wider block">
            Ticket Promedio Hoy
          </span>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-xl font-extrabold font-mono text-indigo-700 tabular-nums">
              ${teamAverageTicket.toLocaleString('es-ES')}
            </span>
            <span className="text-3xs font-mono text-slate-500">USD</span>
          </div>
        </div>

        <div>
          <span className="text-3xs font-semibold text-slate-500 uppercase tracking-wider block">
            Estado de Jornada
          </span>
          <div className="mt-1 flex items-center gap-1.5">
            <span className="text-xs font-bold text-slate-800">
              {sellerMetrics.filter((sm) => sm.repStatus.statusKey === 'al_dia').length} de {sellerMetrics.length}
            </span>
            <span className="text-3xs px-2 py-0.5 rounded-md font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              Al Día
            </span>
          </div>
        </div>
      </div>

      {/* REAL-TIME SELLER CARDS GRID */}
      <div className={`grid grid-cols-1 ${sellerMetrics.length === 1 ? 'md:grid-cols-1 max-w-xl mx-auto' : sellerMetrics.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'} gap-5`}>
        {sellerMetrics.map((sm) => {
          const { seller, totalRevenue, salesCount, averageTicket, repStatus, clientBreakdown } = sm;
          const isUpToDate = repStatus.statusKey === 'al_dia';
          const isZeroSales = repStatus.statusKey === 'cero_ventas';
          const isPending = repStatus.statusKey === 'pendiente';
          const isNonWorking = repStatus.statusKey === 'no_laborable';
          const isExpanded = expandedSellerClients[seller.id] ?? true;

          return (
            <div
              key={seller.id}
              className={`rounded-2xl border transition-all p-4 flex flex-col justify-between ${
                isUpToDate
                  ? 'bg-white border-emerald-300 shadow-xs ring-1 ring-emerald-500/15'
                  : isZeroSales
                    ? 'bg-rose-50/20 border-rose-200 shadow-xs'
                    : 'bg-white border-slate-200 shadow-xs'
              }`}
            >
              <div>
                {/* Seller Info Header */}
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3 min-w-0">
                    {seller.avatar ? (
                      <img
                        src={seller.avatar}
                        alt={seller.name}
                        className="w-11 h-11 rounded-full object-cover border-2 border-white shadow-xs shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 font-bold shrink-0">
                        {seller.name.slice(0, 2)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 text-sm truncate flex items-center gap-1.5">
                        <span>{seller.name}</span>
                      </div>
                      <div className="text-3xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <span className="font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.2 rounded">
                          {seller.dealerCompany}
                        </span>
                        <span>·</span>
                        <span>{seller.phone}</span>
                      </div>
                    </div>
                  </div>

                  {/* Status Badge */}
                  <div>
                    {isUpToDate && (
                      <span className="inline-flex items-center gap-1 text-3xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 px-2 py-0.8 rounded-full">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>Al Día</span>
                      </span>
                    )}
                    {isPending && (
                      <span className="inline-flex items-center gap-1 text-3xs font-bold text-amber-800 bg-amber-50 border border-amber-300 px-2 py-0.8 rounded-full">
                        <Clock className="w-3 h-3 text-amber-600" />
                        <span>Pendiente</span>
                      </span>
                    )}
                    {isZeroSales && (
                      <span className="inline-flex items-center gap-1 text-3xs font-bold text-rose-800 bg-rose-50 border border-rose-300 px-2 py-0.8 rounded-full">
                        <XCircle className="w-3 h-3 text-rose-600" />
                        <span>Cero Ventas</span>
                      </span>
                    )}
                    {isNonWorking && (
                      <span className="inline-flex items-center gap-1 text-3xs font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.8 rounded-full">
                        <span>No Laborable</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* REAL-TIME STATS FOR TODAY */}
                <div className="grid grid-cols-2 gap-2.5 my-3.5">
                  {/* Total Ventas del Día */}
                  <div className="bg-slate-50/80 p-2.5 rounded-xl border border-slate-200/80">
                    <span className="text-3xs font-semibold text-slate-500 uppercase tracking-wider block">
                      Ventas del Día
                    </span>
                    <div className="mt-1 flex items-baseline gap-1">
                      <span className="text-lg font-black font-mono text-slate-900 tabular-nums">
                        {salesCount}
                      </span>
                      <span className="text-3xs font-semibold text-slate-500">
                        {salesCount === 1 ? 'operación' : 'operaciones'}
                      </span>
                    </div>
                  </div>

                  {/* Valor Total de Ventas del Día */}
                  <div className="bg-emerald-50/40 p-2.5 rounded-xl border border-emerald-200/80">
                    <span className="text-3xs font-semibold text-emerald-800 uppercase tracking-wider block">
                      Valor Total Hoy
                    </span>
                    <div className="mt-1 flex items-baseline gap-1">
                      <span className="text-lg font-black font-mono text-emerald-700 tabular-nums">
                        ${totalRevenue.toLocaleString('es-ES')}
                      </span>
                      <span className="text-3xs font-mono text-emerald-800">USD</span>
                    </div>
                  </div>
                </div>

                {/* DESGLOSE DE LAS VENTAS POR CLIENTE */}
                <div className="mt-3 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Desglose por Cliente ({clientBreakdown.length})</span>
                    </span>
                    {clientBreakdown.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleSellerClients(seller.id)}
                        className="text-3xs font-semibold text-slate-500 hover:text-slate-800 flex items-center gap-0.5 cursor-pointer"
                      >
                        <span>{isExpanded ? 'Ocultar' : 'Mostrar'}</span>
                        <ChevronDown className={`w-3 h-3 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                      </button>
                    )}
                  </div>

                  {/* Client Breakdown List */}
                  {salesCount === 0 ? (
                    <div className="p-3 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-center">
                      <p className="text-3xs text-slate-500 italic">
                        {isZeroSales 
                          ? 'Cero ventas registradas al corte de las 17:01.' 
                          : 'Sin ventas registradas en la jornada de hoy.'}
                      </p>
                    </div>
                  ) : isExpanded ? (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {clientBreakdown.map((cb) => (
                        <div
                          key={cb.clientCompany}
                          className="bg-slate-50/90 rounded-xl p-2.5 border border-slate-200/80 text-xs shadow-2xs hover:border-indigo-300 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 text-xs truncate">
                              {cb.clientCompany}
                            </span>
                            <span className="font-mono font-bold text-emerald-700 text-xs shrink-0">
                              +${cb.totalAmount.toLocaleString('es-ES')} USD
                            </span>
                          </div>

                          {/* Individual items/approvals for this client */}
                          <div className="mt-1.5 pt-1.5 border-t border-slate-200/60 space-y-1">
                            {cb.logs.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between text-3xs text-slate-600"
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="font-mono text-slate-400 font-semibold">{item.time}</span>
                                  <span className="truncate">{item.productService || 'Cotización Aprobada'}</span>
                                </div>
                                <span className="font-mono font-semibold text-slate-800 shrink-0">
                                  ${item.amount.toLocaleString('es-ES')}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-2 bg-slate-50 rounded-lg text-center text-3xs text-slate-500">
                      <span>{clientBreakdown.length} cliente(s) con ventas registradas hoy.</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Card Footer: Action button */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-3xs text-slate-400">
                  {salesCount > 0 ? `Promedio: $${averageTicket.toLocaleString('es-ES')} / venta` : 'Pendiente de reporte'}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenLogModal(seller.id)}
                  className="text-2xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                >
                  + Registrar Venta
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* SUMMARY MODAL: Interactive Full Executive Report */}
      <AnimatePresence>
        {isSummaryModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
              onClick={() => setIsSummaryModalOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              transition={{ type: 'spring', damping: 26, stiffness: 360, duration: 0.25 }}
              className="relative bg-white rounded-2xl max-w-3xl w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh] z-10"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 text-white flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-cyan-300">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white tracking-tight">
                      Reporte Diario Resumido de Ventas
                    </h3>
                    <p className="text-xs text-indigo-200/80 mt-0.5">
                      Jornada: {todayDateStr} · Corte oficial de jornada y producción por cliente.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsSummaryModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-5 overflow-y-auto space-y-5 text-xs">
                {/* Executive Summary Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                  <div>
                    <span className="text-3xs text-slate-500 uppercase font-semibold block">Total Facturado</span>
                    <span className="text-lg font-bold font-mono text-emerald-700">
                      ${teamTotalRevenue.toLocaleString('es-ES')} USD
                    </span>
                  </div>
                  <div>
                    <span className="text-3xs text-slate-500 uppercase font-semibold block">Total Operaciones</span>
                    <span className="text-lg font-bold font-mono text-slate-900">
                      {teamTotalDealsCount} cierres
                    </span>
                  </div>
                  <div>
                    <span className="text-3xs text-slate-500 uppercase font-semibold block">Ticket Promedio</span>
                    <span className="text-lg font-bold font-mono text-indigo-700">
                      ${teamAverageTicket.toLocaleString('es-ES')} USD
                    </span>
                  </div>
                  <div>
                    <span className="text-3xs text-slate-500 uppercase font-semibold block">Asesores al Día</span>
                    <span className="text-lg font-bold font-mono text-emerald-700">
                      {sellerMetrics.filter((sm) => sm.repStatus.statusKey === 'al_dia').length} / {sellerMetrics.length}
                    </span>
                  </div>
                </div>

                {/* Sellers Table */}
                <div>
                  <h4 className="font-bold text-slate-900 text-xs mb-2">
                    Consolidado de Vendedores del Día
                  </h4>
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold text-3xs uppercase">
                        <tr>
                          <th className="py-2.5 px-3">Vendedor</th>
                          <th className="py-2.5 px-3">Concesionaria</th>
                          <th className="py-2.5 px-3 text-center">Estatus</th>
                          <th className="py-2.5 px-3 text-right">Ventas Hoy</th>
                          <th className="py-2.5 px-3 text-right">Monto Total USD</th>
                          <th className="py-2.5 px-3 text-right">Ticket Promedio</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sellerMetrics.map((sm) => (
                          <tr key={sm.seller.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3 font-semibold text-slate-900">
                              {sm.seller.name}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">
                              {sm.seller.dealerCompany}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-3xs font-bold ${
                                  sm.repStatus.statusKey === 'al_dia'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : sm.repStatus.statusKey === 'cero_ventas'
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {sm.repStatus.statusLabel}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-semibold">
                              {sm.salesCount}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                              ${sm.totalRevenue.toLocaleString('es-ES')}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                              ${sm.averageTicket.toLocaleString('es-ES')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Clients Table */}
                <div>
                  <h4 className="font-bold text-slate-900 text-xs mb-2">
                    Detalle de Ventas por Cliente en el Día
                  </h4>
                  {todayLogs.length === 0 ? (
                    <div className="p-4 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-center text-slate-500">
                      No hay ventas registradas aún en el día de hoy ({todayDateStr}).
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold text-3xs uppercase">
                          <tr>
                            <th className="py-2.5 px-3">Hora</th>
                            <th className="py-2.5 px-3">Vendedor</th>
                            <th className="py-2.5 px-3">Cliente / Aseguradora</th>
                            <th className="py-2.5 px-3">Póliza / Producto</th>
                            <th className="py-2.5 px-3 text-right">Monto Aprobado</th>
                            <th className="py-2.5 px-3">Notas</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {todayLogs.map((l) => (
                            <tr key={l.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 font-mono text-slate-500 whitespace-nowrap">
                                {l.time}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                                {sellers.find((s) => s.id === l.sellerId)?.name || l.sellerId}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-indigo-950">
                                {l.clientCompany || l.clientName}
                              </td>
                              <td className="py-2.5 px-3 text-slate-700">
                                {l.productService || 'Cotización Aprobada'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                                ${l.amount.toLocaleString('es-ES')} USD
                              </td>
                              <td className="py-2.5 px-3 text-slate-500 italic max-w-xs truncate">
                                {l.notes || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* Modal Footer with Export Actions */}
              <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="px-3.5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Descargar Excel / CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyWhatsApp}
                    className="px-3.5 py-2 text-xs font-bold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copiar para WhatsApp</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsSummaryModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
