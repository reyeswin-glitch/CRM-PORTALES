export type SellerId = 'jorge' | 'juan' | 'rodolfo';
export type DealerCompany = 'Surmotor' | 'Lanzoty';
export type CompanyFilter = 'all' | 'Surmotor' | 'Lanzoty';

export interface Seller {
  id: SellerId;
  name: string;
  role: string;
  dealerCompany: DealerCompany;
  avatar: string;
  phone: string;
  whatsappNumber: string;
  email: string;
  monthlyTarget: number;
  commissionRate: number; // e.g. 0.05 = 5%
  status: 'active' | 'in_meeting' | 'offline';
}

export type ClientStage = 
  | 'lead' 
  | 'contactado' 
  | 'propuesta' 
  | 'negociacion' 
  | 'cerrado_ganado' 
  | 'cerrado_perdido';
export type ClientCategory = 'Enterprise' | 'PYME' | 'Corporativo' | 'Retail';

export type NoteCategory = 'llamada' | 'reunion' | 'acuerdo' | 'urgente' | 'observacion';

export interface ClientPurchase {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  productService: string;
  sellerId: SellerId;
  sellerName?: string;
  status: 'completado' | 'facturado' | 'cotizado_aprobado' | 'en_tramite';
  invoiceOrRefNumber?: string;
  notes?: string;
}

export interface ClientNote {
  id: string;
  authorSellerId: SellerId;
  authorSellerName: string;
  category: NoteCategory;
  text: string;
  createdAt: string;
  isPinned?: boolean;
}

export interface ClientBlockHistoryEntry {
  id: string;
  action: 'blocked' | 'unblocked';
  at: string; // ISO timestamp
  by?: string;
  reason?: string;
}

export interface ClientPreferences {
  preferredChannel: 'whatsapp' | 'phone' | 'email' | 'in_person';
  preferredSchedule: string;
  productInterests: string[];
  commercialConditions: string;
  decisionProfile: 'orientado_calidad' | 'sensible_precio' | 'decisor_rapido' | 'requiere_comite';
  customRequirements?: string;
  // Estado e historial de bloqueos/desbloqueos comerciales (almacenado dentro de preferences para no alterar reglas/esquema de Firestore)
  isBlocked?: boolean;
  blockedAt?: string;
  blockedBy?: string;
  blockedReason?: string;
  blockHistory?: ClientBlockHistoryEntry[];
}

export interface Client {
  id: string;
  name: string; // Nombre y/o Razón Social (obligatorio)
  photo: string; // Fotografía del cliente (obligatorio)
  company: string; // Razón Social / Empresa
  contactPerson?: string;
  position?: string;
  email?: string;
  secondaryEmail?: string;
  phone?: string;
  secondaryPhone?: string;
  city?: string;
  address?: string;
  assignedSellerId?: SellerId;
  stage?: ClientStage;
  estimatedValue?: number;
  probability?: number;
  lastInteractionDate?: string;
  nextFollowUpDate?: string;
  notes?: string;
  category?: ClientCategory;
  createdAt?: string;
  updatedAt?: string;
  lastUpdatedBySellerId?: SellerId;
  lastUpdatedByName?: string;
  preferences?: ClientPreferences;
  purchaseHistory?: ClientPurchase[];
  importantNotes?: ClientNote[];
}

export type ActivityType = 
  | 'cotizacion_aprobada'
  | 'venta_cerrada' 
  | 'reunion_presentacion' 
  | 'llamada_seguimiento' 
  | 'envio_propuesta' 
  | 'demostracion' 
  | 'negociacion_precio';

export interface DailyProductionLog {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  sellerId: SellerId;
  clientId: string;
  clientName: string;
  clientCompany: string;
  activityType: ActivityType;
  amount: number; // 0 if non-financial
  productService: string;
  outcome: 'exitoso' | 'en_progreso' | 'reprogramado' | 'no_interesado';
  notes: string;
  nextFollowUpDate?: string;
  nextFollowUpTime?: string;
  nextFollowUpAction?: string;
  syncedToCalendar: boolean;
  registeredAt: string; // ISO
}

export interface CalendarEvent {
  id: string;
  title: string;
  sellerId: SellerId;
  clientId: string;
  clientName: string;
  company: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  durationMinutes: number;
  type: 'llamada' | 'reunion' | 'cierre' | 'seguimiento' | 'demo';
  locationOrLink: string;
  notes: string;
  status: 'programado' | 'completado' | 'cancelado';
}

export interface WhatsAppAlertConfig {
  targetHour: number; // 17 (5:00 PM)
  targetMinute: number; // 0
  active: boolean;
  businessDaysOnly: boolean; // Días hábiles de lunes a viernes
  messageTemplate: string;
  autoCheckEnabled: boolean;
  lastTriggeredDate: string | null;
}

export type NavigationTab = 'metrics' | 'goals' | 'weekly' | 'reports' | 'pipeline' | 'importaciones' | 'calendar';

export type ImportacionStatus = 'pendiente' | 'entregado' | 'cancelado';

export type SemaforoNivel = 'verde' | 'amarillo' | 'rojo_hoy' | 'rojo_vencido' | 'reagendado' | 'entregado' | 'cancelado';

export interface ImportacionRepuestoItem {
  id: string;
  codigo: string;
  descripcion: string;
  fechaOfrecida: string; // YYYY-MM-DD (fecha ofrecida inicial)
  nuevaFechaEntrega?: string; // YYYY-MM-DD (fecha reagendada activa actual; solo editable por admin)
  primeraFechaReagendada?: string; // YYYY-MM-DD (registro histórico de la 1ra fecha reagendada)
  primeraAccionEjecutada?: string; // Acción registrada en el 1er reagendamiento
  primeraAccionEjecutadaAt?: string; // Fecha/hora ISO del 1er reagendamiento
  primeraAccionEjecutadaPor?: string; // Asesor del 1er reagendamiento
  primeraAccionFotoCorreo?: string; // Fotografía del correo del 1er reagendamiento
  primeraAccionFotoCorreoNombre?: string; // Nombre del archivo de la foto del 1er reagendamiento
  segundaFechaReagendada?: string; // YYYY-MM-DD (registro de la 2da fecha reagendada)
  segundaAccionEjecutada?: string; // Acción registrada en el 2do reagendamiento
  segundaAccionEjecutadaAt?: string; // Fecha/hora ISO del 2do reagendamiento
  segundaAccionEjecutadaPor?: string; // Asesor del 2do reagendamiento
  segundaAccionFotoCorreo?: string; // Fotografía del correo del 2do reagendamiento
  segundaAccionFotoCorreoNombre?: string; // Nombre del archivo de la foto del 2do reagendamiento
  reagendamientoCount?: number; // Cantidad de reagendamientos (1 = 1ra vez, 2+ = 2da vez o más)
  fechaEntrega?: string; // YYYY-MM-DD (no inferior a fecha en curso)
  diasDiferencia?: number; // días transcurridos entre fecha base (nuevaFechaEntrega || fechaOfrecida) y fechaEntrega
  status: ImportacionStatus;
  notasEntrega?: string;
  fechaCancelacion?: string; // YYYY-MM-DD (fecha automática en que el supervisor canceló el ítem)
  canceladoAt?: string; // Fecha/hora ISO de cancelación del ítem
  motivoCancelacion?: string; // Motivo registrado por supervisor al cancelar el ítem
  accionEjecutada?: string; // Actividad obligatoria registrada cuando el ítem tiene semáforo rojo encendido
  accionEjecutadaAt?: string; // Fecha/hora ISO de registro de la acción ejecutada
  accionEjecutadaPor?: string; // Nombre del asesor que registró la acción ejecutada
  accionFotoCorreo?: string; // Fotografía/captura del correo enviado al seguro (Data URL comprimida, obligatoria)
  accionFotoCorreoNombre?: string; // Nombre original del archivo de fotografía del correo
  createdAt?: string; // Fecha/hora ISO inmutable en que el asesor subió el registro
}

export interface ImportacionItem {
  id: string;
  // 1.- Asesor
  sellerId: SellerId;
  sellerName: string;
  dealerCompany: DealerCompany;
  // 2.- Aseguradora / Cliente tomado de la base de clientes CRM
  clientId?: string;
  aseguradora: string;
  clientPhoto?: string;
  // 3.- PLACA (Exactamente 7 caracteres alfanuméricos)
  placa: string;
  // Fila(s) desplegables de ítems por placa
  items: ImportacionRepuestoItem[];

  // Campos de compatibilidad
  codigo?: string;
  item?: string;
  descripcion?: string;
  siniestroPoliza?: string;
  fechaEntregaOfrecida?: string;
  fechaEntregaReal?: string;
  entregadoPorSellerId?: SellerId;
  entregadoPorNombre?: string;
  notasEntrega?: string;

  status: ImportacionStatus; // 'pendiente' si alguno está pendiente, 'entregado' si todos fueron entregados
  createdAt: string; // ISO
  deliveredAt?: string; // ISO
}


