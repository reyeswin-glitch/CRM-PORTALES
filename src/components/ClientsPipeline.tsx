import React, { useState, useRef, useMemo, useEffect } from 'react';
import { 
  Ban,
  Building2, 
  CalendarDays,
  Clock,
  Download, 
  Edit3, 
  History,
  Image as ImageIcon, 
  LayoutGrid, 
  List, 
  Lock,
  Plus, 
  PlusCircle, 
  Search, 
  ShieldCheck,
  Trash2, 
  Unlock,
  UploadCloud, 
  X,
  CheckCircle2,
  Camera,
  PieChart
} from 'lucide-react';
import { Client, Seller, SellerId, DailyProductionLog, CompanyFilter } from '../types';
import { PRESET_CLIENT_LOGOS, resolveClientPhoto } from '../utils/clientLogos';
import { formatMonthSpanish, formatDateSpanish, getCurrentMonthString } from '../utils/calendar';
import { getClientBlockInfo, isClientBlocked, formatBlockedDateEcuador } from '../utils/clientBlock';
import { ClientBlockHistoryModal, ToggleClientBlockModal } from './BlockedClientModal';
import { ClientMarketShareChart } from './ClientMarketShareChart';

interface ClientsPipelineProps {
  clients: Client[];
  sellers: Seller[];
  logs?: DailyProductionLog[];
  selectedMonth?: string;
  selectedDate?: string | null;
  selectedCompany?: CompanyFilter;
  selectedSellerId?: SellerId | 'all';
  onUpdateClient: (updatedClient: Client, options?: { skipAuth?: boolean }) => Promise<boolean | void> | boolean | void;
  onUpdateClientStage?: (clientId: string, newStage: any) => Promise<boolean | void> | boolean | void;
  onOpenLogModalWithClient: (clientId: string, sellerId: SellerId) => void;
  onAddNewClient: (newClient: Client) => Promise<boolean | void> | boolean | void;
  onDeleteClient?: (clientId: string) => Promise<boolean | void> | boolean | void;
  onToggleClientBlock?: (clientId: string, shouldBlock: boolean, reason: string, adminCode: string) => Promise<boolean | void> | boolean | void;
}

export const ClientsPipeline: React.FC<ClientsPipelineProps> = ({
  clients,
  sellers,
  logs = [],
  selectedMonth,
  selectedDate = null,
  selectedCompany = 'all',
  selectedSellerId = 'all',
  onUpdateClient,
  onOpenLogModalWithClient,
  onAddNewClient,
  onDeleteClient,
  onToggleClientBlock,
}) => {
  const [viewMode, setViewMode] = useState<'table' | 'cards' | 'share'>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [blockFilter, setBlockFilter] = useState<'all' | 'active' | 'blocked'>('all');
  const [blockModalTarget, setBlockModalTarget] = useState<{ client: Client; mode: 'block' | 'unblock' } | null>(null);
  const [historyModalClient, setHistoryModalClient] = useState<Client | null>(null);
  const [showAllClientsOnDate, setShowAllClientsOnDate] = useState(false);

  useEffect(() => {
    setShowAllClientsOnDate(false);
  }, [selectedDate]);

  // Modal State for Adding or Editing
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formPhoto, setFormPhoto] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sellers and clients scoped by top Header filters (selectedCompany & selectedSellerId)
  const { companySellers, activeSellerIds } = useMemo(() => {
    const matchingSellers = sellers.filter((s) => {
      if (!selectedCompany || selectedCompany === 'all') return true;
      const co = s.dealerCompany || (s.id === 'rodolfo' ? 'Lanzoty' : 'Surmotor');
      return co === selectedCompany;
    });
    const ids = new Set<string>();
    if (selectedSellerId && selectedSellerId !== 'all') {
      if (matchingSellers.some((s) => s.id === selectedSellerId)) {
        ids.add(selectedSellerId);
      }
    } else {
      matchingSellers.forEach((s) => ids.add(s.id));
    }
    return { companySellers: matchingSellers, activeSellerIds: ids };
  }, [sellers, selectedCompany, selectedSellerId]);

  const effectiveMonth = selectedMonth || getCurrentMonthString();

  // Compute sales and activities per client for selectedDate (if active) or active month
  const { clientMonthSalesMap, clientDateActivityMap, totalDaySalesAmount } = useMemo(() => {
    const salesMap = new Map<string, number>();
    const activityMap = new Map<string, number>();
    let daySum = 0;

    logs.forEach((l) => {
      const matchPeriod = selectedDate
        ? l.date === selectedDate
        : effectiveMonth === 'all' || (l.date && l.date.startsWith(effectiveMonth));
      const matchSeller = activeSellerIds.has(l.sellerId);
      if (!matchPeriod || !matchSeller) return;

      activityMap.set(l.clientId, (activityMap.get(l.clientId) || 0) + 1);
      const isSale = (l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada') && l.amount > 0;
      if (isSale) {
        salesMap.set(l.clientId, (salesMap.get(l.clientId) || 0) + l.amount);
        daySum += l.amount;
      }
    });

    return {
      clientMonthSalesMap: salesMap,
      clientDateActivityMap: activityMap,
      totalDaySalesAmount: daySum,
    };
  }, [logs, effectiveMonth, selectedDate, activeSellerIds]);

  const scopedClients = useMemo(() => {
    return clients.filter((c) => {
      const assigned = c.assignedSellerId || 'jorge';
      return activeSellerIds.has(assigned);
    });
  }, [clients, activeSellerIds]);

  const activeClientsOnDate = useMemo(() => {
    if (!selectedDate) return scopedClients;
    return scopedClients.filter(
      (c) => (clientDateActivityMap.get(c.id) || 0) > 0 || c.createdAt === selectedDate
    );
  }, [scopedClients, selectedDate, clientDateActivityMap]);

  // Filter scoped clients by selectedDate activity (unless expanded), block status, and Nombre / Razón Social
  const baseClientsForView = selectedDate && !showAllClientsOnDate ? activeClientsOnDate : scopedClients;
  const blockedCount = useMemo(
    () => scopedClients.filter((c) => isClientBlocked(c)).length,
    [scopedClients]
  );
  const activeCount = scopedClients.length - blockedCount;

  const filteredClients = baseClientsForView.filter((c) => {
    const blocked = isClientBlocked(c);
    if (blockFilter === 'active' && blocked) return false;
    if (blockFilter === 'blocked' && !blocked) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const nameMatch = (c.name || '').toLowerCase().includes(q);
    const companyMatch = (c.company || '').toLowerCase().includes(q);
    return nameMatch || companyMatch;
  });

  // Open modal for Creating a new client ("Añadir cliente")
  const handleOpenCreateModal = () => {
    setEditingClientId(null);
    setFormName('');
    // Default to first logo preset
    setFormPhoto(PRESET_CLIENT_LOGOS[0]?.photoUrl || '');
    setValidationError(null);
    setIsModalOpen(true);
  };

  // Open modal for Editing an existing client ("Editar cliente")
  const handleOpenEditModal = (client: Client) => {
    setEditingClientId(client.id);
    setFormName(client.name || client.company || '');
    setFormPhoto(client.photo || resolveClientPhoto(client));
    setValidationError(null);
    setIsModalOpen(true);
  };

  // Open Edit Modal from top actions bar (selects active filtered client or first client)
  const handleOpenSelectToEditModal = () => {
    if (clients.length === 0) {
      handleOpenCreateModal();
      return;
    }
    const target = filteredClients[0] || clients[0];
    handleOpenEditModal(target);
  };

  // Handle image upload from disk
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        setValidationError('El archivo seleccionado debe ser una imagen (PNG, JPG, WEBP, etc.).');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setFormPhoto(reader.result);
          setValidationError(null);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Save Client (Create or Update) - ONLY requires name and photo
  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedName = formName.trim();
    if (!trimmedName) {
      setValidationError('Por favor ingresa el Nombre y/o Razón Social del cliente.');
      return;
    }

    if (!formPhoto || !formPhoto.trim()) {
      setValidationError('Por favor selecciona o sube una Fotografía para el cliente.');
      return;
    }

    const today = new Date().toISOString().split('T')[0];

    if (editingClientId) {
      // Find existing client to preserve other internal fields
      const existing = clients.find((c) => c.id === editingClientId);
      const updated: Client = {
        ...(existing || { id: editingClientId, assignedSellerId: 'jorge' as SellerId }),
        id: editingClientId,
        name: trimmedName,
        company: trimmedName,
        photo: formPhoto,
        updatedAt: today,
      };
      const saved = await onUpdateClient(updated);
      if (saved === false) return;
    } else {
      // New Client assigned to active filtered company/seller
      const defaultSellerId: SellerId =
        selectedSellerId !== 'all'
          ? selectedSellerId
          : companySellers[0]?.id || sellers[0]?.id || ('jorge' as SellerId);
      const newClient: Client = {
        id: `cli-${Date.now().toString().slice(-6)}`,
        name: trimmedName,
        company: trimmedName,
        photo: formPhoto,
        assignedSellerId: defaultSellerId,
        createdAt: today,
        updatedAt: today,
      };
      const saved = await onAddNewClient(newClient);
      if (saved === false) return;
    }

    setIsModalOpen(false);
    setFormName('');
    setFormPhoto('');
    setValidationError(null);
  };

  // Delete client handler (protected by SecurityPasswordModal)
  const handleDeleteClient = async (client: Client) => {
    if (onDeleteClient) {
      await onDeleteClient(client.id);
    }
  };

  // Export CSV with ONLY relevant client fields
  const handleExportCSV = () => {
    const headers = ['ID', 'Nombre_o_Razon_Social', 'Fotografia_URL', 'Fecha_Registro'];
    const rows = filteredClients.map((c) => {
      const name = (c.name || c.company || '').replace(/"/g, '""');
      const photo = (c.photo || resolveClientPhoto(c)).replace(/"/g, '""');
      const date = c.createdAt || 'N/A';
      return `"${c.id}","${name}","${photo}","${date}"`;
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `clientes_crm_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Banner de actividad del día seleccionado */}
      {selectedDate && (
        <div className="bg-cyan-50 border border-cyan-300 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-cyan-950">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="w-4 h-4 text-cyan-700 shrink-0" />
            <div>
              <span className="font-bold">
                Clientes con ventas o actividad el {formatDateSpanish(selectedDate)} ({selectedDate}):
              </span>{' '}
              <span className="font-mono font-extrabold text-cyan-900">
                {activeClientsOnDate.length} {activeClientsOnDate.length === 1 ? 'cliente' : 'clientes'} · ${totalDaySalesAmount.toLocaleString('es-ES')} USD
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAllClientsOnDate((prev) => !prev)}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-cyan-100 border border-cyan-300 text-cyan-900 font-bold text-xs cursor-pointer self-start sm:self-auto shrink-0"
          >
            {showAllClientsOnDate
              ? `Ver solo activos del día (${activeClientsOnDate.length})`
              : `Ver toda la cartera (${scopedClients.length})`}
          </button>
        </div>
      )}

      {/* KPI Stats Overview Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block truncate">
              {selectedDate
                ? `Activos (${selectedDate})`
                : `Total Clientes ${selectedCompany !== 'all' ? `(${selectedCompany})` : ''}`}
            </span>
            <span className="text-lg sm:text-xl font-black font-mono text-slate-900 mt-0.5 block">
              {selectedDate ? activeClientsOnDate.length : scopedClients.length}
            </span>
            <span className="text-[10px] text-indigo-600 font-semibold truncate block">
              {selectedDate
                ? `De ${scopedClients.length} en cartera`
                : `${activeCount} activos · ${blockedCount} bloq.`}
            </span>
          </div>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setBlockFilter((prev) => (prev === 'blocked' ? 'all' : 'blocked'))}
          className={`p-3.5 sm:p-4 rounded-xl border shadow-xs flex items-center justify-between gap-2 min-w-0 text-left transition-all cursor-pointer ${
            blockFilter === 'blocked'
              ? 'bg-rose-50 border-rose-400 ring-2 ring-rose-500/20'
              : blockedCount > 0
                ? 'bg-rose-50/40 border-rose-200 hover:border-rose-300'
                : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
          title="Filtrar clientes bloqueados"
        >
          <div className="min-w-0">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700/80 block truncate">
              Bloqueados
            </span>
            <span className={`text-lg sm:text-xl font-black font-mono mt-0.5 block ${blockedCount > 0 ? 'text-rose-700' : 'text-slate-700'}`}>
              {blockedCount}
            </span>
            <span className="text-[10px] text-rose-700 font-semibold truncate block">
              {blockFilter === 'blocked' ? 'Mostrando solo bloq.' : 'Clic para filtrar'}
            </span>
          </div>
          <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${
            blockedCount > 0 ? 'bg-rose-100 text-rose-600' : 'bg-slate-100 text-slate-400'
          }`}>
            <Ban className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </button>

        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block truncate">Fotografías</span>
            <span className="text-lg sm:text-xl font-black font-mono text-emerald-700 mt-0.5 block">
              {scopedClients.filter((c) => Boolean(c.photo)).length}/{scopedClients.length}
            </span>
            <span className="text-[10px] text-emerald-600 font-semibold truncate block">Imagen verificada</span>
          </div>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <ImageIcon className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block truncate">
              {selectedDate ? `Día ${selectedDate}` : 'Resultados'}
            </span>
            <span className="text-lg sm:text-xl font-black font-mono text-blue-700 mt-0.5 block truncate">
              {selectedDate ? `$${totalDaySalesAmount.toLocaleString('es-ES')}` : filteredClients.length}
            </span>
            <span className="text-[10px] text-slate-500 font-semibold truncate block">
              {selectedDate ? `${filteredClients.length} mostrados` : 'En vista actual'}
            </span>
          </div>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Search className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>
      </div>

      {/* Control Bar: Search, Status Filter, View Switcher, Export, Add Client, Edit Client */}
      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search Bar */}
          <div className="relative flex-1 min-w-0 lg:max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por Nombre y/o Razón Social..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[40px] pl-9 pr-9 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-hidden text-slate-900 font-medium"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* View Mode Toggle and Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter: Todos / Activos / Bloqueados */}
            <div className="flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setBlockFilter('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                  blockFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Todos ({baseClientsForView.length})
              </button>
              <button
                type="button"
                onClick={() => setBlockFilter('active')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                  blockFilter === 'active' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500 hover:text-emerald-700'
                }`}
              >
                Activos ({activeCount})
              </button>
              <button
                type="button"
                onClick={() => setBlockFilter('blocked')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer inline-flex items-center gap-1 ${
                  blockFilter === 'blocked'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : blockedCount > 0
                      ? 'text-rose-700 hover:bg-rose-50'
                      : 'text-slate-500 hover:text-rose-700'
                }`}
              >
                <Ban className="w-3 h-3 shrink-0" />
                <span>Bloq. ({blockedCount})</span>
              </button>
            </div>

            {/* View Mode Switcher */}
            <div className="flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'table' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                }`}
                title="Vista Directorio / Tabla"
              >
                <List className="w-4 h-4" />
                <span className="hidden sm:inline">Tabla</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`p-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'cards' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                }`}
                title="Vista Mosaico de Tarjetas"
              >
                <LayoutGrid className="w-4 h-4" />
                <span className="hidden sm:inline">Tarjetas</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('share')}
                className={`p-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'share' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                }`}
                title="Analítica de Cuota de Mercado (Share de Clientes)"
              >
                <PieChart className="w-4 h-4 text-cyan-600" />
                <span className="hidden sm:inline">Share</span>
              </button>
            </div>

            {/* Export CSV */}
            <button
              type="button"
              onClick={handleExportCSV}
              className="min-h-[38px] px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Exportar clientes a archivo CSV"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Exportar CSV</span>
            </button>

            {/* Botón Editar Cliente en barra superior */}
            <button
              type="button"
              onClick={handleOpenSelectToEditModal}
              className="min-h-[38px] px-3 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Editar un cliente existente"
            >
              <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
              <span>Editar cliente</span>
            </button>

            {/* Botón Añadir Cliente */}
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="min-h-[38px] px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Añadir cliente</span>
            </button>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* VISTA 1: TABLA / DIRECTORIO (CON TARJETAS EN MÓVIL < md)     */}
      {/* ============================================================ */}
      {viewMode === 'table' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          {/* Vista móvil (< md) sin desbordamiento horizontal */}
          <div className="md:hidden divide-y divide-slate-100">
            {filteredClients.length === 0 ? (
              <div className="py-10 px-4 text-center text-slate-400">
                <Building2 className="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p className="font-semibold text-slate-600 text-xs">No se encontraron clientes</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Prueba con otro filtro o término de búsqueda.</p>
              </div>
            ) : (
              filteredClients.map((client) => {
                const photo = client.photo || resolveClientPhoto(client);
                const blockInfo = getClientBlockInfo(client);
                return (
                  <div
                    key={client.id}
                    className={`p-3.5 space-y-3 ${blockInfo.isBlocked ? 'bg-rose-50/40' : 'bg-white'}`}
                  >
                    <div
                      className="flex items-start gap-3 cursor-pointer"
                      onClick={() => handleOpenEditModal(client)}
                    >
                      <div className={`w-14 h-12 rounded-lg bg-white border p-1 flex items-center justify-center shrink-0 relative ${
                        blockInfo.isBlocked ? 'border-rose-300' : 'border-slate-200'
                      }`}>
                        <img
                          src={photo}
                          alt={client.name || client.company}
                          className={`max-w-full max-h-full object-contain ${blockInfo.isBlocked ? 'grayscale opacity-75' : ''}`}
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                        {blockInfo.isBlocked && (
                          <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center ring-2 ring-white">
                            <Lock className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <h3 className={`font-bold text-sm leading-snug break-words ${blockInfo.isBlocked ? 'text-rose-950' : 'text-slate-900'}`}>
                          {client.name || client.company}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {blockInfo.isBlocked ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black uppercase">
                              <Ban className="w-2.5 h-2.5" />
                              <span>Bloqueado</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Activo</span>
                            </span>
                          )}
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-mono font-bold border border-indigo-200">
                            ${(clientMonthSalesMap.get(client.id) || 0).toLocaleString('es-ES')}
                          </span>
                        </div>
                        {blockInfo.isBlocked && (
                          <div className="space-y-0.5 pt-0.5">
                            {blockInfo.blockedAt && (
                              <p className="text-[11px] font-mono font-bold text-rose-700 inline-flex items-center gap-1 flex-wrap">
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>Bloqueado: {formatBlockedDateEcuador(blockInfo.blockedAt)}</span>
                                {blockInfo.blockedBy ? <span className="font-sans font-medium text-rose-700/80">· {blockInfo.blockedBy}</span> : null}
                              </p>
                            )}
                            {blockInfo.blockedReason && (
                              <p className="text-[11px] text-rose-800/90 leading-snug break-words">
                                <strong>Motivo:</strong> {blockInfo.blockedReason}
                              </p>
                            )}
                          </div>
                        )}
                        {!blockInfo.isBlocked && blockInfo.lastUnblockedAt && (
                          <p className="text-[10px] font-mono text-emerald-700 inline-flex items-center gap-1">
                            <History className="w-3 h-3 shrink-0" />
                            <span>Desbloqueado: {formatBlockedDateEcuador(blockInfo.lastUnblockedAt)}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(client)}
                        className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenLogModalWithClient(client.id, client.assignedSellerId || 'jorge')}
                        className={`flex-1 min-h-[40px] px-3 py-1.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1 cursor-pointer border ${
                          blockInfo.isBlocked
                            ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-300'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {blockInfo.isBlocked ? <Lock className="w-3.5 h-3.5" /> : <PlusCircle className="w-3.5 h-3.5" />}
                        <span>Venta</span>
                      </button>
                      {onToggleClientBlock && (
                        <button
                          type="button"
                          onClick={() => setBlockModalTarget({ client, mode: blockInfo.isBlocked ? 'unblock' : 'block' })}
                          className={`min-h-[40px] px-3 py-1.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1 cursor-pointer border ${
                            blockInfo.isBlocked
                              ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                              : 'bg-white hover:bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {blockInfo.isBlocked ? <Unlock className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                          <span>{blockInfo.isBlocked ? 'Desbloquear' : 'Bloquear'}</span>
                        </button>
                      )}
                      {blockInfo.historyCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setHistoryModalClient(client)}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                          title="Ver historial de bloqueos y desbloqueos"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>Hist. ({blockInfo.historyCount})</span>
                        </button>
                      )}
                      {onDeleteClient && (
                        <button
                          type="button"
                          onClick={() => handleDeleteClient(client)}
                          className="min-h-[40px] min-w-[40px] p-2 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                          title="Eliminar cliente"
                          aria-label="Eliminar cliente"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Vista escritorio (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="py-3.5 px-4 w-24">Fotografía</th>
                  <th className="py-3.5 px-4">Nombre y/o Razón Social</th>
                  <th className="py-3.5 px-4 text-center w-44">Fecha Registro / Bloqueo</th>
                  <th className="py-3.5 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClients.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      <Building2 className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      <p className="font-semibold text-slate-600">No se encontraron clientes</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">Prueba con otro término de búsqueda o añade un nuevo cliente.</p>
                    </td>
                  </tr>
                ) : (
                  filteredClients.map((client) => {
                    const photo = client.photo || resolveClientPhoto(client);
                    const blockInfo = getClientBlockInfo(client);
                    return (
                      <tr 
                        key={client.id} 
                        className={`transition-colors group cursor-pointer ${
                          blockInfo.isBlocked ? 'bg-rose-50/35 hover:bg-rose-50/60' : 'hover:bg-indigo-50/40'
                        }`}
                        onClick={() => handleOpenEditModal(client)}
                        title="Haz clic para Editar este Cliente"
                      >
                        {/* Fotografía */}
                        <td className="py-3 px-4">
                          <div className={`w-16 h-12 rounded-lg bg-white border p-1 flex items-center justify-center shadow-2xs transition-all relative ${
                            blockInfo.isBlocked
                              ? 'border-rose-300'
                              : 'border-slate-200 group-hover:border-indigo-400 group-hover:scale-105'
                          }`}>
                            <img
                              src={photo}
                              alt={client.name || client.company}
                              className={`max-w-full max-h-full object-contain ${blockInfo.isBlocked ? 'grayscale opacity-75' : ''}`}
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = 'none';
                              }}
                            />
                            {blockInfo.isBlocked && (
                              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center ring-2 ring-white">
                                <Lock className="w-2.5 h-2.5" />
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Nombre y/o Razón Social */}
                        <td className="py-3 px-4">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`font-bold text-sm transition-colors ${
                                blockInfo.isBlocked
                                  ? 'text-rose-950'
                                  : 'text-slate-900 group-hover:text-indigo-600'
                              }`}>
                                {client.name || client.company}
                              </span>
                              {blockInfo.isBlocked ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black uppercase tracking-wide">
                                  <Ban className="w-3 h-3" />
                                  <span>Bloqueado</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold border border-emerald-200">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  <span>Registrado</span>
                                </span>
                              )}
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-mono font-bold border border-indigo-200">
                                {selectedDate ? `Día ${selectedDate}` : formatMonthSpanish(effectiveMonth)}: ${(clientMonthSalesMap.get(client.id) || 0).toLocaleString('es-ES')}
                              </span>
                              {selectedDate && (clientDateActivityMap.get(client.id) || 0) > 0 && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded bg-cyan-50 text-cyan-800 text-[10px] font-semibold border border-cyan-200">
                                  {clientDateActivityMap.get(client.id)} {clientDateActivityMap.get(client.id) === 1 ? 'actividad' : 'actividades'}
                                </span>
                              )}
                            </div>
                            {blockInfo.isBlocked && (
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-rose-800/90 leading-snug">
                                {blockInfo.blockedAt && (
                                  <span className="inline-flex items-center gap-1 font-mono font-bold text-rose-700 bg-rose-100/80 border border-rose-200 px-1.5 py-0.5 rounded text-[10px]">
                                    <Clock className="w-3 h-3 shrink-0" />
                                    <span>Bloqueado el {formatBlockedDateEcuador(blockInfo.blockedAt)}</span>
                                  </span>
                                )}
                                <span>
                                  {blockInfo.blockedReason ? (
                                    <><strong>Motivo:</strong> {blockInfo.blockedReason}</>
                                  ) : (
                                    <>Operaciones restringidas — requiere Administrador</>
                                  )}
                                </span>
                                {blockInfo.blockedBy && (
                                  <span className="text-[10px] text-rose-700/80">por {blockInfo.blockedBy}</span>
                                )}
                              </div>
                            )}
                            {!blockInfo.isBlocked && blockInfo.lastUnblockedAt && (
                              <div className="flex items-center gap-1.5 text-[10px] text-emerald-700 font-mono">
                                <History className="w-3 h-3 shrink-0" />
                                <span>Últ. desbloqueo: {formatBlockedDateEcuador(blockInfo.lastUnblockedAt)}</span>
                                {blockInfo.historyCount > 1 && (
                                  <span className="text-slate-400 font-sans">({blockInfo.historyCount} mov.)</span>
                                )}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Fecha de Registro / Bloqueo */}
                        <td className="py-3 px-4 text-center font-mono text-slate-500 text-[11px]">
                          <div className="flex flex-col items-center gap-1">
                            <span>{client.createdAt || 'Activo'}</span>
                            {blockInfo.isBlocked && blockInfo.blockedAt ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold whitespace-nowrap">
                                <Ban className="w-2.5 h-2.5 shrink-0" />
                                {formatBlockedDateEcuador(blockInfo.blockedAt)}
                              </span>
                            ) : blockInfo.lastUnblockedAt ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold whitespace-nowrap">
                                <Unlock className="w-2.5 h-2.5 shrink-0" />
                                {formatBlockedDateEcuador(blockInfo.lastUnblockedAt)}
                              </span>
                            ) : null}
                          </div>
                        </td>

                        {/* Acciones */}
                        <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {blockInfo.historyCount > 0 && (
                              <button
                                type="button"
                                onClick={() => setHistoryModalClient(client)}
                                className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-bold text-xs inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                                title="Ver historial de bloqueos y desbloqueos"
                              >
                                <History className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                <span>Hist. ({blockInfo.historyCount})</span>
                              </button>
                            )}
                            {onToggleClientBlock && (
                              <button
                                type="button"
                                onClick={() => setBlockModalTarget({ client, mode: blockInfo.isBlocked ? 'unblock' : 'block' })}
                                className={`px-2.5 py-1.5 rounded-lg font-bold text-xs inline-flex items-center gap-1 transition-colors cursor-pointer border whitespace-nowrap ${
                                  blockInfo.isBlocked
                                    ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                                    : 'bg-white hover:bg-rose-50 text-rose-700 border-rose-200 hover:border-rose-300'
                                }`}
                                title={blockInfo.isBlocked ? 'Desbloquear cliente (requiere contraseña de administrador)' : 'Bloquear cliente (requiere contraseña de administrador)'}
                              >
                                {blockInfo.isBlocked ? (
                                  <>
                                    <Unlock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                    <span>Desbloquear</span>
                                  </>
                                ) : (
                                  <>
                                    <Ban className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                    <span>Bloquear</span>
                                  </>
                                )}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(client)}
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs inline-flex items-center gap-1 transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
                              title="Editar Nombre y Fotografía del cliente"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                              <span>Editar</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onOpenLogModalWithClient(client.id, client.assignedSellerId || 'jorge')}
                              className={`px-2.5 py-1.5 rounded-lg font-bold text-xs inline-flex items-center gap-1 transition-colors cursor-pointer border whitespace-nowrap ${
                                blockInfo.isBlocked
                                  ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-300'
                                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                              }`}
                              title={blockInfo.isBlocked ? 'Cliente bloqueado (requiere autorización de administrador)' : 'Registrar cotización aprobada o venta con este cliente'}
                            >
                              {blockInfo.isBlocked ? (
                                <Lock className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                              ) : (
                                <PlusCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                              <span>Venta</span>
                            </button>

                            {onDeleteClient && (
                              <button
                                type="button"
                                onClick={() => handleDeleteClient(client)}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                                title="Eliminar cliente"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* VISTA 2: TARJETAS / MOSAICO                                  */}
      {/* ============================================================ */}
      {viewMode === 'cards' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredClients.length === 0 ? (
            <div className="col-span-full py-12 text-center text-slate-400 bg-white rounded-xl border border-slate-200">
              <Building2 className="w-10 h-10 mx-auto mb-2 opacity-40" />
              <p className="font-semibold text-slate-600">No se encontraron clientes</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Prueba con otro término de búsqueda o añade un nuevo cliente.</p>
            </div>
          ) : (
            filteredClients.map((client) => {
              const photo = client.photo || resolveClientPhoto(client);
              const blockInfo = getClientBlockInfo(client);
              return (
                <div
                  key={client.id}
                  className={`rounded-xl border p-4 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-3 group ${
                    blockInfo.isBlocked
                      ? 'bg-rose-50/35 border-rose-300'
                      : 'bg-white border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <div 
                    className="cursor-pointer space-y-2"
                    onClick={() => handleOpenEditModal(client)}
                    title="Haz clic para Editar este Cliente"
                  >
                    {/* Contenedor de la Fotografía */}
                    <div className={`w-full h-24 rounded-lg border p-2 flex items-center justify-center overflow-hidden relative transition-colors ${
                      blockInfo.isBlocked
                        ? 'bg-white border-rose-200'
                        : 'bg-slate-50 border-slate-100 group-hover:bg-indigo-50/20 group-hover:border-indigo-200'
                    }`}>
                      <img
                        src={photo}
                        alt={client.name || client.company}
                        className={`max-w-full max-h-full object-contain ${blockInfo.isBlocked ? 'grayscale opacity-75' : ''}`}
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                      {blockInfo.isBlocked && (
                        <span className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black uppercase shadow-xs">
                          <Ban className="w-2.5 h-2.5" />
                          <span>Bloqueado</span>
                        </span>
                      )}
                    </div>

                    {/* Nombre / Razón Social */}
                    <h3 className={`font-bold text-sm leading-snug break-words transition-colors ${
                      blockInfo.isBlocked ? 'text-rose-950' : 'text-slate-900 group-hover:text-indigo-600'
                    }`}>
                      {client.name || client.company}
                    </h3>
                    {blockInfo.isBlocked && (
                      <div className="bg-white/85 border border-rose-200 rounded-lg px-2.5 py-1.5 space-y-0.5">
                        {blockInfo.blockedAt && (
                          <p className="text-[10px] font-mono font-bold text-rose-700 flex items-center gap-1">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>Bloq.: {formatBlockedDateEcuador(blockInfo.blockedAt)}</span>
                          </p>
                        )}
                        {blockInfo.blockedReason && (
                          <p className="text-[11px] text-rose-800/90 leading-snug break-words">
                            {blockInfo.blockedReason}
                          </p>
                        )}
                      </div>
                    )}
                    {!blockInfo.isBlocked && blockInfo.lastUnblockedAt && (
                      <p className="text-[10px] font-mono text-emerald-700 bg-emerald-50/70 border border-emerald-200 rounded-lg px-2 py-1 flex items-center gap-1">
                        <History className="w-3 h-3 shrink-0" />
                        <span>Desbl.: {formatBlockedDateEcuador(blockInfo.lastUnblockedAt)}</span>
                      </p>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-slate-400 font-mono">
                        Reg.: {client.createdAt || 'Activo'}
                      </span>
                      <span className="text-[10px] font-mono font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                        ${(clientMonthSalesMap.get(client.id) || 0).toLocaleString('es-ES')}
                      </span>
                    </div>
                  </div>

                  {/* Acciones de la Tarjeta */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-2">
                      {onToggleClientBlock && (
                        <button
                          type="button"
                          onClick={() => setBlockModalTarget({ client, mode: blockInfo.isBlocked ? 'unblock' : 'block' })}
                          className={`flex-1 min-h-[38px] py-1.5 px-2.5 rounded-lg border font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                            blockInfo.isBlocked
                              ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                              : 'bg-white hover:bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {blockInfo.isBlocked ? (
                            <>
                              <Unlock className="w-3.5 h-3.5 text-amber-700" />
                              <span>Desbloquear</span>
                            </>
                          ) : (
                            <>
                              <Ban className="w-3.5 h-3.5 text-rose-600" />
                              <span>Bloquear</span>
                            </>
                          )}
                        </button>
                      )}
                      {blockInfo.historyCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setHistoryModalClient(client)}
                          className="min-h-[38px] py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer shrink-0"
                          title="Ver historial de bloqueos y desbloqueos"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>({blockInfo.historyCount})</span>
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(client)}
                        className="flex-1 min-h-[38px] py-1.5 px-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenLogModalWithClient(client.id, client.assignedSellerId || 'jorge')}
                        className={`min-h-[38px] py-1.5 px-2.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs border ${
                          blockInfo.isBlocked
                            ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-300'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                        }`}
                        title={blockInfo.isBlocked ? 'Cliente bloqueado (requiere autorización de administrador)' : 'Registrar venta con este cliente'}
                      >
                        {blockInfo.isBlocked ? <Lock className="w-3.5 h-3.5" /> : <PlusCircle className="w-3.5 h-3.5" />}
                        <span>Venta</span>
                      </button>
                      {onDeleteClient && (
                        <button
                          type="button"
                          onClick={() => handleDeleteClient(client)}
                          className="min-h-[38px] min-w-[38px] p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer flex items-center justify-center"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* VISTA 3: ANALÍTICA DE CUOTA DE MERCADO (SHARE DE CLIENTES)   */}
      {/* ============================================================ */}
      {viewMode === 'share' && (
        <ClientMarketShareChart
          clients={clients}
          logs={logs || []}
          sellers={sellers}
          selectedMonth={selectedMonth}
          selectedDate={selectedDate}
          selectedCompany={selectedCompany}
          selectedSellerId={selectedSellerId}
        />
      )}

      {/* ============================================================ */}
      {/* MODAL SIMPLIFICADO: AÑADIR O EDITAR CLIENTE                  */}
      {/* ÚNICOS CAMPOS: Nombre/Razón Social y Fotografía              */}
      {/* ============================================================ */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-fadeIn my-8">
            
            {/* Modal Header con título dinámico claro */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className={`w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-md ${
                  editingClientId 
                    ? 'bg-gradient-to-tr from-amber-500 to-indigo-600' 
                    : 'bg-gradient-to-tr from-indigo-500 to-blue-600'
                }`}>
                  {editingClientId ? <Edit3 className="w-5 h-5" /> : <Building2 className="w-5 h-5" />}
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <span>{editingClientId ? 'Editar Cliente' : 'Añadir Nuevo Cliente'}</span>
                    {editingClientId && (
                      <span className="text-3xs uppercase font-extrabold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                        Modo Edición
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {editingClientId 
                      ? 'Actualiza el Nombre/Razón Social o cambia la Fotografía del cliente.' 
                      : 'Ingresa el Nombre/Razón Social y asigna la Fotografía oficial.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Selector de Cliente a Editar (si está en modo edición y hay más de 1 cliente) */}
            {editingClientId && clients.length > 1 && (
              <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <label className="text-2xs font-extrabold uppercase tracking-wider text-slate-500 block mb-1">
                  Cambiar cliente a editar:
                </label>
                <select
                  value={editingClientId}
                  onChange={(e) => {
                    const selected = clients.find((c) => c.id === e.target.value);
                    if (selected) {
                      setEditingClientId(selected.id);
                      setFormName(selected.name || selected.company || '');
                      setFormPhoto(selected.photo || resolveClientPhoto(selected));
                      if (validationError) setValidationError(null);
                    }
                  }}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2 font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isClientBlocked(c) ? `🔒 [BLOQUEADO] ${c.name || c.company}` : (c.name || c.company)}
                    </option>
                  ))}
                </select>
                {onToggleClientBlock && (() => {
                  const currentEditClient = clients.find((c) => c.id === editingClientId);
                  if (!currentEditClient) return null;
                  const blockInfo = getClientBlockInfo(currentEditClient);
                  return (
                    <div className={`mt-2.5 p-2.5 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                      blockInfo.isBlocked
                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 font-semibold min-w-0">
                          {blockInfo.isBlocked ? (
                            <Ban className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          ) : (
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          )}
                          <span className="truncate">
                            {blockInfo.isBlocked
                              ? 'Cliente bloqueado para transacciones'
                              : 'Cliente activo para transacciones'}
                          </span>
                        </div>
                        {blockInfo.isBlocked && blockInfo.blockedAt && (
                          <p className="text-[10px] font-mono text-rose-700">
                            Bloqueado el {formatBlockedDateEcuador(blockInfo.blockedAt)}
                            {blockInfo.blockedBy ? ` · por ${blockInfo.blockedBy}` : ''}
                          </p>
                        )}
                        {!blockInfo.isBlocked && blockInfo.lastUnblockedAt && (
                          <p className="text-[10px] font-mono text-emerald-700">
                            Último desbloqueo: {formatBlockedDateEcuador(blockInfo.lastUnblockedAt)}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                        {blockInfo.historyCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setHistoryModalClient(currentEditClient)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer shrink-0"
                          >
                            <History className="w-3 h-3" />
                            <span>Historial ({blockInfo.historyCount})</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setIsModalOpen(false);
                            setBlockModalTarget({ client: currentEditClient, mode: blockInfo.isBlocked ? 'unblock' : 'block' });
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 border cursor-pointer shrink-0 ${
                            blockInfo.isBlocked
                              ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                              : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                          }`}
                        >
                          {blockInfo.isBlocked ? <Unlock className="w-3 h-3" /> : <Ban className="w-3 h-3" />}
                          <span>{blockInfo.isBlocked ? 'Desbloquear (Admin)' : 'Bloquear (Admin)'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Validation Message */}
            {validationError && (
              <div className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                <span>{validationError}</span>
              </div>
            )}

            <form onSubmit={handleSaveClient} className="mt-4 space-y-4">
              
              {/* CAMPO 1: Nombre y/o Razón Social (OBLIGATORIO) */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                  <span>Nombre y/o Razón Social *</span>
                  <span className="text-3xs text-indigo-600 font-semibold">Obligatorio</span>
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => {
                    setFormName(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder="Ej. Seguros Unidos S.A., Mapfre, Chubb..."
                  className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg p-2.5 font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden transition-all"
                />
              </div>

              {/* CAMPO 2: Fotografía del Cliente (OBLIGATORIA) */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Fotografía del Cliente *</span>
                  </span>
                  <span className="text-3xs text-indigo-600 font-semibold">Obligatorio</span>
                </label>

                {/* Previsualización Actual de la Fotografía */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center gap-4">
                  <div className="w-20 h-16 rounded-lg bg-white border border-slate-300 p-1 flex items-center justify-center shrink-0 shadow-2xs">
                    {formPhoto ? (
                      <img
                        src={formPhoto}
                        alt="Previsualización"
                        className="max-w-full max-h-full object-contain"
                      />
                    ) : (
                      <ImageIcon className="w-6 h-6 text-slate-300" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">
                      {formPhoto ? 'Fotografía activa' : 'Sin fotografía'}
                    </div>
                    <div className="text-3xs text-slate-500 mt-0.5">
                      Sube una imagen desde tu dispositivo o selecciona un logotipo de los preestablecidos.
                    </div>
                  </div>
                  {formPhoto && (
                    <button
                      type="button"
                      onClick={() => setFormPhoto('')}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                      title="Quitar foto actual"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Opción A: Subir imagen desde la computadora / dispositivo */}
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-2 px-3 rounded-lg border border-indigo-200 bg-indigo-50/50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <UploadCloud className="w-4 h-4 text-indigo-600" />
                    <span>Subir nueva imagen</span>
                  </button>

                  <div className="text-3xs text-slate-400 flex items-center justify-center">
                    Formatos: PNG, JPG, WEBP, SVG
                  </div>
                </div>

                {/* Opción B: Selector de Logotipos Preestablecidos de Aseguradoras */}
                <div className="pt-2">
                  <span className="text-3xs font-extrabold uppercase tracking-wider text-slate-400 block mb-1.5">
                    O selecciona un logotipo oficial de la lista:
                  </span>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-36 overflow-y-auto p-1 bg-slate-50 rounded-lg border border-slate-200">
                    {PRESET_CLIENT_LOGOS.map((preset) => {
                      const isSelected = formPhoto === preset.photoUrl;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setFormPhoto(preset.photoUrl);
                            if (!formName && !editingClientId) {
                              setFormName(preset.name);
                            }
                            if (validationError) setValidationError(null);
                          }}
                          className={`h-12 p-1 rounded-lg bg-white border flex items-center justify-center transition-all cursor-pointer relative ${
                            isSelected 
                              ? 'border-indigo-600 ring-2 ring-indigo-500/40 shadow-xs' 
                              : 'border-slate-200 hover:border-slate-400 hover:shadow-2xs'
                          }`}
                          title={preset.name}
                        >
                          <img
                            src={preset.photoUrl}
                            alt={preset.name}
                            className="max-w-full max-h-full object-contain"
                          />
                          {isSelected && (
                            <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-3xs font-bold">
                              ✓
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

              </div>

              {/* Botones de Acción */}
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/30 cursor-pointer"
                >
                  {editingClientId ? 'Guardar cambios del cliente' : 'Guardar cliente'}
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* Modal de Bloqueo / Desbloqueo protegido por Administrador */}
      <ToggleClientBlockModal
        client={blockModalTarget?.client || null}
        mode={blockModalTarget?.mode || 'block'}
        onCancel={() => setBlockModalTarget(null)}
        onConfirm={async (client, reason, adminCode) => {
          if (!onToggleClientBlock) return false;
          return await onToggleClientBlock(client.id, blockModalTarget?.mode === 'block', reason, adminCode);
        }}
      />

      <ClientBlockHistoryModal
        client={historyModalClient}
        onClose={() => setHistoryModalClient(null)}
      />

    </div>
  );
};
