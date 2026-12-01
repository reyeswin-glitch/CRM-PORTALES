import React, { useState, useEffect } from 'react';
import { AlertTriangle, Calendar, DollarSign, KeyRound, Trash2, User, X } from 'lucide-react';
import { DailyProductionLog, Seller } from '../types';

interface DeleteApprovalModalProps {
  log: DailyProductionLog | null;
  seller?: Seller;
  onCancel: () => void;
  onConfirm: (supervisorCode: string) => Promise<void> | void;
}

export const DeleteApprovalModal: React.FC<DeleteApprovalModalProps> = ({
  log,
  seller,
  onCancel,
  onConfirm,
}) => {
  const [supervisorCode, setSupervisorCode] = useState('');
  const [error, setError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (log) {
      setSupervisorCode('');
      setError('');
      setIsDeleting(false);
    }
  }, [log]);

  if (!log) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supervisorCode.trim()) {
      setError('Ingresa la contraseña de supervisor para autorizar la eliminación.');
      return;
    }

    setIsDeleting(true);
    setError('');
    try {
      await onConfirm(supervisorCode);
      setSupervisorCode('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Contraseña de supervisor incorrecta. La aprobación no fue eliminada.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
      onClick={onCancel}
    >
      <div
        className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-rose-200 overflow-hidden my-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-rose-950 via-red-950 to-slate-900 p-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-400/35 flex items-center justify-center text-rose-300 shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-tight text-white">
                Eliminar Aprobación (Solo Supervisor)
              </h3>
              <p className="text-[11px] text-rose-200/85">
                Se requiere contraseña de supervisor para autorizar el borrado
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
            aria-label="Cerrar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-xl space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-rose-950 text-sm truncate">
                {log.clientCompany || log.clientName}
              </span>
              <span className="font-mono font-extrabold text-emerald-700 bg-white border border-emerald-200 px-2 py-0.5 rounded-lg flex items-center gap-1 shrink-0">
                <DollarSign className="w-3 h-3" />
                {log.amount.toLocaleString('es-ES')} USD
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-slate-500" />
                <strong>{seller?.name || log.sellerId}</strong>
              </span>
              <span className="inline-flex items-center gap-1 font-mono">
                <Calendar className="w-3.5 h-3.5 text-slate-500" />
                {log.date} · {log.time}
              </span>
            </div>

            {log.notes && (
              <p className="text-[11px] text-slate-600 italic bg-white/90 px-2.5 py-1.5 rounded-lg border border-rose-100">
                "{log.notes}"
              </p>
            )}
          </div>

          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-[11px] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Esta acción eliminará permanentemente esta aprobación de las métricas, reportes diarios, historial del cliente y de la sincronización en la nube.
            </p>
          </div>

          {error && (
            <div className="p-3 bg-rose-100 border border-rose-300 rounded-xl text-rose-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-rose-600" />
              <span>Contraseña de Supervisor *</span>
            </label>
            <input
              type="password"
              value={supervisorCode}
              onChange={(e) => {
                setSupervisorCode(e.target.value);
                if (error) setError('');
              }}
              placeholder="Ingresa contraseña de supervisor"
              autoComplete="off"
              className="w-full px-3.5 py-2.5 text-xs font-mono font-bold border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 bg-white"
              required
              autoFocus
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              disabled={isDeleting}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isDeleting}
              className="px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-md shadow-rose-600/25 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isDeleting ? 'Eliminando...' : 'Autorizar y Eliminar'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
