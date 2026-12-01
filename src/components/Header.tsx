import React, { useState, useEffect } from 'react';
import { 
  Building2,
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock, 
  LogOut,
  Menu,
  PlusCircle, 
  Send,
  ShieldCheck,
  X 
} from 'lucide-react';
import { Seller, SellerId, CompanyFilter, NavigationTab } from '../types';
import { isEcuadorWorkday, isEcuadorHoliday, getEcuadorDateString } from '../utils/whatsapp';
import { formatMonthSpanish, formatDateSpanish, isCurrentMonth, shiftDateStr } from '../utils/calendar';

interface HeaderProps {
  sellers?: Seller[];
  selectedSellerId?: SellerId | 'all';
  onSelectSeller?: (id: SellerId | 'all') => void;
  selectedCompany?: CompanyFilter;
  onSelectCompany?: (company: CompanyFilter) => void;
  activeTab: NavigationTab;
  onTabChange: (tab: NavigationTab) => void;
  onOpenLogModal: () => void;
  onOpenAlertModal: () => void;
  onOpenMonthModal?: () => void;
  selectedMonth?: string;
  selectedDate?: string | null;
  onSelectDate?: (date: string | null) => void;
  pendingCount: number;
  isCloudConnected?: boolean;
  userEmail?: string | null;
  onSignOut?: () => void;
}

const NAV_ITEMS: { id: NavigationTab; label: string }[] = [
  { id: 'metrics', label: 'Métricas Individuales' },
  { id: 'goals', label: 'Comparativa de Metas' },
  { id: 'weekly', label: 'Resumen Semanal' },
  { id: 'reports', label: 'Reportes' },
  { id: 'pipeline', label: 'Clientes (CRM)' },
  { id: 'importaciones', label: 'Importaciones' },
];

const HeaderLiveClock: React.FC<{ isCloudConnected?: boolean; variant: 'desktop' | 'mobile' }> = React.memo(({ isCloudConnected = true, variant }) => {
  const [currentTime, setCurrentTime] = useState<Date>(() => new Date());

  useEffect(() => {
    let timer: any = null;

    const startTimer = () => {
      if (!timer) {
        timer = setInterval(() => setCurrentTime(new Date()), 1000);
      }
    };

    const stopTimer = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stopTimer();
      } else {
        setCurrentTime(new Date());
        startTimer();
      }
    };

    if (!document.hidden) {
      startTimer();
    }

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      stopTimer();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const timeFormatted = currentTime.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const isWorkday = isEcuadorWorkday(currentTime);
  const isHoliday = isEcuadorHoliday(currentTime);

  let countdown;
  if (!isWorkday) {
    countdown = {
      label: isHoliday ? 'Feriado Ecuador' : 'Fin de semana',
      isPast: false,
      isWorkday: false,
      diffString: isHoliday ? 'Feriado nacional' : 'Días hábiles: Lun a Vie',
    };
  } else {
    const target = new Date(currentTime);
    target.setHours(17, 0, 0, 0);

    let diffMs = target.getTime() - currentTime.getTime();
    const isPast17 = diffMs <= 0;

    if (isPast17) {
      countdown = {
        label: 'Cierre 17:00 vencido',
        isPast: true,
        isWorkday: true,
        diffString: 'Hora límite alcanzada',
      };
    } else {
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      diffMs -= diffHours * 1000 * 60 * 60;
      const diffMins = Math.floor(diffMs / (1000 * 60));
      diffMs -= diffMins * 1000 * 60;
      const diffSecs = Math.floor(diffMs / 1000);

      const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
      countdown = {
        label: 'Cierre obligatorio 17:00',
        isPast: false,
        isWorkday: true,
        diffString: `${pad(diffHours)}h ${pad(diffMins)}m ${pad(diffSecs)}s`,
      };
    }
  }

  if (variant === 'mobile') {
    return (
      <div className="flex items-center justify-between text-xs pb-2 border-b border-indigo-900/50">
        <div className="flex items-center gap-1.5 text-indigo-200 font-mono">
          <Clock className="w-3.5 h-3.5 text-cyan-400" />
          <span className="tabular-nums font-bold text-white">{timeFormatted}</span>
        </div>
        <span className={`text-2xs font-semibold px-2 py-0.5 rounded-full border ${
          !countdown.isWorkday
            ? 'bg-slate-950/80 border-slate-700 text-slate-400'
            : countdown.isPast 
              ? 'bg-amber-950/80 border-amber-500/40 text-amber-300' 
              : 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
        }`}>
          {!countdown.isWorkday ? 'Lun a Vie' : countdown.isPast ? '⚠️ 17:00' : `${countdown.diffString}`}
        </span>
      </div>
    );
  }

  return (
    <div className="hidden lg:flex items-center gap-2 pl-3 ml-2 border-l border-indigo-800/60 text-xs font-mono">
      <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-900/80 border border-indigo-500/30 text-indigo-200">
        <Clock className="w-3 h-3 text-cyan-400" />
        <span className="tabular-nums font-bold text-white">{timeFormatted}</span>
      </div>
      <span className="text-indigo-400/60">·</span>
      <span className={`text-2xs font-semibold px-2 py-0.5 rounded-full border ${
        !countdown.isWorkday
          ? 'bg-slate-900/60 border-slate-700 text-slate-400'
          : countdown.isPast 
            ? 'bg-amber-950/80 border-amber-500/40 text-amber-300' 
            : 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
      }`}>
        {!countdown.isWorkday
          ? 'Días hábiles: Lun a Vie'
          : countdown.isPast 
            ? '⚠️ Cierre 17:00 activo' 
            : `Cierre 17:00 en ${countdown.diffString}`}
      </span>
      <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-3xs font-extrabold bg-emerald-950/80 border border-emerald-400/50 text-emerald-300">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
        <span>{isCloudConnected ? 'En Línea' : 'Conectando...'}</span>
      </span>
      <span
        title="Cambios protegidos con contraseña de seguridad y bloqueo anti-borrado activo"
        className="hidden 2xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-3xs font-extrabold bg-amber-950/70 border border-amber-400/40 text-amber-200"
      >
        <ShieldCheck className="w-3 h-3 text-amber-300" />
        <span>Protegida</span>
      </span>
    </div>
  );
});

export const Header: React.FC<HeaderProps> = React.memo(({
  selectedCompany = 'all',
  onSelectCompany,
  activeTab,
  onTabChange,
  onOpenLogModal,
  onOpenAlertModal,
  onOpenMonthModal,
  selectedMonth,
  selectedDate = null,
  onSelectDate,
  pendingCount,
  isCloudConnected = true,
  userEmail,
  onSignOut,
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const todayEcuadorStr = getEcuadorDateString();

  const handleMobileNavClick = (tab: NavigationTab) => {
    onTabChange(tab);
    setIsMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 bg-gradient-to-r from-slate-950 via-indigo-950 to-blue-950 text-white border-b border-indigo-500/30 shadow-lg shadow-indigo-950/20 w-full max-w-full">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 w-full">
        
        {/* ROW 1: BRAND, CLOCK, ACTIONS & HAMBURGER */}
        <div className="flex items-center justify-between h-15 sm:h-16 gap-2 sm:gap-3 min-w-0">
          
          {/* Brand & Live Indicator */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink">
            <a 
              href="#dashboard" 
              onClick={(e) => { 
                e.preventDefault(); 
                onTabChange('metrics'); 
                setIsMobileMenuOpen(false);
              }}
              className="text-base sm:text-lg font-bold tracking-tight text-white flex items-center gap-2 group min-w-0"
            >
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-indigo-500 via-blue-500 to-cyan-400 text-white flex items-center justify-center font-black text-xs sm:text-sm shadow-md shadow-indigo-500/40 ring-1 ring-white/30 group-hover:scale-105 transition-transform shrink-0">
                VS
              </span>
              <div className="flex flex-col min-w-0">
                <span className="leading-tight font-extrabold tracking-tight bg-gradient-to-r from-white via-slate-100 to-indigo-200 bg-clip-text text-transparent truncate text-xs sm:text-base">
                  VentasSync CRM
                </span>
                <span className="text-3xs text-indigo-300 font-medium tracking-wide truncate">
                  Surmotor & Lanzoty
                </span>
              </div>
            </a>

            {/* Live Clock & 17:00 countdown badge (hidden on small screens, visible on lg+) */}
            <HeaderLiveClock isCloudConnected={isCloudConnected} variant="desktop" />
          </div>

          {/* Quick Actions (WA Alerts, Month history, Photos, Add Sale, Company Selector on Mobile) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            
            {/* Desktop Quick Action Buttons */}
            <div className="hidden md:flex items-center gap-1.5">
              {/* WhatsApp 17:00 Alertas */}
              <button
                onClick={onOpenAlertModal}
                title="Configurar y Enviar Alertas WhatsApp 17:00"
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 border shadow-xs cursor-pointer ${
                  pendingCount > 0
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white border-emerald-400/40 shadow-emerald-600/20'
                    : 'bg-slate-900/80 text-slate-300 border-indigo-500/30 hover:bg-slate-800'
                }`}
              >
                <Send className="w-3.5 h-3.5 text-emerald-300" />
                <span className="hidden xl:inline">Alertas WA 17:00</span>
                {pendingCount > 0 && (
                  <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
                )}
              </button>

              {/* Selector de Día Específico (Desktop) */}
              {onSelectDate && (
                <div
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold border shadow-xs transition-all ${
                    selectedDate
                      ? 'bg-cyan-500/20 border-cyan-400 text-white ring-1 ring-cyan-400/50 shadow-cyan-500/20'
                      : 'bg-slate-900/80 border-indigo-500/30 hover:border-cyan-400/50 text-slate-200'
                  }`}
                  title="Cambiar a una fecha específica para ver toda la actividad de ese día"
                >
                  <CalendarDays className={`w-3.5 h-3.5 shrink-0 ${selectedDate ? 'text-cyan-300' : 'text-indigo-300'}`} />
                  {selectedDate ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onSelectDate(shiftDateStr(selectedDate, -1))}
                        className="p-0.5 rounded hover:bg-white/10 text-cyan-200 hover:text-white cursor-pointer"
                        title="Día anterior"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="date"
                        value={selectedDate}
                        onChange={(e) => onSelectDate(e.target.value || null)}
                        aria-label="Seleccionar fecha específica"
                        className="bg-transparent text-xs font-mono font-bold text-white focus:outline-hidden cursor-pointer [color-scheme:dark] w-[114px]"
                      />
                      <button
                        type="button"
                        onClick={() => onSelectDate(shiftDateStr(selectedDate, 1))}
                        className="p-0.5 rounded hover:bg-white/10 text-cyan-200 hover:text-white cursor-pointer"
                        title="Día siguiente"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectDate(null)}
                        className="ml-0.5 p-0.5 rounded bg-slate-950/60 hover:bg-rose-500/80 text-cyan-200 hover:text-white transition-colors cursor-pointer"
                        title="Quitar filtro de día (volver a vista mensual)"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="hidden xl:inline text-3xs uppercase tracking-wider text-indigo-300 font-bold">Día:</span>
                      <input
                        type="date"
                        value=""
                        onChange={(e) => onSelectDate(e.target.value || null)}
                        aria-label="Seleccionar día específico"
                        className="bg-transparent text-xs font-mono font-semibold text-slate-200 focus:outline-hidden cursor-pointer [color-scheme:dark] w-[112px]"
                      />
                      <button
                        type="button"
                        onClick={() => onSelectDate(todayEcuadorStr)}
                        className="px-1.5 py-0.5 rounded bg-indigo-500/30 hover:bg-cyan-500/40 text-cyan-200 hover:text-white text-3xs font-extrabold transition-colors cursor-pointer"
                        title={`Ver solo actividad de hoy (${todayEcuadorStr})`}
                      >
                        Hoy
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* Calendario / Histórico de Meses */}
              {onOpenMonthModal && (
                <button
                  onClick={onOpenMonthModal}
                  title="Calendario e Histórico de Meses (Reinicia en 0 el 1ro de cada mes)"
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 border shadow-xs cursor-pointer ${
                    selectedMonth && !isCurrentMonth(selectedMonth)
                      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-300 font-extrabold shadow-amber-500/30 ring-1 ring-amber-300'
                      : 'bg-slate-900/80 hover:bg-slate-800 text-slate-200 border-indigo-500/30'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5 text-cyan-300" />
                  <span className="font-semibold">
                    {selectedMonth ? formatMonthSpanish(selectedMonth) : 'Meses'}
                  </span>
                  {selectedMonth && !isCurrentMonth(selectedMonth) ? (
                    <span className="px-1.5 py-0.2 rounded bg-slate-950 text-amber-300 text-3xs font-black">
                      Histórico
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.2 rounded bg-indigo-500/30 text-indigo-200 text-3xs font-semibold">
                      1ro: $0
                    </span>
                  )}
                </button>
              )}
            </div>

            {/* Selector Rápido de Empresa en Móvil (< 768px) */}
            {onSelectCompany && (
              <div className="md:hidden relative flex items-center shrink-0">
                <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-indigo-500/40 text-xs font-bold text-cyan-300 shadow-2xs">
                  <Building2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span className="font-extrabold text-white text-xs truncate max-w-[68px]">
                    {selectedCompany === 'all' ? 'Empresa' : selectedCompany}
                  </span>
                  <ChevronDown className="w-3 h-3 text-indigo-300 shrink-0" />
                </div>
                <select
                  value={selectedCompany || 'all'}
                  onChange={(e) => onSelectCompany(e.target.value as CompanyFilter)}
                  aria-label="Filtrar por empresa"
                  className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                >
                  <option value="all">🏢 Todas las Empresas</option>
                  <option value="Surmotor">🚗 Surmotor</option>
                  <option value="Lanzoty">🚀 Lanzoty</option>
                </select>
              </div>
            )}

            {/* Primary Action Button: Registrar Venta */}
            <button
              onClick={() => {
                onOpenLogModal();
                setIsMobileMenuOpen(false);
              }}
              className="bg-gradient-to-r from-cyan-500 via-indigo-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white text-xs font-bold px-3 sm:px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-md shadow-indigo-500/25 transition-all transform active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Registrar Venta</span>
              <span className="sm:hidden">Venta</span>
            </button>

            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                title={userEmail ? `Cerrar sesión (${userEmail})` : 'Cerrar sesión'}
                className="hidden md:flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-bold bg-slate-900/80 hover:bg-rose-950/90 text-slate-300 hover:text-rose-200 border border-indigo-500/30 hover:border-rose-500/50 transition-all cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Salir</span>
              </button>
            )}

            {/* Mobile & Tablet Hamburger Toggle (< 768px) */}
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label={isMobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
              className="md:hidden p-2 rounded-lg bg-slate-900/80 border border-indigo-500/40 text-indigo-200 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {isMobileMenuOpen ? (
                <X className="w-5 h-5 text-cyan-300" />
              ) : (
                <Menu className="w-5 h-5 text-cyan-300" />
              )}
            </button>
          </div>

        </div>

        {/* ROW 2 DESKTOP (>= 768px): PESTAÑAS PRINCIPALES Y FILTRO POR EMPRESA */}
        <div className="hidden md:flex items-center justify-between gap-3 pb-2.5 pt-0.5">
          {/* Navegación Principal */}
          <nav className="flex items-center gap-1 p-1 bg-slate-900/60 rounded-xl border border-indigo-500/20 backdrop-blur-sm flex-wrap">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === item.id
                    ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-md shadow-indigo-600/30'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Filtro por Empresa (Desktop) */}
          {onSelectCompany && (
            <div className="flex items-center gap-1.5 p-1 bg-slate-900/80 rounded-xl border border-indigo-500/25 shadow-xs shrink-0">
              <div className="flex items-center gap-1 px-2 text-indigo-300 font-extrabold text-xs">
                <Building2 className="w-3.5 h-3.5 text-cyan-400" />
                <span className="text-3xs uppercase tracking-wider text-indigo-400 font-bold hidden xl:inline">Empresa:</span>
              </div>
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'all', label: 'Todas' },
                    { id: 'Surmotor', label: 'Surmotor' },
                    { id: 'Lanzoty', label: 'Lanzoty' },
                  ] as const
                ).map((item) => {
                  const isSelected = (selectedCompany || 'all') === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectCompany(item.id)}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-md shadow-cyan-500/25 ring-1 ring-cyan-300/40'
                          : 'text-slate-300 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* BARRA DE DÍA ACTIVO (visible en todas las pestañas cuando se selecciona un día específico) */}
        {selectedDate && onSelectDate && (
          <div className="mb-2 px-3 py-1.5 rounded-xl bg-cyan-950/80 border border-cyan-400/40 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-cyan-100">
              <CalendarDays className="w-4 h-4 text-cyan-300 shrink-0" />
              <span>
                Actividad filtrada al día: <strong className="text-white font-bold">{formatDateSpanish(selectedDate)}</strong>{' '}
                <span className="font-mono text-cyan-300">({selectedDate})</span>
              </span>
              {activeTab === 'weekly' && (
                <span className="text-3xs px-2 py-0.5 rounded bg-indigo-500/30 text-indigo-100 border border-indigo-400/40 font-semibold">
                  Resumen Semanal: ventana de 7 días terminando en {selectedDate}
                </span>
              )}
              {activeTab === 'importaciones' && (
                <span className="text-3xs px-2 py-0.5 rounded bg-indigo-500/30 text-indigo-100 border border-indigo-400/40 font-semibold">
                  Importaciones: movimientos ocurridos el {selectedDate}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSelectDate(shiftDateStr(selectedDate, -1))}
                className="px-2 py-0.5 rounded bg-slate-900/70 hover:bg-slate-800 text-cyan-200 border border-cyan-500/30 text-2xs font-bold cursor-pointer"
              >
                ← Día anterior
              </button>
              <button
                type="button"
                onClick={() => onSelectDate(shiftDateStr(selectedDate, 1))}
                className="px-2 py-0.5 rounded bg-slate-900/70 hover:bg-slate-800 text-cyan-200 border border-cyan-500/30 text-2xs font-bold cursor-pointer"
              >
                Día siguiente →
              </button>
              <button
                type="button"
                onClick={() => onSelectDate(null)}
                className="px-2.5 py-0.5 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-2xs font-extrabold cursor-pointer flex items-center gap-1"
              >
                <X className="w-3 h-3" />
                <span>Ver mes completo</span>
              </button>
            </div>
          </div>
        )}

      </div>

      {/* MENÚ HAMBURGUESA MÓVIL (< 768px): Pestañas, Filtro por Empresa y Herramientas */}
      {isMobileMenuOpen && (
        <>
          <div 
            className="fixed inset-0 top-15 bg-slate-950/70 backdrop-blur-xs z-30 md:hidden"
            onClick={() => setIsMobileMenuOpen(false)}
          />

          <div className="md:hidden relative z-40 bg-slate-900/98 border-t border-indigo-500/30 shadow-2xl max-h-[calc(100vh-4rem)] overflow-y-auto px-4 py-4 flex flex-col gap-3">
            
            {/* Live Clock / Status on Mobile */}
            <HeaderLiveClock isCloudConnected={isCloudConnected} variant="mobile" />

            {/* Filtro por Empresa en Menú Móvil */}
            {onSelectCompany && (
              <div className="flex flex-col gap-1.5 pb-2.5 border-b border-indigo-900/50">
                <div className="flex items-center justify-between">
                  <span className="text-3xs uppercase tracking-wider font-extrabold text-indigo-400 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Filtrar por Empresa</span>
                  </span>
                  <span className="text-3xs font-bold text-cyan-300">
                    {selectedCompany === 'all' ? 'Todas las Empresas' : selectedCompany}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-950/80 rounded-xl border border-indigo-500/25">
                  {(
                    [
                      { id: 'all', label: 'Todas' },
                      { id: 'Surmotor', label: 'Surmotor' },
                      { id: 'Lanzoty', label: 'Lanzoty' },
                    ] as const
                  ).map((item) => {
                    const isSelected = (selectedCompany || 'all') === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectCompany(item.id);
                          setIsMobileMenuOpen(false);
                        }}
                        className={`py-2 px-2 text-center text-xs font-bold rounded-lg transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-md shadow-cyan-500/25 ring-1 ring-cyan-300/40'
                            : 'text-slate-300 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Pestañas Principales en Pila Vertical */}
            <div className="flex flex-col gap-1.5">
              <span className="text-3xs uppercase tracking-wider font-extrabold text-indigo-400">
                Secciones Principales
              </span>
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  onClick={() => handleMobileNavClick(item.id)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-bold transition-all cursor-pointer flex items-center justify-between ${
                    activeTab === item.id
                      ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-md shadow-indigo-600/30'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                  }`}
                >
                  <span>{item.label}</span>
                  {activeTab === item.id && (
                    <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-sm" />
                  )}
                </button>
              ))}
            </div>

            {/* Línea divisoria que separa las opciones inferiores */}
            <div className="border-t border-indigo-800/60 my-1" />

            {/* Bloque de Acciones Secundarias */}
            <div className="flex flex-col gap-2.5">
              <span className="text-3xs uppercase tracking-wider font-extrabold text-indigo-400">
                Herramientas
              </span>

              {/* Botón Alertas WhatsApp 17:00 */}
              <button
                onClick={() => {
                  onOpenAlertModal();
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-between border cursor-pointer ${
                  pendingCount > 0
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-emerald-400/40'
                    : 'bg-slate-950 text-slate-200 border-indigo-500/30'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Send className="w-4 h-4 text-emerald-400" />
                  <span>Alertas WhatsApp 17:00</span>
                </div>
                {pendingCount > 0 ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-400/30 text-emerald-200 text-2xs font-extrabold animate-pulse">
                    Pendiente
                  </span>
                ) : (
                  <span className="text-3xs text-slate-400">Configurar</span>
                )}
              </button>

              {/* Consultar Día Específico (Móvil) */}
              {onSelectDate && (
                <div className={`w-full p-2.5 rounded-lg border flex flex-col gap-2 ${
                  selectedDate
                    ? 'bg-cyan-950/70 border-cyan-400/50 text-white'
                    : 'bg-slate-950 border-indigo-500/30 text-slate-200'
                }`}>
                  <div className="flex items-center justify-between text-xs font-bold">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="w-4 h-4 text-cyan-300" />
                      <span>Consultar Día Específico</span>
                    </div>
                    {selectedDate && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDate(null);
                          setIsMobileMenuOpen(false);
                        }}
                        className="text-3xs px-2 py-0.5 rounded bg-cyan-500 text-slate-950 font-extrabold cursor-pointer"
                      >
                        Ver Mes
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={selectedDate || ''}
                      onChange={(e) => {
                        onSelectDate(e.target.value || null);
                        setIsMobileMenuOpen(false);
                      }}
                      className="flex-1 bg-slate-900 border border-indigo-500/40 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white [color-scheme:dark]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onSelectDate(todayEcuadorStr);
                        setIsMobileMenuOpen(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                    >
                      Hoy
                    </button>
                  </div>
                </div>
              )}

              {/* Botón Calendario / Histórico de Meses */}
              {onOpenMonthModal && (
                <button
                  onClick={() => {
                    onOpenMonthModal();
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-between border cursor-pointer ${
                    selectedMonth && !isCurrentMonth(selectedMonth)
                      ? 'bg-amber-500 text-slate-950 border-amber-300'
                      : 'bg-slate-950 text-slate-200 border-indigo-500/30'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-cyan-300" />
                    <span>Histórico de Meses / Reinicio</span>
                  </div>
                  <span className="text-2xs font-mono font-bold">
                    {selectedMonth ? formatMonthSpanish(selectedMonth) : 'Mes'}
                  </span>
                </button>
              )}

              {/* Botón Registrar Venta dentro del menú móvil */}
              <button
                onClick={() => {
                  onOpenLogModal();
                  setIsMobileMenuOpen(false);
                }}
                className="w-full mt-1 bg-gradient-to-r from-cyan-500 via-indigo-500 to-purple-600 text-white text-xs font-extrabold py-2.5 px-3 rounded-lg flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Registrar Venta</span>
              </button>

              {onSignOut && (
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onSignOut();
                  }}
                  className="w-full py-2.5 px-3 rounded-lg bg-rose-950/70 hover:bg-rose-900/80 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span className="truncate">Cerrar sesión</span>
                  </div>
                  {userEmail && (
                    <span className="text-3xs text-rose-300/90 font-mono truncate max-w-[140px]">
                      {userEmail}
                    </span>
                  )}
                </button>
              )}

            </div>

          </div>
        </>
      )}
    </header>
  );
});
