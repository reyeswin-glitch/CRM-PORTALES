import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Ban,
  Building2, 
  User, 
  Phone, 
  Mail, 
  MapPin, 
  DollarSign, 
  Calendar, 
  Clock, 
  CheckCircle2, 
  MessageSquare, 
  FileText, 
  Tag, 
  Plus, 
  Trash2, 
  ExternalLink, 
  Send, 
  Star, 
  ShoppingBag, 
  TrendingUp, 
  Sliders, 
  Pin, 
  AlertCircle, 
  Save, 
  X,
  Briefcase,
  History,
  Layers,
  ArrowRight
} from 'lucide-react';
import { 
  Client, 
  ClientStage, 
  Seller, 
  SellerId, 
  ClientPurchase, 
  ClientNote, 
  NoteCategory, 
  ClientPreferences,
  DailyProductionLog
} from '../types';
import { formatBlockedDateEcuador, getClientBlockInfo, isClientBlocked } from '../utils/clientBlock';
import { BlockedClientAlertModal, ClientBlockHistoryModal } from './BlockedClientModal';

interface ClientDetailModalProps {
  client: Client | null;
  isOpen: boolean;
  onClose: () => void;
  sellers: Seller[];
  logs?: DailyProductionLog[];
  onUpdateClient: (updatedClient: Client, options?: { skipAuth?: boolean }) => Promise<boolean | void> | boolean | void;
  onOpenLogModalWithClient: (clientId: string, sellerId: SellerId) => void;
}

const STAGES: { id: ClientStage; label: string; color: string; bg: string }[] = [
  { id: 'lead', label: '1. Lead Inicial', color: 'text-slate-700', bg: 'bg-slate-100 border-slate-300' },
  { id: 'contactado', label: '2. Contactado', color: 'text-blue-700', bg: 'bg-blue-50 border-blue-300' },
  { id: 'propuesta', label: '3. Propuesta Enviada', color: 'text-amber-700', bg: 'bg-amber-50 border-amber-300' },
  { id: 'negociacion', label: '4. Negociación', color: 'text-purple-700', bg: 'bg-purple-50 border-purple-300' },
  { id: 'cerrado_ganado', label: '5. Cerrado Ganado', color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-300' },
  { id: 'cerrado_perdido', label: '6. Cerrado Perdido', color: 'text-rose-700', bg: 'bg-rose-50 border-rose-300' },
];

const PREDEFINED_PRODUCTS = [
  'Pólizas Todo Riesgo Flotas',
  'Rastreo Satelital GPS & Telemetría',
  'Asistencia Vial 24/7',
  'Garantía Mecánica Motor y Caja',
  'Seguros Transporte y Carga Pesada',
  'Dispositivos OBD y Botón de Pánico',
  'Inspecciones Virtuales y Homologación ANT',
  'Póliza de Accidentes y Desgravamen',
];

export const ClientDetailModal: React.FC<ClientDetailModalProps> = ({
  client,
  isOpen,
  onClose,
  sellers,
  logs = [],
  onUpdateClient,
  onOpenLogModalWithClient,
}) => {
  if (!client || !isOpen) return null;

  const [activeTab, setActiveTab] = useState<'contact' | 'purchases' | 'notes' | 'preferences'>('contact');
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);

  // Form states for Contact info
  const [company, setCompany] = useState(client.company || client.name || '');
  const [contactPerson, setContactPerson] = useState(client.contactPerson || '');
  const [position, setPosition] = useState(client.position || '');
  const [email, setEmail] = useState(client.email || '');
  const [secondaryEmail, setSecondaryEmail] = useState(client.secondaryEmail || '');
  const [phone, setPhone] = useState(client.phone || '');
  const [secondaryPhone, setSecondaryPhone] = useState(client.secondaryPhone || '');
  const [city, setCity] = useState(client.city || 'Guayaquil');
  const [address, setAddress] = useState(client.address || '');
  const [assignedSellerId, setAssignedSellerId] = useState<SellerId>(client.assignedSellerId || 'jorge');
  const [stage, setStage] = useState<ClientStage>(client.stage || 'lead');
  const [category, setCategory] = useState(client.category || 'Corporativo');
  const [estimatedValue, setEstimatedValue] = useState<number>(client.estimatedValue || 0);
  const [probability, setProbability] = useState<number>(client.probability || 50);

  // Preferences Form State
  const clientPrefs = client.preferences || {
    preferredChannel: 'whatsapp',
    preferredSchedule: 'Mañanas (09:00 - 12:00)',
    productInterests: ['Pólizas Todo Riesgo Flotas'],
    commercialConditions: 'Crédito comercial a 30 días con transferencia',
    decisionProfile: 'orientado_calidad',
    customRequirements: '',
  };

  const [preferredChannel, setPreferredChannel] = useState<'whatsapp' | 'phone' | 'email' | 'in_person'>(
    clientPrefs.preferredChannel || 'whatsapp'
  );
  const [preferredSchedule, setPreferredSchedule] = useState(clientPrefs.preferredSchedule || 'Mañanas (09:00 - 12:00)');
  const [productInterests, setProductInterests] = useState<string[]>(clientPrefs.productInterests || []);
  const [newCustomProduct, setNewCustomProduct] = useState('');
  const [commercialConditions, setCommercialConditions] = useState(clientPrefs.commercialConditions || '');
  const [decisionProfile, setDecisionProfile] = useState<ClientPreferences['decisionProfile']>(
    clientPrefs.decisionProfile || 'orientado_calidad'
  );
  const [customRequirements, setCustomRequirements] = useState(clientPrefs.customRequirements || '');

  // Purchases State
  const [showAddPurchaseModal, setShowAddPurchaseModal] = useState(false);
  const [showBlockedPurchaseAlert, setShowBlockedPurchaseAlert] = useState(false);
  const [showBlockHistoryModal, setShowBlockHistoryModal] = useState(false);
  const [purchaseAmount, setPurchaseAmount] = useState(2500);
  const [purchaseProduct, setPurchaseProduct] = useState('Póliza Colectiva Todo Riesgo');
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [purchaseStatus, setPurchaseStatus] = useState<ClientPurchase['status']>('completado');
  const [purchaseSellerId, setPurchaseSellerId] = useState<SellerId>(assignedSellerId);
  const [purchaseInvoice, setPurchaseInvoice] = useState('');
  const [purchaseNotes, setPurchaseNotes] = useState('');

  // Notes State
  const [newNoteText, setNewNoteText] = useState('');
  const [newNoteCategory, setNewNoteCategory] = useState<NoteCategory>('llamada');
  const [newNoteSellerId, setNewNoteSellerId] = useState<SellerId>(assignedSellerId);
  const [isNotePinned, setIsNotePinned] = useState(false);

  // Assigned seller details
  const currentSeller = sellers.find((s) => s.id === assignedSellerId);

  // Trigger feedback flash
  const triggerNotification = (msg: string) => {
    setSaveSuccessMessage(msg);
    setTimeout(() => setSaveSuccessMessage(null), 3500);
  };

  // 1. Handle Save Contact & General Info
  const handleSaveContactInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated: Client = {
      ...client,
      company,
      name: company,
      contactPerson,
      position,
      email,
      secondaryEmail,
      phone,
      secondaryPhone,
      city,
      address,
      assignedSellerId,
      stage,
      category,
      estimatedValue: Number(estimatedValue) || 0,
      probability: Number(probability) || 50,
      updatedAt: new Date().toISOString(),
      lastUpdatedBySellerId: assignedSellerId,
      lastUpdatedByName: currentSeller?.name || 'Vendedor',
    };
    const saved = await onUpdateClient(updated);
    if (saved === false) return;
    triggerNotification('✅ Información de contacto actualizada y sincronizada en tiempo real.');
  };

  // 2. Handle Save Preferences (preserves existing block metadata inside client.preferences)
  const handleSavePreferences = async () => {
    const updatedPrefs: ClientPreferences = {
      ...clientPrefs,
      preferredChannel,
      preferredSchedule,
      productInterests,
      commercialConditions,
      decisionProfile,
      customRequirements,
    };

    const updated: Client = {
      ...client,
      preferences: updatedPrefs,
      updatedAt: new Date().toISOString(),
      lastUpdatedBySellerId: assignedSellerId,
      lastUpdatedByName: currentSeller?.name || 'Vendedor',
    };
    const saved = await onUpdateClient(updated);
    if (saved === false) return;
    triggerNotification('✅ Preferencias del cliente guardadas en la nube.');
  };

  const handleToggleProductInterest = (item: string) => {
    setProductInterests((prev) =>
      prev.includes(item) ? prev.filter((p) => p !== item) : [...prev, item]
    );
  };

  const handleAddCustomProductInterest = () => {
    if (!newCustomProduct.trim()) return;
    if (!productInterests.includes(newCustomProduct.trim())) {
      setProductInterests((prev) => [...prev, newCustomProduct.trim()]);
    }
    setNewCustomProduct('');
  };

  // 3. Handle Add Purchase (requires Admin authorization if client is blocked)
  const executeSavePurchase = async () => {
    const sellerObj = sellers.find((s) => s.id === purchaseSellerId);
    const newPurchase: ClientPurchase = {
      id: `pur-${Date.now().toString().slice(-6)}`,
      date: purchaseDate,
      amount: Number(purchaseAmount) || 0,
      productService: purchaseProduct,
      sellerId: purchaseSellerId,
      sellerName: sellerObj?.name || 'Asesor Comercial',
      status: purchaseStatus,
      invoiceOrRefNumber: purchaseInvoice || `REF-${Math.floor(1000 + Math.random() * 9000)}`,
      notes: purchaseNotes,
    };

    const currentPurchases = client.purchaseHistory || [];
    const updatedPurchases = [newPurchase, ...currentPurchases];

    const updated: Client = {
      ...client,
      purchaseHistory: updatedPurchases,
      lastInteractionDate: purchaseDate,
      stage: 'cerrado_ganado',
      probability: 100,
      updatedAt: new Date().toISOString(),
      lastUpdatedBySellerId: purchaseSellerId,
      lastUpdatedByName: sellerObj?.name || 'Vendedor',
    };

    const saved = await onUpdateClient(updated, { skipAuth: true });
    if (saved === false) return;
    setShowAddPurchaseModal(false);
    setPurchaseNotes('');
    setPurchaseInvoice('');
    triggerNotification('✅ Nueva compra registrada en el historial del cliente.');
  };

  const handleAddPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isClientBlocked(client)) {
      setShowBlockedPurchaseAlert(true);
      return;
    }
    await executeSavePurchase();
  };

  // 4. Handle Add Note
  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;

    const sellerObj = sellers.find((s) => s.id === newNoteSellerId);
    const now = new Date();
    const formattedDate = `${now.toISOString().split('T')[0]} ${now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;

    const newNoteItem: ClientNote = {
      id: `not-${Date.now().toString().slice(-6)}`,
      authorSellerId: newNoteSellerId,
      authorSellerName: sellerObj?.name || 'Asesor Comercial',
      category: newNoteCategory,
      text: newNoteText.trim(),
      createdAt: formattedDate,
      isPinned: isNotePinned,
    };

    const currentNotes = client.importantNotes || [];
    const updatedNotes = isNotePinned 
      ? [newNoteItem, ...currentNotes] 
      : [...currentNotes, newNoteItem];

    const updated: Client = {
      ...client,
      importantNotes: updatedNotes,
      lastInteractionDate: now.toISOString().split('T')[0],
      updatedAt: now.toISOString(),
      lastUpdatedBySellerId: newNoteSellerId,
      lastUpdatedByName: sellerObj?.name || 'Vendedor',
    };

    const saved = await onUpdateClient(updated, { skipAuth: true });
    if (saved === false) return;
    setNewNoteText('');
    setIsNotePinned(false);
    triggerNotification('✅ Nota importante agregada a la bitácora del cliente.');
  };

  const handleDeleteNote = async (noteId: string) => {
    const currentNotes = client.importantNotes || [];
    const updatedNotes = currentNotes.filter((n) => n.id !== noteId);
    const updated: Client = {
      ...client,
      importantNotes: updatedNotes,
      updatedAt: new Date().toISOString(),
    };
    const saved = await onUpdateClient(updated);
    if (saved === false) return;
    triggerNotification('Nota eliminada de la bitácora.');
  };

  // Filter logs associated with this client
  const clientLogs = logs.filter(
    (l) => l.clientId === client.id || l.clientCompany?.toLowerCase() === client.company.toLowerCase()
  );

  // Compute total purchases
  const directPurchases = client.purchaseHistory || [];
  const totalDirectAmount = directPurchases.reduce((sum, p) => sum + p.amount, 0);
  const totalLogsAmount = clientLogs
    .filter((l) => l.activityType === 'venta_cerrada' || l.activityType === 'cotizacion_aprobada')
    .reduce((sum, l) => sum + l.amount, 0);
  
  // Total purchases combined
  const grandTotalPurchases = Math.max(totalDirectAmount, totalLogsAmount);
  const totalTransactionsCount = Math.max(directPurchases.length, clientLogs.length);
  const averageTicket = totalTransactionsCount > 0 ? grandTotalPurchases / totalTransactionsCount : 0;
  const lastPurchaseDate = directPurchases[0]?.date || clientLogs[0]?.date || client.lastInteractionDate;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 animate-fadeIn">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 14 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="bg-white w-full max-w-5xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header Strip with Live Sync Indicator */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white px-5 py-4 border-b border-indigo-900/40 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-indigo-500 to-blue-500 text-white flex items-center justify-center font-black text-lg shadow-md ring-2 ring-white/20">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight text-white">
                  {client.company}
                </h2>
                <span className="text-2xs font-extrabold uppercase px-2 py-0.5 rounded-full bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
                  {client.category}
                </span>
                <span className="text-2xs px-2 py-0.5 rounded-full bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 flex items-center gap-1 font-mono">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span>En Tiempo Real · 3 Vendedores</span>
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-300 mt-0.5">
                <span>{client.contactPerson ? `${client.contactPerson} (${client.position || 'Contacto'})` : 'Sin contacto registrado'}</span>
                <span>·</span>
                <span className="flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-indigo-400" />
                  {client.city || 'Ecuador'}
                </span>
                <span>·</span>
                <span className="text-2xs text-indigo-300">
                  Asesor: <strong className="text-white">{currentSeller?.name}</strong> ({currentSeller?.dealerCompany})
                </span>
              </div>
            </div>
          </div>

          {/* Quick Actions & Close */}
          <div className="flex items-center gap-2">
            {client.phone && (
              <a
                href={`https://wa.me/${client.phone.replace(/[^0-9]/g, '')}?text=Hola%20${encodeURIComponent(client.contactPerson || client.company)},%20te%20saludamos%20de%20Surmotor%20/%20Lanzoty.`}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs"
                title="Abrir WhatsApp directo"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">WhatsApp</span>
              </a>
            )}
            {client.phone && (
              <a
                href={`tel:${client.phone}`}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors border border-slate-700"
                title="Llamada telefónica"
              >
                <Phone className="w-3.5 h-3.5 text-cyan-400" />
                <span className="hidden sm:inline">Llamar</span>
              </a>
            )}
            <button
              onClick={() => onOpenLogModalWithClient(client.id, client.assignedSellerId || 'jorge')}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Producción</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Blocked Client Notice / Block History Banner */}
        {(() => {
          const blockInfo = getClientBlockInfo(client);
          if (!blockInfo.isBlocked && blockInfo.historyCount === 0) return null;
          return (
            <div className={`border-b px-4 sm:px-5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0 ${
              blockInfo.isBlocked ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50/70 border-emerald-200'
            }`}>
              <div className="flex items-start sm:items-center gap-2 min-w-0">
                <div className={`w-7 h-7 rounded-lg text-white flex items-center justify-center shrink-0 ${
                  blockInfo.isBlocked ? 'bg-rose-600' : 'bg-emerald-600'
                }`}>
                  {blockInfo.isBlocked ? <Ban className="w-4 h-4" /> : <History className="w-4 h-4" />}
                </div>
                <div className={`min-w-0 text-xs ${blockInfo.isBlocked ? 'text-rose-900' : 'text-emerald-950'}`}>
                  {blockInfo.isBlocked ? (
                    <>
                      <span className="font-extrabold uppercase tracking-wide text-rose-700 mr-1.5">
                        Cliente Bloqueado
                      </span>
                      <span className="text-[11px] text-rose-800">
                        Las nuevas transacciones requieren contraseña de Administrador. Ningún registro histórico ha sido borrado.
                        {blockInfo.blockedAt ? ` · Bloqueado el ${formatBlockedDateEcuador(blockInfo.blockedAt)}` : ''}
                        {blockInfo.blockedBy ? ` · por ${blockInfo.blockedBy}` : ''}
                        {blockInfo.blockedReason ? ` · Motivo: ${blockInfo.blockedReason}` : ''}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="font-extrabold uppercase tracking-wide text-emerald-700 mr-1.5">
                        Cliente Activo
                      </span>
                      <span className="text-[11px] text-emerald-900">
                        Registra {blockInfo.historyCount} {blockInfo.historyCount === 1 ? 'movimiento' : 'movimientos'} en historial de bloqueos/desbloqueos
                        {blockInfo.lastUnblockedAt ? ` · Último desbloqueo: ${formatBlockedDateEcuador(blockInfo.lastUnblockedAt)}` : ''}.
                      </span>
                    </>
                  )}
                </div>
              </div>
              {blockInfo.historyCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowBlockHistoryModal(true)}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Ver historial ({blockInfo.historyCount})</span>
                </button>
              )}
            </div>
          );
        })()}

        {/* Success Alert Banner */}
        <AnimatePresence>
          {saveSuccessMessage && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="bg-emerald-500 text-white px-4 py-2 text-xs font-bold text-center flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{saveSuccessMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* KPI Strip of the Client */}
        <div className="bg-slate-50 border-b border-slate-200 px-5 py-3 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3 shrink-0">
          <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
            <span className="text-3xs font-extrabold uppercase tracking-wider text-slate-400 block">Total Comprado</span>
            <span className="text-sm font-black font-mono text-emerald-700">
              ${grandTotalPurchases.toLocaleString('es-ES')}
            </span>
          </div>

          <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
            <span className="text-3xs font-extrabold uppercase tracking-wider text-slate-400 block">Transacciones</span>
            <span className="text-sm font-black font-mono text-slate-800">
              {totalTransactionsCount} {totalTransactionsCount === 1 ? 'compra' : 'compras'}
            </span>
          </div>

          <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
            <span className="text-3xs font-extrabold uppercase tracking-wider text-slate-400 block">Ticket Promedio</span>
            <span className="text-sm font-black font-mono text-indigo-700">
              ${Math.round(averageTicket).toLocaleString('es-ES')}
            </span>
          </div>

          <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
            <span className="text-3xs font-extrabold uppercase tracking-wider text-slate-400 block">Última Compra</span>
            <span className="text-xs font-bold font-mono text-slate-700">
              {lastPurchaseDate || 'Sin registro'}
            </span>
          </div>

          <div className="hidden lg:block bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
            <span className="text-3xs font-extrabold uppercase tracking-wider text-slate-400 block">Canal Preferido</span>
            <span className="text-xs font-bold text-slate-700 capitalize flex items-center gap-1 mt-0.5">
              <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
              {preferredChannel} · {preferredSchedule.split(' ')[0]}
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-white border-b border-slate-200 px-5 flex items-center gap-2 overflow-x-auto shrink-0">
          <button
            onClick={() => setActiveTab('contact')}
            className={`py-3 px-3 text-xs font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'contact'
                ? 'border-indigo-600 text-indigo-700 bg-indigo-50/50'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <User className="w-4 h-4" />
            <span>1. Información de Contacto</span>
          </button>

          <button
            onClick={() => setActiveTab('purchases')}
            className={`py-3 px-3 text-xs font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'purchases'
                ? 'border-indigo-600 text-indigo-700 bg-indigo-50/50'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>2. Historial de Compras ({directPurchases.length + clientLogs.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('notes')}
            className={`py-3 px-3 text-xs font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'notes'
                ? 'border-indigo-600 text-indigo-700 bg-indigo-50/50'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>3. Notas Importantes ({client.importantNotes?.length || 0})</span>
          </button>

          <button
            onClick={() => setActiveTab('preferences')}
            className={`py-3 px-3 text-xs font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'preferences'
                ? 'border-indigo-600 text-indigo-700 bg-indigo-50/50'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>4. Preferencias Comerciales</span>
          </button>
        </div>

        {/* Tab Contents (Scrollable body) */}
        <div className="p-5 overflow-y-auto flex-1 space-y-6">
          
          {/* TAB 1: INFORMACIÓN DE CONTACTO */}
          {activeTab === 'contact' && (
            <form onSubmit={handleSaveContactInfo} className="space-y-5">
              <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-900">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Acceso compartido y simultáneo:</span> Cualquier dato modificado se actualiza en tiempo real en la nube para los 3 asesores (Jorge Rubio, Juan Carranza y Rodolfo Quillupangui).
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Empresa & Persona */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Nombre de la Empresa / Aseguradora *</label>
                  <input
                    type="text"
                    required
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-medium text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    placeholder="Ej. Zurich Seguros, AIG Metropolitana..."
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Persona de Contacto Principal *</label>
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-medium text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    placeholder="Ej. Ing. Carlos Mendoza"
                  />
                </div>

                {/* Cargo / Rol */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Cargo / Posición en la Empresa</label>
                  <input
                    type="text"
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-medium text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    placeholder="Ej. Gerente de Siniestros y Flotas, Jefe de Compras..."
                  />
                </div>

                {/* Categoría de Cuenta */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Categoría Comercial</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as any)}
                    className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-medium text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  >
                    <option value="Enterprise">Enterprise (Cuentas Clave)</option>
                    <option value="Corporativo">Corporativo (Aseguradoras / Flotas)</option>
                    <option value="PYME">PYME (Medianas y Pequeñas)</option>
                    <option value="Retail">Retail (Concesionarios / Particulares)</option>
                  </select>
                </div>

                {/* Emails */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Correo Electrónico Principal</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-medium text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    placeholder="contacto@empresa.com.ec"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Correo Secundario / Facturación</label>
                  <input
                    type="email"
                    value={secondaryEmail}
                    onChange={(e) => setSecondaryEmail(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-medium text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    placeholder="facturacion@empresa.com.ec"
                  />
                </div>

                {/* Teléfonos */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Teléfono Celular / WhatsApp Directo *</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-medium text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                      placeholder="+593 99 123 4567"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Teléfono Convencional / PBX</label>
                  <input
                    type="text"
                    value={secondaryPhone}
                    onChange={(e) => setSecondaryPhone(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-medium text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    placeholder="+593 4 220 5500"
                  />
                </div>

                {/* Ciudad y Dirección */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Ciudad / Provincia</label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-medium text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  >
                    <option value="Guayaquil">Guayaquil (Surmotor)</option>
                    <option value="Quito">Quito (Matriz / Lanzoty)</option>
                    <option value="Cuenca">Cuenca</option>
                    <option value="Ambato">Ambato</option>
                    <option value="Manta">Manta / Manabí</option>
                    <option value="Machala">Machala / El Oro</option>
                    <option value="Santo Domingo">Santo Domingo</option>
                    <option value="Otra">Otra Ciudad</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Dirección Física / Sucursal</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-medium text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    placeholder="Av. Principal, Edificio, Oficina..."
                  />
                </div>

                {/* Asignación de Vendedor */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Asesor Comercial Asignado *</label>
                  <select
                    value={assignedSellerId}
                    onChange={(e) => setAssignedSellerId(e.target.value as SellerId)}
                    className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  >
                    {sellers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.dealerCompany}) - Meta: ${s.monthlyTarget.toLocaleString('es-ES')}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Etapa Comercial */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Etapa en el Pipeline *</label>
                  <select
                    value={stage}
                    onChange={(e) => setStage(e.target.value as ClientStage)}
                    className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  >
                    {STAGES.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Valor Estimado y Probabilidad */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Valor Estimado del Negocio ($ USD)</label>
                  <div className="relative">
                    <DollarSign className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={estimatedValue}
                      onChange={(e) => setEstimatedValue(Number(e.target.value))}
                      className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg pl-8 pr-3 py-2 font-mono font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Probabilidad de Cierre (%)</label>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={probability}
                      onChange={(e) => setProbability(Number(e.target.value))}
                      className="flex-1 accent-indigo-600"
                    />
                    <span className="font-mono font-bold text-xs text-indigo-700 w-12 text-right">
                      {probability}%
                    </span>
                  </div>
                </div>

              </div>

              {/* Action buttons */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                <span className="text-2xs text-slate-400">
                  {client.updatedAt ? `Última edición: ${new Date(client.updatedAt).toLocaleString('es-ES')}` : 'Registro creado'}
                </span>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-2 shadow-md shadow-indigo-600/30 transition-all cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Guardar Información de Contacto</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: HISTORIAL DE COMPRAS */}
          {activeTab === 'purchases' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Historial Transaccional y Compras Registradas</h3>
                  <p className="text-xs text-slate-500">
                    Registro de todas las compras, pólizas emitidas y cotizaciones aprobadas para esta cuenta.
                  </p>
                </div>
                <button
                  onClick={() => setShowAddPurchaseModal(true)}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Registrar Compra / Venta</span>
                </button>
              </div>

              {/* Direct purchases list */}
              {directPurchases.length > 0 ? (
                <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="py-2.5 px-3">Fecha</th>
                        <th className="py-2.5 px-3">Producto / Servicio</th>
                        <th className="py-2.5 px-3">Vendedor Responsable</th>
                        <th className="py-2.5 px-3">Comprobante / Ref</th>
                        <th className="py-2.5 px-3">Estado</th>
                        <th className="py-2.5 px-3 text-right">Monto ($ USD)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {directPurchases.map((purchase) => (
                        <tr key={purchase.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                            {purchase.date}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-slate-900">{purchase.productService}</div>
                            {purchase.notes && <div className="text-3xs text-slate-500">{purchase.notes}</div>}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-medium text-slate-700">{purchase.sellerName || purchase.sellerId}</span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-2xs text-slate-500">
                            {purchase.invoiceOrRefNumber || 'N/A'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-3xs font-extrabold uppercase ${
                              purchase.status === 'facturado'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : purchase.status === 'completado'
                                ? 'bg-blue-100 text-blue-800 border border-blue-300'
                                : 'bg-amber-100 text-amber-800 border border-amber-300'
                            }`}>
                              {purchase.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                            ${purchase.amount.toLocaleString('es-ES')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-8 text-center space-y-2">
                  <ShoppingBag className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-xs font-bold text-slate-700">No se han registrado compras directas aún</p>
                  <p className="text-2xs text-slate-500 max-w-sm mx-auto">
                    Haz clic en "+ Registrar Compra / Venta" para documentar un nuevo cierre, cotización ganada o contrato firmado.
                  </p>
                </div>
              )}

              {/* Linked Production Logs from Daily Sales */}
              {clientLogs.length > 0 && (
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Actividad Registrada en Reportes Diarios de Producción ({clientLogs.length})</span>
                    </h4>
                    <span className="text-2xs font-mono text-slate-500">
                      Sincronizado con sistema general
                    </span>
                  </div>

                  <div className="space-y-2">
                    {clientLogs.map((log) => (
                      <div
                        key={log.id}
                        className="p-2.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-slate-500 text-2xs">{log.date} {log.time}</span>
                          <span className="font-bold text-slate-800">{log.productService || log.activityType}</span>
                          <span className="text-2xs text-slate-500">({log.sellerId})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-emerald-700">
                            ${log.amount.toLocaleString('es-ES')}
                          </span>
                          <span className="text-3xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 uppercase">
                            {log.outcome}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: NOTAS IMPORTANTES Y BITÁCORA */}
          {activeTab === 'notes' && (
            <div className="space-y-5">
              
              {/* Form to add new note */}
              <form onSubmit={handleAddNote} className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Añadir Nueva Nota o Acuerdo Comercial</span>
                </h4>

                <textarea
                  required
                  rows={2}
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder="Escribe detalles de la conversación, acuerdos sobre precios, compromisos de entrega, objeciones o puntos a considerar..."
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2.5 text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                />

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-3">
                    {/* Category Selector */}
                    <div className="flex items-center gap-1.5">
                      <span className="text-2xs font-bold text-slate-500">Categoría:</span>
                      <select
                        value={newNoteCategory}
                        onChange={(e) => setNewNoteCategory(e.target.value as NoteCategory)}
                        className="text-xs bg-white border border-slate-300 rounded-md px-2 py-1 font-medium text-slate-800"
                      >
                        <option value="llamada">📞 Llamada Telefónica</option>
                        <option value="reunion">🤝 Reunión Presencial</option>
                        <option value="acuerdo">📜 Acuerdo Comercial</option>
                        <option value="urgente">⚠️ Nota Urgente</option>
                        <option value="observacion">📝 Observación General</option>
                      </select>
                    </div>

                    {/* Author Seller */}
                    <div className="flex items-center gap-1.5">
                      <span className="text-2xs font-bold text-slate-500">Autor:</span>
                      <select
                        value={newNoteSellerId}
                        onChange={(e) => setNewNoteSellerId(e.target.value as SellerId)}
                        className="text-xs bg-white border border-slate-300 rounded-md px-2 py-1 font-medium text-slate-800"
                      >
                        {sellers.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>

                    {/* Pin checkbox */}
                    <label className="flex items-center gap-1 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isNotePinned}
                        onChange={(e) => setIsNotePinned(e.target.checked)}
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Fijar arriba</span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Guardar Nota</span>
                  </button>
                </div>
              </form>

              {/* Notes timeline */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-700 flex items-center justify-between">
                  <span>Historial Cronológico de Notas ({client.importantNotes?.length || 0})</span>
                  <span className="text-3xs text-slate-400 font-normal">Visible por los 3 vendedores</span>
                </h4>

                {client.importantNotes && client.importantNotes.length > 0 ? (
                  <div className="space-y-2.5">
                    {client.importantNotes.map((note) => {
                      const categoryColors = {
                        llamada: 'bg-blue-50 border-blue-200 text-blue-800',
                        reunion: 'bg-purple-50 border-purple-200 text-purple-800',
                        acuerdo: 'bg-emerald-50 border-emerald-200 text-emerald-800',
                        urgente: 'bg-rose-50 border-rose-200 text-rose-800',
                        observacion: 'bg-slate-50 border-slate-200 text-slate-800',
                      };

                      return (
                        <div
                          key={note.id}
                          className={`p-3.5 rounded-xl border transition-all ${
                            note.isPinned 
                              ? 'bg-amber-50/50 border-amber-300 shadow-xs' 
                              : 'bg-white border-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2">
                              {note.isPinned && (
                                <span className="p-1 rounded bg-amber-200 text-amber-800" title="Nota fijada">
                                  <Pin className="w-3 h-3" />
                                </span>
                              )}
                              <span className={`text-3xs font-extrabold uppercase px-2 py-0.5 rounded-full border ${categoryColors[note.category] || categoryColors.observacion}`}>
                                {note.category}
                              </span>
                              <span className="text-xs font-bold text-slate-800">
                                {note.authorSellerName}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="text-3xs text-slate-400 font-mono">
                                {note.createdAt}
                              </span>
                              <button
                                onClick={() => handleDeleteNote(note.id)}
                                title="Eliminar nota"
                                className="text-slate-400 hover:text-rose-600 p-1 rounded transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap pl-1">
                            {note.text}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
                    No hay notas registradas para este cliente todavía.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: PREFERENCIAS DEL CLIENTE */}
          {activeTab === 'preferences' && (
            <div className="space-y-6">
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                
                {/* Canal Preferido */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                  <label className="text-xs font-bold text-slate-800 block">
                    Canal Preferido de Comunicación
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'whatsapp', label: 'WhatsApp', icon: MessageSquare, color: 'text-emerald-600' },
                      { id: 'phone', label: 'Llamada Directa', icon: Phone, color: 'text-blue-600' },
                      { id: 'email', label: 'Correo Electrónico', icon: Mail, color: 'text-indigo-600' },
                      { id: 'in_person', label: 'Reunión Presencial', icon: User, color: 'text-amber-600' },
                    ].map((ch) => {
                      const Icon = ch.icon;
                      const isSelected = preferredChannel === ch.id;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => setPreferredChannel(ch.id as any)}
                          className={`p-2.5 rounded-lg border text-left text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <Icon className={`w-4 h-4 ${isSelected ? 'text-white' : ch.color}`} />
                          <span>{ch.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Horario de Contacto */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                  <label className="text-xs font-bold text-slate-800 block">
                    Horario Preferido de Atención
                  </label>
                  <select
                    value={preferredSchedule}
                    onChange={(e) => setPreferredSchedule(e.target.value)}
                    className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2.5 font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  >
                    <option value="Mañanas (08:30 - 11:30)">Mañanas tempranas (08:30 - 11:30)</option>
                    <option value="Mediodía (11:30 - 13:30)">Mediodía antes de almuerzo (11:30 - 13:30)</option>
                    <option value="Tardes (14:30 - 17:00)">Tardes de trabajo (14:30 - 17:00)</option>
                    <option value="Fin de Jornada (16:30 - 18:00)">Cierre de jornada (16:30 - 18:00)</option>
                    <option value="Cualquier horario hábil">Cualquier horario hábil (Lun a Vie)</option>
                  </select>
                </div>

                {/* Perfil de Decisión */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                  <label className="text-xs font-bold text-slate-800 block">
                    Perfil del Tomador de Decisión
                  </label>
                  <select
                    value={decisionProfile}
                    onChange={(e) => setDecisionProfile(e.target.value as any)}
                    className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2.5 font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  >
                    <option value="orientado_calidad">Orientado a Calidad / Cobertura Máxima</option>
                    <option value="sensible_precio">Sensible al Precio / Busca Descuentos y Promos</option>
                    <option value="decisor_rapido">Decisor Rápido / Cierres Ágiles</option>
                    <option value="requiere_comite">Requiere Aprobación de Comité Técnico / Directorio</option>
                  </select>
                </div>

                {/* Condiciones Comerciales Acordadas */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                  <label className="text-xs font-bold text-slate-800 block">
                    Condiciones Comerciales y de Pago Acordadas
                  </label>
                  <input
                    type="text"
                    value={commercialConditions}
                    onChange={(e) => setCommercialConditions(e.target.value)}
                    placeholder="Ej. Crédito a 30 días, retención en la fuente, transferencia..."
                    className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2.5 font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  />
                </div>

              </div>

              {/* Productos de Interés */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                <label className="text-xs font-bold text-slate-800 block">
                  Productos y Servicios de Mayor Interés
                </label>
                <div className="flex flex-wrap gap-2">
                  {PREDEFINED_PRODUCTS.map((prod) => {
                    const isSelected = productInterests.includes(prod);
                    return (
                      <button
                        key={prod}
                        type="button"
                        onClick={() => handleToggleProductInterest(prod)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer flex items-center gap-1.5 ${
                          isSelected
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                        }`}
                      >
                        {isSelected && <CheckCircle2 className="w-3.5 h-3.5" />}
                        <span>{prod}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom product input */}
                <div className="flex items-center gap-2 pt-1 max-w-md">
                  <input
                    type="text"
                    value={newCustomProduct}
                    onChange={(e) => setNewCustomProduct(e.target.value)}
                    placeholder="Agregar otro producto de interés..."
                    className="flex-1 text-xs bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomProductInterest}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold hover:bg-slate-700"
                  >
                    + Añadir
                  </button>
                </div>
              </div>

              {/* Requerimientos Especiales */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                <label className="text-xs font-bold text-slate-800 block">
                  Requerimientos Técnicos o Consideraciones Especiales
                </label>
                <textarea
                  rows={2}
                  value={customRequirements}
                  onChange={(e) => setCustomRequirements(e.target.value)}
                  placeholder="Detalles sobre normativas, inspecciones en taller, homologaciones o peticiones de gerencia..."
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2.5 font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                />
              </div>

              {/* Save Preferences Button */}
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={handleSavePreferences}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-2 shadow-md shadow-indigo-600/30 transition-all cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Guardar Preferencias Comerciales</span>
                </button>
              </div>

            </div>
          )}

        </div>

      </motion.div>

      {/* Submodal to Add a Purchase */}
      <AnimatePresence>
        {showAddPurchaseModal && (
          <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 animate-fadeIn">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white w-full max-w-lg rounded-2xl p-5 shadow-2xl border border-slate-200 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-emerald-600" />
                  <h3 className="text-sm font-bold text-slate-900">Registrar Compra o Cotización Aprobada</h3>
                </div>
                <button
                  onClick={() => setShowAddPurchaseModal(false)}
                  className="text-slate-400 hover:text-slate-700 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddPurchase} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-2xs font-bold text-slate-700">Monto ($ USD) *</label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={purchaseAmount}
                      onChange={(e) => setPurchaseAmount(Number(e.target.value))}
                      className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono font-bold text-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-2xs font-bold text-slate-700">Fecha de Compra *</label>
                    <input
                      type="date"
                      required
                      value={purchaseDate}
                      onChange={(e) => setPurchaseDate(e.target.value)}
                      className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-slate-900"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-2xs font-bold text-slate-700">Producto / Servicio Adquirido *</label>
                  <input
                    type="text"
                    required
                    value={purchaseProduct}
                    onChange={(e) => setPurchaseProduct(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-medium text-slate-900"
                    placeholder="Ej. Póliza Flota Pesada, Rastreo Satelital..."
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-2xs font-bold text-slate-700">Vendedor Gestor *</label>
                    <select
                      value={purchaseSellerId}
                      onChange={(e) => setPurchaseSellerId(e.target.value as SellerId)}
                      className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-medium text-slate-900"
                    >
                      {sellers.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-2xs font-bold text-slate-700">Estado de la Venta *</label>
                    <select
                      value={purchaseStatus}
                      onChange={(e) => setPurchaseStatus(e.target.value as any)}
                      className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-medium text-slate-900"
                    >
                      <option value="completado">Completado</option>
                      <option value="facturado">Facturado</option>
                      <option value="cotizado_aprobado">Cotización Aprobada</option>
                      <option value="en_tramite">En Trámite</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-2xs font-bold text-slate-700">N° Factura, Póliza o Referencia</label>
                  <input
                    type="text"
                    value={purchaseInvoice}
                    onChange={(e) => setPurchaseInvoice(e.target.value)}
                    placeholder="Ej. FAC-001-9982, POL-2026-X"
                    className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-2xs font-bold text-slate-700">Observaciones</label>
                  <input
                    type="text"
                    value={purchaseNotes}
                    onChange={(e) => setPurchaseNotes(e.target.value)}
                    placeholder="Notas sobre el cierre o condiciones de entrega..."
                    className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAddPurchaseModal(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                  >
                    Guardar Compra
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <BlockedClientAlertModal
        client={showBlockedPurchaseAlert ? client : null}
        operationLabel="registrar una compra directa"
        onCancel={() => setShowBlockedPurchaseAlert(false)}
        onAuthorizeAdmin={() => {
          setShowBlockedPurchaseAlert(false);
          void executeSavePurchase();
        }}
      />
      <ClientBlockHistoryModal
        client={showBlockHistoryModal ? client : null}
        onClose={() => setShowBlockHistoryModal(false)}
      />
    </div>
  );
};
