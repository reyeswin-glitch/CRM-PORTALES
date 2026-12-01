import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Camera, Upload, Link, Check, RefreshCw, X, User } from 'lucide-react';
import { Seller, SellerId } from '../types';

interface ChangeAvatarModalProps {
  isOpen: boolean;
  onClose: () => void;
  sellers: Seller[];
  initialSellerId?: SellerId;
  onUpdateAvatar: (sellerId: SellerId, newAvatarUrl: string) => Promise<boolean | void> | boolean | void;
}

export const ChangeAvatarModal: React.FC<ChangeAvatarModalProps> = ({
  isOpen,
  onClose,
  sellers,
  initialSellerId,
  onUpdateAvatar,
}) => {
  const [selectedSellerId, setSelectedSellerId] = useState<SellerId>(
    initialSellerId || (sellers[0]?.id as SellerId) || 'jorge'
  );
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialSellerId) {
      setSelectedSellerId(initialSellerId);
    }
    setPreviewUrl(null);
    setUrlInput('');
    setSuccessMessage(null);
    setErrorMessage(null);
  }, [initialSellerId, isOpen]);

  const currentSeller = sellers.find((s) => s.id === selectedSellerId) || sellers[0];

  const handleSelectSeller = (id: SellerId) => {
    setSelectedSellerId(id);
    setPreviewUrl(null);
    setUrlInput('');
    setSuccessMessage(null);
    setErrorMessage(null);
  };

  // Convert uploaded image file into optimized base64 square image
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setSuccessMessage(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        // Create canvas to crop & resize to standard 320x320 square
        const canvas = document.createElement('canvas');
        const size = 320;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');

        if (ctx) {
          // Center crop
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);

          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.88);
          setPreviewUrl(compressedDataUrl);
        } else {
          setPreviewUrl(event.target?.result as string);
        }
        setIsProcessing(false);
      };
      img.onerror = () => {
        setIsProcessing(false);
        setErrorMessage('No se pudo procesar la imagen seleccionada. Por favor prueba con otro archivo JPG o PNG.');
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleApplyUrl = () => {
    if (!urlInput.trim()) return;
    setErrorMessage(null);
    setPreviewUrl(urlInput.trim());
    setSuccessMessage(null);
  };

  const handleSave = async () => {
    const finalAvatar = previewUrl || urlInput.trim();
    if (!finalAvatar) return;

    setErrorMessage(null);
    const saved = await onUpdateAvatar(selectedSellerId, finalAvatar);
    if (saved === false) return;

    setSuccessMessage(`¡Foto de ${currentSeller.name} guardada y sincronizada en la nube para todos tus dispositivos!`);
    setTimeout(() => {
      setSuccessMessage(null);
      setPreviewUrl(null);
      setUrlInput('');
    }, 2500);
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
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', damping: 26, stiffness: 360, duration: 0.25 }}
            className="relative bg-white rounded-2xl max-w-lg w-full p-6 border border-slate-200 shadow-2xl my-6 z-10"
            onClick={(e) => e.stopPropagation()}
          >
        
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-500 to-cyan-500 text-white flex items-center justify-center shadow-md">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Cambiar Foto de Asesor
              </h3>
              <p className="text-xs text-slate-500">
                Sube la foto desde tu computadora o celular. Se sincroniza automáticamente en todos tus dispositivos.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
            <X className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Success Alert */}
        {successMessage && (
          <div className="mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Advisor Selector Tabs */}
        <div className="mt-4">
          <label className="block text-xs font-bold text-slate-700 mb-2">
            Selecciona el Asesor a modificar:
          </label>
          <div className="grid grid-cols-3 gap-2">
            {sellers.map((s) => {
              const isSelected = s.id === selectedSellerId;
              return (
                <button
                  key={s.id}
                  onClick={() => handleSelectSeller(s.id as SellerId)}
                  className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 transition-all cursor-pointer text-center ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-500/20 shadow-xs'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <img
                    src={s.id === selectedSellerId && previewUrl ? previewUrl : s.avatar}
                    alt={s.name}
                    className="w-12 h-12 rounded-full object-cover border border-slate-200 shadow-xs"
                    onLoad={(e) => {
                      (e.target as HTMLElement).style.display = '';
                    }}
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-900 leading-tight">
                      {s.name}
                    </p>
                    <span className={`text-3xs font-extrabold px-1.5 py-0.2 rounded-full inline-block mt-0.5 ${
                      s.dealerCompany === 'Surmotor'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}>
                      {s.dealerCompany}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Current & Preview Box */}
        <div className="mt-5 p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-4">
          <div className="relative">
            <img
              src={previewUrl || currentSeller.avatar}
              alt={currentSeller.name}
              className="w-20 h-20 rounded-xl object-cover border-2 border-indigo-400 shadow-sm"
              onLoad={(e) => {
                (e.target as HTMLElement).style.display = '';
              }}
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
            {previewUrl && (
              <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.5 rounded-full bg-cyan-600 text-white text-3xs font-bold shadow-xs">
                Nueva
              </span>
            )}
          </div>
          <div className="flex-1 text-xs">
            <h4 className="font-bold text-slate-900 text-sm">{currentSeller.name}</h4>
            <p className="text-slate-500">
              Empresa: <strong className="text-slate-700">{currentSeller.dealerCompany}</strong>
            </p>
            <p className="text-slate-500 text-2xs mt-1">
              {previewUrl 
                ? 'Vista previa lista para guardar.' 
                : 'Foto actual registrada en el sistema.'}
            </p>
          </div>
        </div>

        {/* Upload Options */}
        <div className="mt-4 space-y-3">
          {/* Method 1: File Upload */}
          <div>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/png, image/jpeg, image/jpg, image/webp"
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessing}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm shadow-indigo-600/30 transition-all cursor-pointer active:scale-98"
            >
              <Upload className="w-4 h-4" />
              <span>
                {isProcessing ? 'Procesando imagen...' : `Elegir foto de ${currentSeller.name} desde tu equipo`}
              </span>
            </button>
            <p className="text-3xs text-slate-400 text-center mt-1">
              Formatos soportados: JPG, PNG o WebP (se ajusta automáticamente)
            </p>
          </div>

          {/* Divider */}
          <div className="flex items-center gap-2 my-2 text-slate-400 text-2xs">
            <div className="flex-1 border-t border-slate-200" />
            <span>o ingresar enlace web</span>
            <div className="flex-1 border-t border-slate-200" />
          </div>

          {/* Method 2: Image URL */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Link className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="url"
                placeholder="https://ejemplo.com/foto.jpg"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-indigo-400 focus:outline-hidden"
              />
            </div>
            <button
              onClick={handleApplyUrl}
              className="px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer"
            >
              Vista Previa
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
          <button
            onClick={() => {
              setPreviewUrl(null);
              setUrlInput('');
            }}
            className="text-xs text-slate-500 hover:text-slate-700 font-semibold cursor-pointer"
          >
            Descartar cambios
          </button>
          
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Cerrar
            </button>
            <button
              onClick={handleSave}
              disabled={!previewUrl && !urlInput.trim()}
              className={`px-5 py-2 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-all shadow-sm ${
                previewUrl || urlInput.trim()
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/30 cursor-pointer'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              <span>Guardar Nueva Foto</span>
            </button>
          </div>
        </div>

        </motion.div>
      </div>
    )}
  </AnimatePresence>
);
};
