import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertCircle, BellRing, Check, Send, X } from 'lucide-react';
import { Seller, DailyProductionLog, WhatsAppAlertConfig } from '../types';
import { 
  getRepStatusToday, 
  generateWhatsAppReminderMessage, 
  getWhatsAppDirectUrl,
  getEcuadorDateTime 
} from '../utils/whatsapp';

interface SimulationAlertNotificationProps {
  isOpen: boolean;
  onClose: () => void;
  sellers: Seller[];
  logs: DailyProductionLog[];
  config: WhatsAppAlertConfig;
  onOpenLogModal: (sellerId?: string) => void;
}

export const SimulationAlertNotification: React.FC<SimulationAlertNotificationProps> = ({
  isOpen,
  onClose,
  sellers,
  logs,
  config,
  onOpenLogModal,
}) => {
  const ecNow = getEcuadorDateTime();
  const today = ecNow.dateStr;
  const statuses = sellers.map((s) => getRepStatusToday(s, logs, today, ecNow));
  const pending = statuses.filter((s) => !s.hasReportedToday);

  const handleNotifyPending = (repStatus: typeof statuses[0]) => {
    const msg = generateWhatsAppReminderMessage(
      repStatus.seller,
      config,
      repStatus.totalSalesToday,
      repStatus.hasReportedToday
    );
    const url = getWhatsAppDirectUrl(repStatus.seller.whatsappNumber, msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 25, scale: 0.95 }}
          transition={{ type: 'spring', damping: 25, stiffness: 350 }}
          className="fixed bottom-5 right-5 z-50 max-w-md w-full bg-slate-900 text-white rounded-xl p-5 shadow-2xl border-2 border-amber-500"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center animate-bounce">
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white">
                  ⏰ ¡17:00 HRS! CIERRE OBLIGATORIO DE VENTAS
                </h4>
                <p className="text-xs text-amber-300">
                  Control de jornada: Todo el equipo debe reportar su producción.
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1 rounded-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3.5 pt-3 border-t border-slate-800 space-y-2 text-xs">
            {pending.length === 0 ? (
              <div className="flex items-center gap-2 text-emerald-400 py-1">
                <Check className="w-4 h-4" />
                <span>¡Excelente! Los 3 vendedores ya registraron sus ventas de hoy.</span>
              </div>
            ) : (
              <div>
                <span className="text-slate-400 block mb-2 font-medium">
                  Vendedores con registro pendiente ({pending.length}):
                </span>
                <div className="space-y-1.5">
                  {pending.map((p) => (
                    <div
                      key={p.seller.id}
                      className="flex items-center justify-between bg-slate-800/80 p-2 rounded-lg border border-slate-700"
                    >
                      <div className="flex items-center gap-2">
                        <img
                          src={p.seller.avatar}
                          alt={p.seller.name}
                          referrerPolicy="no-referrer"
                          className="w-6 h-6 rounded-full object-cover"
                        />
                        <span className="font-semibold text-slate-200">{p.seller.name}</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleNotifyPending(p)}
                          className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-medium text-2xs flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-2.5 h-2.5" />
                          <span>Alerta WA</span>
                        </button>
                        <button
                          onClick={() => {
                            onClose();
                            onOpenLogModal(p.seller.id);
                          }}
                          className="px-2 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded text-2xs cursor-pointer"
                        >
                          Registrar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-2xs text-slate-400">
            <span>Alarma automática activa</span>
            <button
              onClick={onClose}
              className="text-slate-300 hover:text-white underline cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
