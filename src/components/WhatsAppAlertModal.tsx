import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Bell, 
  Check, 
  ExternalLink, 
  MessageSquare, 
  Phone, 
  Play, 
  Save, 
  Send, 
  Settings2, 
  Smartphone, 
  Volume2 
} from 'lucide-react';
import { Seller, WhatsAppAlertConfig, DailyProductionLog } from '../types';
import { 
  getRepStatusToday, 
  generateWhatsAppReminderMessage, 
  getWhatsAppDirectUrl, 
  playAlertSound,
  getEcuadorDateTime,
  getEcuadorDateString 
} from '../utils/whatsapp';

interface WhatsAppAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  sellers: Seller[];
  logs: DailyProductionLog[];
  config: WhatsAppAlertConfig;
  onUpdateConfig: (newConfig: WhatsAppAlertConfig) => Promise<boolean | void> | boolean | void;
  onUpdateSellerPhone: (sellerId: string, newPhone: string) => Promise<boolean | void> | boolean | void;
  onSaveSettings?: (newConfig: WhatsAppAlertConfig, updatedPhones: Record<string, string>) => Promise<boolean | void> | boolean | void;
  onTriggerSimulation: () => void;
}

export const WhatsAppAlertModal: React.FC<WhatsAppAlertModalProps> = ({
  isOpen,
  onClose,
  sellers,
  logs,
  config,
  onUpdateConfig,
  onUpdateSellerPhone,
  onSaveSettings,
  onTriggerSimulation,
}) => {
  const defaultTemplate = 'Sus Ventas actuales son "0" (CERO USD) favor confirmar';
  const [template, setTemplate] = useState(() => {
    if (!config.messageTemplate || config.messageTemplate.includes('ALERTA 17:00')) {
      return defaultTemplate;
    }
    return config.messageTemplate;
  });
  const [targetHour, setTargetHour] = useState(config.targetHour);
  const [businessDaysOnly, setBusinessDaysOnly] = useState(config.businessDaysOnly ?? true);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [editingPhones, setEditingPhones] = useState<{ [key: string]: string }>(() => {
    const phones: { [key: string]: string } = {};
    sellers.forEach((s) => {
      phones[s.id] = s.phone;
    });
    return phones;
  });

  const ecNow = getEcuadorDateTime();
  const today = ecNow.dateStr;
  const statuses = sellers.map((s) => getRepStatusToday(s, logs, today, ecNow));

  const handleSaveConfig = async () => {
    const nextConfig: WhatsAppAlertConfig = {
      ...config,
      messageTemplate: template,
      targetHour: Number(targetHour),
      businessDaysOnly,
    };

    if (onSaveSettings) {
      const saved = await onSaveSettings(nextConfig, editingPhones);
      if (saved === false) return;
    } else {
      const savedConfig = await onUpdateConfig(nextConfig);
      if (savedConfig === false) return;

      for (const [id, phone] of Object.entries(editingPhones)) {
        const savedPhone = await onUpdateSellerPhone(id, phone);
        if (savedPhone === false) return;
      }
    }

    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const handleSendToRep = (seller: Seller) => {
    const status = statuses.find((st) => st.seller.id === seller.id);
    const msg = generateWhatsAppReminderMessage(
      seller,
      { ...config, messageTemplate: template },
      status?.totalSalesToday || 0,
      status?.hasReportedToday || false
    );
    const url = getWhatsAppDirectUrl(editingPhones[seller.id] || seller.whatsappNumber, msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSendAllPending = () => {
    const pendings = statuses.filter((st) => !st.hasReportedToday);
    pendings.forEach((p) => {
      handleSendToRep(p.seller);
    });
  };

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
            className="relative bg-white rounded-xl max-w-2xl w-full p-6 border border-slate-200 shadow-2xl my-8 space-y-5 z-10"
            onClick={(e) => e.stopPropagation()}
          >
        
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
              <Send className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Automatización de Alertas WhatsApp (Cierre 17:00)
              </h3>
              <p className="text-xs text-slate-500">
                Disparador obligatorio para el registro diario de ventas y producción.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 text-sm font-semibold p-1"
          >
            ✕
          </button>
        </div>

        {/* Live Test & Trigger Actions */}
        <div className="bg-slate-900 text-white rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs text-amber-400 font-bold uppercase tracking-wider block">
              Simulador de Cierre 17:00
            </span>
            <p className="text-xs text-slate-300">
              Prueba el timbre sonoro y la notificación visual de cierre en vivo.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => playAlertSound()}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg flex items-center gap-1.5 transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5 text-amber-400" />
              <span>Probar Sonido</span>
            </button>
            <button
              onClick={() => {
                playAlertSound();
                onTriggerSimulation();
              }}
              className="px-3 py-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Simular Alerta 17:00</span>
            </button>
          </div>
        </div>

        {/* Reps Dispatch Table */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Equipo de 3 Vendedores & Números de WhatsApp
            </h4>
            <button
              onClick={handleSendAllPending}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 flex items-center gap-1"
            >
              <Send className="w-3 h-3" />
              <span>Enviar a todos los pendientes</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-slate-50/50">
            {sellers.map((seller) => {
              const status = statuses.find((st) => st.seller.id === seller.id);
              const isZeroSales = status?.statusKey === 'cero_ventas';
              const isPending = status?.statusKey === 'pendiente';
              const isUpToDate = status?.statusKey === 'al_dia';

              let badgeColor = 'bg-slate-100 text-slate-800 border-slate-200';
              if (isZeroSales) badgeColor = 'bg-rose-100 text-rose-800 border-rose-200';
              else if (isPending) badgeColor = 'bg-amber-100 text-amber-800 border-amber-200';
              else if (isUpToDate) badgeColor = 'bg-emerald-100 text-emerald-800 border-emerald-200';

              return (
                <div key={seller.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
                  <div className="flex items-center gap-3">
                    <img
                      src={seller.avatar}
                      alt={seller.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-lg object-cover border border-slate-200"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">{seller.name}</span>
                        <span
                          className={`text-2xs font-bold px-1.5 py-0.2 rounded border ${badgeColor}`}
                        >
                          {status?.statusLabel || 'Pendiente'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 mt-1">
                        <Phone className="w-3 h-3 text-slate-400" />
                        <input
                          type="text"
                          value={editingPhones[seller.id] || ''}
                          onChange={(e) =>
                            setEditingPhones({ ...editingPhones, [seller.id]: e.target.value })
                          }
                          placeholder="+34 600..."
                          className="text-2xs font-mono bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5 w-32 focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Actions for this rep */}
                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <button
                      onClick={() => handleSendToRep(seller)}
                      className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Enviar Alerta WA</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Template Configuration */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Plantilla del Mensaje de WhatsApp
            </h4>
            <span className="text-2xs text-slate-400">
              Variables: {'{NOMBRE}'}, {'{ESTADO}'}, {'{VENTAS_HOY}'}, {'{APP_URL}'}
            </span>
          </div>

          <textarea
            rows={4}
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            className="w-full text-xs font-mono p-3 bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-600 font-medium">Hora de Cierre Programada:</span>
              <input
                type="number"
                min="1"
                max="24"
                value={targetHour}
                onChange={(e) => setTargetHour(Number(e.target.value))}
                className="w-16 p-1 text-xs font-mono font-bold bg-slate-100 border border-slate-300 rounded text-center"
              />
              <span className="text-xs text-slate-500">:00 hrs</span>
            </div>

            {/* Días Hábiles Lunes a Viernes */}
            <label className="flex items-center gap-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg cursor-pointer select-none">
              <input
                type="checkbox"
                checked={businessDaysOnly}
                onChange={(e) => setBusinessDaysOnly(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4"
              />
              <div className="flex flex-col">
                <span className="font-semibold text-slate-800">Días Hábiles: Lunes a Viernes</span>
                <span className="text-2xs text-slate-400">Excluye fines de semana en cortes y alertas</span>
              </div>
            </label>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
          <span className="text-xs text-emerald-700 font-medium">
            {savedSuccess ? '✓ Cambios guardados correctamente' : ''}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={handleSaveConfig}
              className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-xs flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Guardar Configuración</span>
            </button>
          </div>
        </div>

        </motion.div>
      </div>
    )}
  </AnimatePresence>
);
};
