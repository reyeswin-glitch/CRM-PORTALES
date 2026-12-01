import React, { useState, useRef, useMemo, useEffect } from 'react';
import { 
  Building2, 
  CalendarDays,
  Download, 
  Edit3, 
  Image as ImageIcon, 
  LayoutGrid, 
  List, 
  Plus, 
  PlusCircle, 
  Search, 
  Trash2, 
  UploadCloud, 
  X,
  CheckCircle2,
  Camera,
  PieChart
} from 'lucide-react';
import { Client, Seller, SellerId, DailyProductionLog, CompanyFilter } from '../types';
import { PRESET_CLIENT_LOGOS, resolveClientPhoto } from '../utils/clientLogos';
import { formatMonthSpanish, formatDateSpanish, getCurrentMonthString } from '../utils/calendar';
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
}) => {
  const [viewMode, setViewMode] = useState<'table' | 'cards' | 'share'>('table');
  const [searchQuery, setSearchQuery] = useState('');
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

  // Filter scoped clients by selectedDate activity (unless expanded) and Nombre / Razón Social
  const baseClientsForView = selectedDate && !showAllClientsOnDate ? activeClientsOnDate : scopedClients;
  const filteredClients = baseClientsForView.filter((c) => {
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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-3xs font-extrabold uppercase tracking-wider text-slate-400 block">
              {selectedDate
                ? `Clientes Activos (${selectedDate})`
                : `Total Clientes en Cartera ${selectedCompany !== 'all' ? `(${selectedCompany})` : ''}`}
            </span>
            <span className="text-xl font-black font-mono text-slate-900 mt-0.5 block">
              {selectedDate ? activeClientsOnDate.length : scopedClients.length}
            </span>
            <span className="text-3xs text-indigo-600 font-semibold">
              {selectedDate
                ? `De ${scopedClients.length} cuentas en cartera`
                : selectedCompany === 'all' ? 'Cuentas activas registradas' : `Asignados a ${selectedCompany}`}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-3xs font-extrabold uppercase tracking-wider text-slate-400 block">Fotografías Asignadas</span>
            <span className="text-xl font-black font-mono text-emerald-700 mt-0.5 block">
              {scopedClients.filter((c) => Boolean(c.photo)).length} / {scopedClients.length}
            </span>
            <span className="text-3xs text-emerald-600 font-semibold">100% con imagen verificada</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <ImageIcon className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-3xs font-extrabold uppercase tracking-wider text-slate-400 block">
              {selectedDate ? `Facturado el ${selectedDate}` : 'Filtro de Búsqueda'}
            </span>
            <span className="text-xl font-black font-mono text-blue-700 mt-0.5 block">
              {selectedDate ? `$${totalDaySalesAmount.toLocaleString('es-ES')}` : filteredClients.length}
            </span>
            <span className="text-3xs text-slate-500 font-semibold">
              {selectedDate ? `${filteredClients.length} resultados mostrados` : 'Resultados mostrados'}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Search className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Control Bar: Search, View Switcher, Export, Add Client, Edit Client */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        
        {/* Search Bar */}
        <div className="relative flex-1 min-w-[240px] sm:max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Buscar por Nombre y/o Razón Social..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-hidden text-slate-900 font-medium"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* View Mode Toggle and Actions */}
        <div className="flex flex-wrap items-center gap-2">
          
          {/* View Mode Switcher */}
          <div className="flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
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
              onClick={() => setViewMode('share')}
              className={`p-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'share' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
              title="Analítica de Cuota de Mercado (Share de Clientes)"
            >
              <PieChart className="w-4 h-4 text-cyan-600" />
              <span className="hidden sm:inline">Share</span>
              <span className="px-1 py-0.2 rounded bg-indigo-100 text-indigo-700 text-3xs font-extrabold hidden md:inline">Nuevo</span>
            </button>
          </div>

          {/* Export CSV */}
          <button
            onClick={handleExportCSV}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Exportar clientes a archivo CSV"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden sm:inline">Exportar CSV</span>
          </button>

          {/* Botón Editar Cliente en barra superior */}
          <button
            onClick={handleOpenSelectToEditModal}
            className="px-3 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Editar un cliente existente"
          >
            <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
            <span>Editar cliente</span>
          </button>

          {/* Botón Añadir Cliente */}
          <button
            onClick={handleOpenCreateModal}
            className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Añadir cliente</span>
          </button>

        </div>

      </div>

      {/* ============================================================ */}
      {/* VISTA 1: TABLA / DIRECTORIO SIMPLIFICADO                     */}
      {/* ============================================================ */}
      {viewMode === 'table' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="py-3.5 px-4 w-28">Fotografía</th>
                  <th className="py-3.5 px-4">Nombre y/o Razón Social</th>
                  <th className="py-3.5 px-4 text-center w-36">Fecha Registro</th>
                  <th className="py-3.5 px-4 text-right w-64">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClients.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      <Building2 className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      <p className="font-semibold text-slate-600">No se encontraron clientes</p>
                      <p className="text-2xs text-slate-400 mt-0.5">Prueba con otro término de búsqueda o añade un nuevo cliente.</p>
                    </td>
                  </tr>
                ) : (
                  filteredClients.map((client) => {
                    const photo = client.photo || resolveClientPhoto(client);
                    return (
                      <tr 
                        key={client.id} 
                        className="hover:bg-indigo-50/40 transition-colors group cursor-pointer"
                        onClick={() => handleOpenEditModal(client)}
                        title="Haz clic para Editar este Cliente"
                      >
                        {/* Fotografía */}
                        <td className="py-3 px-4">
                          <div className="w-16 h-12 rounded-lg bg-white border border-slate-200 p-1 flex items-center justify-center shadow-2xs group-hover:border-indigo-400 group-hover:scale-105 transition-all">
                            <img
                              src={photo}
                              alt={client.name || client.company}
                              className="max-w-full max-h-full object-contain"
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = 'none';
                              }}
                            />
                          </div>
                        </td>

                        {/* Nombre y/o Razón Social */}
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-900 text-sm group-hover:text-indigo-600 transition-colors">
                              {client.name || client.company}
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-3xs font-semibold border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Registrado</span>
                            </span>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-3xs font-mono font-bold border border-indigo-200">
                              {selectedDate ? `Día ${selectedDate}` : formatMonthSpanish(effectiveMonth)}: ${(clientMonthSalesMap.get(client.id) || 0).toLocaleString('es-ES')}
                            </span>
                            {selectedDate && (clientDateActivityMap.get(client.id) || 0) > 0 && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-800 text-3xs font-semibold border border-cyan-200">
                                {clientDateActivityMap.get(client.id)} {clientDateActivityMap.get(client.id) === 1 ? 'actividad' : 'actividades'}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Fecha de Registro */}
                        <td className="py-3 px-4 text-center font-mono text-slate-500 text-2xs">
                          {client.createdAt || 'Activo'}
                        </td>

                        {/* Acciones con Botón Explícito de Editar Cliente */}
                        <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            
                            {/* Opción Explícita EDITAR CLIENTE */}
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(client)}
                              className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                              title="Editar Nombre y Fotografía del cliente"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
                              <span>Editar Cliente</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onOpenLogModalWithClient(client.id, client.assignedSellerId || 'jorge')}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center gap-1 transition-colors cursor-pointer border border-emerald-200"
                              title="Registrar cotización aprobada o venta con este cliente"
                            >
                              <PlusCircle className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="hidden sm:inline">Venta</span>
                            </button>

                            {onDeleteClient && (
                              <button
                                type="button"
                                onClick={() => handleDeleteClient(client)}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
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
              <p className="text-2xs text-slate-400 mt-0.5">Prueba con otro término de búsqueda o añade un nuevo cliente.</p>
            </div>
          ) : (
            filteredClients.map((client) => {
              const photo = client.photo || resolveClientPhoto(client);
              return (
                <div
                  key={client.id}
                  className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs hover:shadow-md hover:border-indigo-300 transition-all flex flex-col justify-between gap-3 group"
                >
                  <div 
                    className="cursor-pointer"
                    onClick={() => handleOpenEditModal(client)}
                    title="Haz clic para Editar este Cliente"
                  >
                    {/* Contenedor de la Fotografía */}
                    <div className="w-full h-24 rounded-lg bg-slate-50 border border-slate-100 p-2 flex items-center justify-center overflow-hidden mb-3 group-hover:bg-indigo-50/20 group-hover:border-indigo-200 transition-colors">
                      <img
                        src={photo}
                        alt={client.name || client.company}
                        className="max-w-full max-h-full object-contain"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                    </div>

                    {/* Nombre / Razón Social */}
                    <h3 className="font-bold text-slate-900 text-sm leading-snug group-hover:text-indigo-600 transition-colors">
                      {client.name || client.company}
                    </h3>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <span className="text-3xs text-slate-400 font-mono">
                        Registrado: {client.createdAt || 'Activo'}
                      </span>
                      <span className="text-3xs font-mono font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                        ${(clientMonthSalesMap.get(client.id) || 0).toLocaleString('es-ES')}
                      </span>
                    </div>
                  </div>

                  {/* Acciones de la Tarjeta: EDITAR CLIENTE */}
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(client)}
                      className="flex-1 py-1.5 px-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Editar Cliente</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenLogModalWithClient(client.id, client.assignedSellerId || 'jorge')}
                      className="py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs"
                      title="Registrar venta con este cliente"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Venta</span>
                    </button>
                    {onDeleteClient && (
                      <button
                        type="button"
                        onClick={() => handleDeleteClient(client)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Eliminar"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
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
                      {c.name || c.company}
                    </option>
                  ))}
                </select>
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

    </div>
  );
};
