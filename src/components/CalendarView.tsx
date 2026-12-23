import React, { useEffect, useState } from 'react';
import { 
  Calendar as CalendarIcon, 
  CheckCircle, 
  ChevronLeft, 
  ChevronRight, 
  Clock, 
  Download, 
  ExternalLink, 
  MapPin, 
  Plus, 
  RefreshCw, 
  ShieldAlert,
  User 
} from 'lucide-react';
import { CalendarEvent, Seller, Client, SellerId } from '../types';
import { 
  formatDateSpanish, 
  createGoogleCalendarUrl, 
  downloadCalendarIcs 
} from '../utils/calendar';
import { isClientBlocked } from '../utils/clientBlock';
import { BlockedClientAlertModal } from './BlockedClientModal';

interface CalendarViewProps {
  events: CalendarEvent[];
  sellers: Seller[];
  clients: Client[];
  onAddEvent: (event: CalendarEvent) => Promise<boolean | void> | boolean | void;
  onToggleEventStatus: (eventId: string) => Promise<boolean | void> | boolean | void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  events,
  sellers,
  clients,
  onAddEvent,
  onToggleEventStatus,
}) => {
  const [selectedSeller, setSelectedSeller] = useState<SellerId | 'all'>('all');
  const [viewMode, setViewMode] = useState<'agenda' | 'month'>('agenda');
  const [showAddModal, setShowAddModal] = useState(false);

  // New Event Form State
  const today = new Date().toISOString().split('T')[0];
  const [newTitle, setNewTitle] = useState('');
  const [newSellerId, setNewSellerId] = useState<SellerId>(sellers[0]?.id || 'jorge');
  const [newClientId, setNewClientId] = useState<string>(() => clients.find((c) => !isClientBlocked(c))?.id || '');
  const [authorizedBlockedClientIds, setAuthorizedBlockedClientIds] = useState<string[]>([]);
  const [pendingBlockedClient, setPendingBlockedClient] = useState<Client | null>(null);
  const [newDate, setNewDate] = useState<string>(today);
  const [newTime, setNewTime] = useState<string>('11:00');
  const [newDuration, setNewDuration] = useState<number>(45);
  const [newType, setNewType] = useState<CalendarEvent['type']>('llamada');
  const [newLocation, setNewLocation] = useState('Google Meet / Llamada');
  const [newNotes, setNewNotes] = useState('');

  useEffect(() => {
    setAuthorizedBlockedClientIds([]);
    setPendingBlockedClient(null);
    if (showAddModal) {
      setNewClientId((prev) => {
        const current = clients.find((c) => c.id === prev);
        if (current && !isClientBlocked(current)) return prev;
        return clients.find((c) => !isClientBlocked(c))?.id || '';
      });
    }
  }, [showAddModal]);

  const handleSelectNewClient = (nextId: string) => {
    const target = clients.find((c) => c.id === nextId);
    if (target && isClientBlocked(target) && !authorizedBlockedClientIds.includes(target.id)) {
      setPendingBlockedClient(target);
      return;
    }
    setNewClientId(nextId);
  };

  // Filter events
  const filteredEvents = events.filter((e) => {
    if (selectedSeller !== 'all' && e.sellerId !== selectedSeller) return false;
    return true;
  }).sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = clients.find((c) => c.id === newClientId);
    if (!newTitle) return;
    if (!client) return;
    if (isClientBlocked(client) && !authorizedBlockedClientIds.includes(client.id)) {
      setPendingBlockedClient(client);
      return;
    }

    const newEvt: CalendarEvent = {
      id: `cal-${Date.now().toString().slice(-5)}`,
      title: newTitle,
      sellerId: newSellerId,
      clientId: newClientId,
      clientName: client.name || 'Cliente',
      company: client.company || 'Empresa',
      date: newDate,
      time: newTime,
      durationMinutes: Number(newDuration) || 30,
      type: newType,
      locationOrLink: newLocation,
      notes: newNotes,
      status: 'programado',
    };

    const saved = await onAddEvent(newEvt);
    if (saved === false) return;
    setShowAddModal(false);
    setNewTitle('');
    setNewNotes('');
  };

  const handleExportIcs = () => {
    downloadCalendarIcs(filteredEvents, `seguimiento_ventas_${selectedSeller}.ics`);
  };

  return (
    <div className="space-y-6">
      
      {/* Title & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Calendario de Seguimiento Comercial Sincronizado
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Sincronización automática de citas, llamadas de cierre y demos para optimizar el rendimiento.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Download ICS for external sync */}
          <button
            onClick={handleExportIcs}
            className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
            title="Exportar archivo .ICS compatible con Outlook, Apple y Google Calendar"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Sincronizar (.ICS / Outlook / Apple)</span>
          </button>

          <button
            onClick={() => setShowAddModal(true)}
            className="px-3.5 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Agendar Seguimiento</span>
          </button>
        </div>
      </div>

      {/* Filter and Info Banner */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500">Filtrar por Vendedor:</span>
          <select
            value={selectedSeller}
            onChange={(e) => setSelectedSeller(e.target.value as SellerId | 'all')}
            className="text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
          >
            <option value="all">Equipo Completo (3)</option>
            {sellers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="text-xs text-slate-500 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Sincronización activa con Google Calendar & eventos automáticos de ventas</span>
        </div>
      </div>

      {/* Events Agenda List */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-2">
            <CalendarIcon className="w-4 h-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Agenda de Seguimiento ({filteredEvents.length} compromisos)
            </h3>
          </div>
          <span className="text-xs font-mono text-slate-500">
            Próximos días
          </span>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="p-12 text-center">
            <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">Sin seguimientos programados</p>
            <p className="text-xs text-slate-500 mt-1">
              Los seguimientos se crean automáticamente al registrar producción de cliente.
            </p>
            <button
              onClick={() => setShowAddModal(true)}
              className="mt-4 px-3 py-1.5 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              Agendar Primer Seguimiento
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredEvents.map((evt) => {
              const seller = sellers.find((s) => s.id === evt.sellerId);
              const gCalUrl = createGoogleCalendarUrl(evt);
              const isCompleted = evt.status === 'completado';

              return (
                <div
                  key={evt.id}
                  className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    isCompleted ? 'bg-slate-50/60 opacity-75' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    {/* Date Badge */}
                    <div className="shrink-0 w-16 text-center py-2 px-1 bg-slate-100 rounded-lg border border-slate-200">
                      <span className="block text-2xs text-slate-500 font-mono uppercase">
                        {evt.time}
                      </span>
                      <span className="block text-xs font-bold text-slate-900 font-mono mt-0.5">
                        {evt.date.split('-').slice(1).join('/')}
                      </span>
                    </div>

                    {/* Main Event Info */}
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className={`text-sm font-bold ${isCompleted ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                          {evt.title}
                        </h4>
                        <span className="text-2xs font-mono uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold border border-slate-200">
                          {evt.type}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>
                          Compañía: <strong>{evt.company}</strong>
                        </span>
                        <span>·</span>
                        <span className="flex items-center gap-1">
                          <User className="w-3 h-3 text-slate-400" />
                          {seller?.name}
                        </span>
                        <span>·</span>
                        <span className="flex items-center gap-1 font-mono text-slate-500">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {evt.durationMinutes} min
                        </span>
                      </div>

                      {evt.notes && (
                        <p className="text-2xs text-slate-500 mt-1 max-w-xl">
                          {evt.notes}
                        </p>
                      )}

                      <div className="text-2xs text-slate-400 flex items-center gap-1 pt-1">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        <span>{evt.locationOrLink}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions: Sync with Google Cal & Complete */}
                  <div className="flex items-center gap-2 sm:self-center shrink-0">
                    {/* 1-Click Google Calendar Sync */}
                    <a
                      href={gCalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
                      title="Abrir y guardar directamente en Google Calendar"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Google Calendar</span>
                    </a>

                    {/* Toggle status */}
                    <button
                      onClick={() => onToggleEventStatus(evt.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
                        isCompleted
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      <CheckCircle className={`w-3.5 h-3.5 ${isCompleted ? 'text-emerald-600' : 'text-slate-400'}`} />
                      <span>{isCompleted ? 'Completado' : 'Marcar Hecho'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Follow-Up Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 border border-slate-200 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                Agendar Nuevo Seguimiento Comercial
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-semibold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateEvent} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Título del Seguimiento *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Llamada de cierre de contrato con Director"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Vendedor Asignado
                  </label>
                  <select
                    value={newSellerId}
                    onChange={(e) => setNewSellerId(e.target.value as SellerId)}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg font-medium"
                  >
                    {sellers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Cliente / Cuenta
                  </label>
                  <select
                    value={newClientId}
                    onChange={(e) => handleSelectNewClient(e.target.value)}
                    required
                    className={`w-full min-h-[40px] p-2 border rounded-lg font-medium ${
                      clients.find((c) => c.id === newClientId && isClientBlocked(c))
                        ? 'bg-rose-50 border-rose-300 text-rose-900'
                        : 'bg-slate-50 border-slate-300'
                    }`}
                  >
                    {!newClientId && (
                      <option value="">— Seleccionar cliente activo —</option>
                    )}
                    {clients.map((c) => {
                      const blocked = isClientBlocked(c);
                      return (
                        <option key={c.id} value={c.id}>
                          {blocked ? '🔒 [BLOQUEADO] ' : ''}{c.company || c.name}
                        </option>
                      );
                    })}
                  </select>
                  {clients.find((c) => c.id === newClientId && isClientBlocked(c)) && (
                    <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>Cliente bloqueado · Autorizado por Administrador.</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Fecha *
                  </label>
                  <input
                    type="date"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Hora (HH:mm) *
                  </label>
                  <input
                    type="time"
                    required
                    value={newTime}
                    onChange={(e) => setNewTime(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Duración (min)
                  </label>
                  <select
                    value={newDuration}
                    onChange={(e) => setNewDuration(Number(e.target.value))}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value={15}>15 minutos</option>
                    <option value={30}>30 minutos</option>
                    <option value={45}>45 minutos</option>
                    <option value={60}>60 minutos</option>
                    <option value={90}>90 minutos</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tipo de Seguimiento
                  </label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as CalendarEvent['type'])}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg font-medium"
                  >
                    <option value="llamada">Llamada Telefónica</option>
                    <option value="reunion">Reunión Presencial</option>
                    <option value="demo">Demostración Técnica</option>
                    <option value="cierre">Sesión de Cierre</option>
                    <option value="seguimiento">Seguimiento General</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Enlace / Ubicación
                  </label>
                  <input
                    type="text"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    placeholder="Ej. meet.google.com/xyz o Teléfono"
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Notas Preparatorias
                </label>
                <textarea
                  rows={2}
                  placeholder="Objetivo de la sesión, puntos a negociar..."
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs"
                >
                  Guardar y Sincronizar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <BlockedClientAlertModal
        client={pendingBlockedClient}
        operationLabel="programar un seguimiento / evento"
        onCancel={() => setPendingBlockedClient(null)}
        onAuthorizeAdmin={() => {
          if (pendingBlockedClient) {
            setAuthorizedBlockedClientIds((prev) =>
              prev.includes(pendingBlockedClient.id) ? prev : [...prev, pendingBlockedClient.id]
            );
            setNewClientId(pendingBlockedClient.id);
          }
          setPendingBlockedClient(null);
        }}
      />

    </div>
  );
};
