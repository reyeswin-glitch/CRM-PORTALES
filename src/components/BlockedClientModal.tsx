import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Clock,
  History,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import { Client } from '../types';
import { resolveClientPhoto } from '../utils/clientLogos';
import { formatBlockedDateEcuador, getClientBlockHistory, getClientBlockInfo } from '../utils/clientBlock';

interface BlockedClientAlertModalProps {
  client: Client | null;
  operationLabel?: string;
  onCancel: () => void;
  onAuthorizeAdmin: () => void;
}

/**
 * Alerta que salta cada vez que un asesor intenta seleccionar o realizar una operación
 * con un cliente bloqueado. Permite cancelar o autorizar la operación puntual con clave de ADMINISTRADOR.
 */
export const BlockedClientAlertModal: React.FC<BlockedClientAlertModalProps> = ({
  client,
  operationLabel = 'esta operación',
  onCancel,
  onAuthorizeAdmin,
}) => {
  const [showAdminInput, setShowAdminInput] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (client) {
      setShowAdminInput(false);
      setAdminPassword('');
      setError('');
    }
  }, [client]);

  if (!client) return null;

  const blockInfo = getClientBlockInfo(client);
  const clientName = client.name || client.company || 'Cliente';
  const photo = client.photo || resolveClientPhoto(client);

  const handleAdminSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminPassword.trim() !== '2222') {
      setError('Contraseña de ADMINISTRADOR incorrecta. La operación permanece bloqueada.');
      return;
    }
    setAdminPassword('');
    setError('');
    onAuthorizeAdmin();
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-xs"
      onClick={onCancel}
    >
      <div
        className="relative w-full sm:max-w-md max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-rose-300 overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 bg-gradient-to-r from-rose-950 via-red-900 to-slate-900 p-4 sm:p-5 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-rose-500/25 border border-rose-400/40 flex items-center justify-center text-rose-200 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold tracking-tight text-white truncate">
                Cliente Bloqueado
              </h3>
              <p className="text-[11px] text-rose-200/95 truncate">
                No se permiten transacciones sin autorización de Administrador
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-rose-100/80 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Cerrar alerta de cliente bloqueado"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Cliente Info Card */}
          <div className="p-3 bg-rose-50/70 border border-rose-200 rounded-xl flex items-center gap-3">
            <div className="w-14 h-11 rounded-lg bg-white border border-rose-200 p-1 flex items-center justify-center shrink-0 relative">
              <img
                src={photo}
                alt={clientName}
                className="max-w-full max-h-full object-contain grayscale opacity-80"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center ring-2 ring-white">
                <Lock className="w-2.5 h-2.5" />
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs sm:text-sm font-extrabold text-slate-900 break-words">
                  {clientName}
                </span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black uppercase tracking-wide shrink-0">
                  <Ban className="w-2.5 h-2.5" />
                  <span>Bloqueado</span>
                </span>
              </div>
              {blockInfo.blockedAt && (
                <p className="text-[11px] text-rose-800/90 mt-0.5 font-medium">
                  Bloqueado el {formatBlockedDateEcuador(blockInfo.blockedAt)}
                  {blockInfo.blockedBy ? ` · ${blockInfo.blockedBy}` : ''}
                </p>
              )}
            </div>
          </div>

          {/* Motivo & Advertencia */}
          <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-950 text-xs space-y-1.5">
            <p className="leading-relaxed">
              Este cliente se encuentra <strong>bloqueado comercialmente</strong> y no está habilitado para{' '}
              <strong>{operationLabel}</strong>.
            </p>
            {blockInfo.blockedReason && (
              <p className="text-[11px] text-amber-900 bg-white/80 border border-amber-200/80 rounded-lg px-2.5 py-1.5 leading-snug break-words">
                <strong>Motivo registrado:</strong> {blockInfo.blockedReason}
              </p>
            )}
            <p className="text-[11px] text-amber-900/90">
              Sus registros históricos siguen intactos y disponibles para consulta. Para continuar con esta operación puntual se requiere la <strong>contraseña de ADMINISTRADOR</strong>.
            </p>
          </div>

          {/* Admin Authorization Form */}
          {showAdminInput ? (
            <form onSubmit={handleAdminSubmit} className="space-y-3 pt-1">
              {error && (
                <div className="p-2.5 bg-rose-100 border border-rose-300 rounded-xl text-rose-800 text-xs flex items-center gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-black uppercase tracking-wide text-slate-800 mb-1.5 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Contraseña de Administrador *</span>
                </label>
                <input
                  type="password"
                  value={adminPassword}
                  onChange={(e) => {
                    setAdminPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Ingresa contraseña de administrador"
                  autoComplete="off"
                  className="w-full min-h-[44px] px-3.5 py-2 text-xs font-mono font-bold border border-amber-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500/25 focus:border-amber-600 bg-white"
                  required
                  autoFocus
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onCancel}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar operación
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-amber-600 to-indigo-600 hover:from-amber-500 hover:to-indigo-500 rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span>Autorizar y Continuar</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAdminInput(true)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span>Autorizar (Admin)</span>
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-sm transition-colors cursor-pointer"
              >
                Entendido
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface ToggleClientBlockModalProps {
  client: Client | null;
  mode: 'block' | 'unblock';
  onCancel: () => void;
  onConfirm: (client: Client, reason: string, adminCode: string) => Promise<boolean | void> | boolean | void;
}

/**
 * Modal protegido por contraseña de ADMINISTRADOR para bloquear o desbloquear un cliente CRM.
 * Nunca elimina ni recalcula registros históricos.
 */
export const ToggleClientBlockModal: React.FC<ToggleClientBlockModalProps> = ({
  client,
  mode,
  onCancel,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (client) {
      setReason('');
      setAdminPassword('');
      setError('');
      setIsSubmitting(false);
    }
  }, [client, mode]);

  if (!client) return null;

  const isBlocking = mode === 'block';
  const blockInfo = getClientBlockInfo(client);
  const clientName = client.name || client.company || 'Cliente';
  const photo = client.photo || resolveClientPhoto(client);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (adminPassword.trim() !== '2222') {
      setError('Contraseña de ADMINISTRADOR incorrecta. No se realizó ningún cambio.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await onConfirm(client, reason.trim(), adminPassword.trim());
      if (result === false) {
        setIsSubmitting(false);
        return;
      }
      onCancel();
    } catch (err: any) {
      setError(err?.message || 'No se pudo actualizar el estado del cliente.');
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[105] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-xs"
      onClick={onCancel}
    >
      <div
        className={`relative w-full sm:max-w-md max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border overflow-hidden flex flex-col ${
          isBlocking ? 'border-rose-200' : 'border-emerald-200'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`shrink-0 p-4 sm:p-5 text-white flex items-center justify-between gap-2 ${
            isBlocking
              ? 'bg-gradient-to-r from-rose-950 via-slate-900 to-indigo-950'
              : 'bg-gradient-to-r from-emerald-950 via-slate-900 to-indigo-950'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                isBlocking
                  ? 'bg-rose-500/25 border-rose-400/40 text-rose-200'
                  : 'bg-emerald-500/25 border-emerald-400/40 text-emerald-200'
              }`}
            >
              {isBlocking ? <Ban className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold tracking-tight text-white truncate">
                {isBlocking ? 'Bloquear Cliente (Admin)' : 'Desbloquear Cliente (Admin)'}
              </h3>
              <p
                className={`text-[11px] truncate ${
                  isBlocking ? 'text-rose-200/90' : 'text-emerald-200/90'
                }`}
              >
                {isBlocking
                  ? 'Restringe nuevas transacciones sin borrar el historial'
                  : 'Reactiva al cliente para futuras operaciones comerciales'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Cliente Preview */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-3">
            <div className="w-14 h-11 rounded-lg bg-white border border-slate-200 p-1 flex items-center justify-center shrink-0">
              <img
                src={photo}
                alt={clientName}
                className={`max-w-full max-h-full object-contain ${isBlocking ? '' : 'grayscale opacity-75'}`}
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                Cliente CRM
              </span>
              <span className="text-xs sm:text-sm font-bold text-slate-900 break-words">
                {clientName}
              </span>
            </div>
          </div>

          {/* Info notice */}
          <div
            className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
              isBlocking
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-emerald-50 border-emerald-200 text-emerald-950'
            }`}
          >
            <Lock
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                isBlocking ? 'text-amber-600' : 'text-emerald-600'
              }`}
            />
            <div className="text-[11px] leading-relaxed space-y-1">
              {isBlocking ? (
                <p>
                  <strong>Ningún registro será borrado ni recalculado.</strong> Al bloquear este cliente, saltará una alerta cada vez que un asesor intente seleccionarlo y cualquier nueva operación o desbloqueo requerirá <strong>contraseña de ADMINISTRADOR</strong>.
                </p>
              ) : (
                <>
                  <p>
                    Al desbloquear este cliente con clave de <strong>ADMINISTRADOR</strong>, volverá a estar habilitado normalmente para ventas, importaciones y seguimientos.
                  </p>
                  {blockInfo.blockedAt && (
                    <p className="text-[11px] font-mono font-semibold text-emerald-900">
                      Bloqueado el: {formatBlockedDateEcuador(blockInfo.blockedAt)}
                      {blockInfo.blockedBy ? ` · por ${blockInfo.blockedBy}` : ''}
                    </p>
                  )}
                  {blockInfo.blockedReason && (
                    <p className="bg-white/80 border border-emerald-200 rounded-lg px-2 py-1 text-slate-700">
                      <strong>Motivo del bloqueo:</strong> {blockInfo.blockedReason}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Optional Block / Unblock Reason */}
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              {isBlocking ? 'Motivo del bloqueo' : 'Motivo / nota del desbloqueo'}{' '}
              <span className="text-slate-400 font-normal">(opcional)</span>
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                isBlocking
                  ? 'Ej. Cartera vencida, crédito suspendido, instrucción de gerencia...'
                  : 'Ej. Pago recibido, cartera regularizada, autorización de gerencia...'
              }
              maxLength={300}
              className={`w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 bg-white leading-relaxed ${
                isBlocking
                  ? 'focus:ring-rose-500/20 focus:border-rose-500'
                  : 'focus:ring-emerald-500/20 focus:border-emerald-500'
              }`}
            />
          </div>

          {/* Admin Password */}
          <div>
            <label className="block text-xs font-black uppercase tracking-wide text-slate-800 mb-1.5 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>Contraseña de Administrador *</span>
            </label>
            <input
              type="password"
              value={adminPassword}
              onChange={(e) => {
                setAdminPassword(e.target.value);
                if (error) setError('');
              }}
              placeholder="Ingresa contraseña de administrador"
              autoComplete="off"
              className="w-full min-h-[44px] px-3.5 py-2 text-xs font-mono font-bold border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500/25 focus:border-amber-600 bg-white"
              required
              autoFocus
            />
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row items-center justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={isSubmitting}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className={`w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-5 py-2 text-xs font-bold text-white rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                isBlocking
                  ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/25'
                  : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25'
              }`}
            >
              {isBlocking ? <Ban className="w-3.5 h-3.5 shrink-0" /> : <Unlock className="w-3.5 h-3.5 shrink-0" />}
              <span>
                {isSubmitting
                  ? 'Guardando...'
                  : isBlocking
                    ? 'Bloquear Cliente'
                    : 'Desbloquear Cliente'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ClientBlockHistoryModalProps {
  client: Client | null;
  onClose: () => void;
}

/**
 * Modal con la línea de tiempo histórica de todos los bloqueos y desbloqueos de un cliente CRM.
 */
export const ClientBlockHistoryModal: React.FC<ClientBlockHistoryModalProps> = ({
  client,
  onClose,
}) => {
  if (!client) return null;

  const history = getClientBlockHistory(client);
  const blockInfo = getClientBlockInfo(client);
  const clientName = client.name || client.company || 'Cliente';
  const photo = client.photo || resolveClientPhoto(client);
  const totalBlocks = history.filter((e) => e.action === 'blocked').length;
  const totalUnblocks = history.filter((e) => e.action === 'unblocked').length;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative w-full sm:max-w-lg max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-4 sm:p-5 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/25 border border-indigo-400/40 flex items-center justify-center text-indigo-200 shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold tracking-tight text-white truncate">
                Historial de Bloqueos y Desbloqueos
              </h3>
              <p className="text-[11px] text-indigo-200/95 truncate">
                Auditoría cronológica completa del cliente
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-indigo-100/80 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Cerrar historial de bloqueos"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Cliente Summary */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-12 h-10 rounded-lg bg-white border p-1 flex items-center justify-center shrink-0 ${
                blockInfo.isBlocked ? 'border-rose-300' : 'border-slate-200'
              }`}>
                <img
                  src={photo}
                  alt={clientName}
                  className={`max-w-full max-h-full object-contain ${blockInfo.isBlocked ? 'grayscale opacity-75' : ''}`}
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              </div>
              <div className="min-w-0">
                <span className="text-xs sm:text-sm font-bold text-slate-900 break-words block">
                  {clientName}
                </span>
                <span className="text-[10px] font-mono text-slate-500 block">
                  {totalBlocks} {totalBlocks === 1 ? 'bloqueo' : 'bloqueos'} · {totalUnblocks} {totalUnblocks === 1 ? 'desbloqueo' : 'desbloqueos'}
                </span>
              </div>
            </div>
            {blockInfo.isBlocked ? (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-black uppercase shrink-0">
                <Ban className="w-3 h-3" />
                <span>Bloqueado</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold uppercase shrink-0">
                <ShieldCheck className="w-3 h-3" />
                <span>Activo</span>
              </span>
            )}
          </div>

          {/* Timeline */}
          {history.length === 0 ? (
            <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-500 text-xs">
              <History className="w-7 h-7 mx-auto mb-2 text-slate-400" />
              <p className="font-semibold text-slate-700">Sin movimientos de bloqueo</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Este cliente nunca ha sido bloqueado ni desbloqueado.
              </p>
            </div>
          ) : (
            <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
              {history.map((entry, idx) => {
                const isBlock = entry.action === 'blocked';
                return (
                  <div key={entry.id} className="relative">
                    <span
                      className={`absolute -left-5 top-3 w-4 h-4 rounded-full border-2 border-white shadow-xs flex items-center justify-center ${
                        isBlock ? 'bg-rose-600' : 'bg-emerald-600'
                      }`}
                    >
                      {isBlock ? (
                        <Ban className="w-2.5 h-2.5 text-white" />
                      ) : (
                        <Unlock className="w-2.5 h-2.5 text-white" />
                      )}
                    </span>
                    <div
                      className={`rounded-xl border p-3 space-y-1.5 ${
                        isBlock
                          ? 'bg-rose-50/70 border-rose-200'
                          : 'bg-emerald-50/70 border-emerald-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${
                              isBlock
                                ? 'bg-rose-600 text-white'
                                : 'bg-emerald-600 text-white'
                            }`}
                          >
                            {isBlock ? 'Bloqueado' : 'Desbloqueado'}
                          </span>
                          {idx === 0 && (
                            <span className="text-[10px] font-bold text-slate-600 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                              Estado actual
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-mono font-bold text-slate-800 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-500 shrink-0" />
                          <span>{formatBlockedDateEcuador(entry.at)}</span>
                        </span>
                      </div>

                      {entry.by && (
                        <p className="text-[11px] text-slate-600">
                          Registrado por: <strong className="text-slate-800">{entry.by}</strong>
                        </p>
                      )}
                      {entry.reason ? (
                        <p className="text-[11px] text-slate-800 bg-white/85 border border-slate-200/80 rounded-lg px-2.5 py-1.5 leading-snug break-words">
                          <strong>Motivo:</strong> {entry.reason}
                        </p>
                      ) : (
                        <p className="text-[10px] text-slate-400 italic">
                          Sin motivo registrado
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
          <span className="text-[10px] text-slate-500 leading-tight">
            Los registros comerciales históricos se conservan intactos.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
