export interface ClientLogoPreset {
  id: string;
  name: string;
  photoUrl: string;
}

export const PRESET_CLIENT_LOGOS: ClientLogoPreset[] = [
  { id: 'aig', name: 'AIG Metropolitana', photoUrl: '/assets/aistudio/AIG_METROPOLITANA_88a65e9c.png' },
  { id: 'asegsur', name: 'Aseguradora del Sur', photoUrl: '/assets/aistudio/ASEGURADORA_DEL_SUR_9bca60d8.png' },
  { id: 'atlantida', name: 'Seguros Atlántida', photoUrl: '/assets/aistudio/ATLANTIDA_f3d36255.png' },
  { id: 'casamotriz', name: 'Casa Motriz Automotores', photoUrl: '/assets/aistudio/CASA_MOTRIZ_1e8ed06e.png' },
  { id: 'chubb', name: 'Chubb Seguros', photoUrl: '/assets/aistudio/CHUBB_778d32c9.png' },
  { id: 'hispana', name: 'Hispana de Seguros', photoUrl: '/assets/aistudio/HISPANA__7d57a856.png' },
  { id: 'latina', name: 'Latina Seguros', photoUrl: '/assets/aistudio/LATINA_SEGUROS_8aab98b9.png' },
  { id: 'mapfre', name: 'Mapfre Ecuador', photoUrl: '/assets/aistudio/MAPFRE_633dda66.png' },
  { id: 'sweaden', name: 'Sweaden Seguros', photoUrl: '/assets/aistudio/SWEADEN_217b7e4f.png' },
  { id: 'unidos', name: 'Seguros Unidos', photoUrl: '/assets/aistudio/UNIDOS_667396d0.png' },
  { id: 'zurich', name: 'Zurich Seguros Ecuador', photoUrl: '/assets/aistudio/ZURICH_b7c2fedb.png' },
  { 
    id: 'equinoccial', 
    name: 'Seguros Equinoccial', 
    photoUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="20" fill="%23002b66"/><circle cx="50" cy="50" r="32" fill="%23ffcc00"/><path d="M50 25 L65 72 L35 72 Z" fill="%23002b66"/><circle cx="50" cy="48" r="8" fill="%23ffffff"/><text x="50" y="90" font-family="Arial,sans-serif" font-weight="900" font-size="9" fill="%23ffffff" text-anchor="middle">EQUINOCCIAL</text></svg>' 
  },
];

export const resolveClientPhoto = (client: { id?: string; name?: string; company?: string; photo?: string }): string => {
  if (client.photo && client.photo.trim().length > 0) {
    return client.photo;
  }
  const search = `${client.name || ''} ${client.company || ''} ${client.id || ''}`.toLowerCase();

  if (search.includes('equinoccial')) {
    return 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="20" fill="%23002b66"/><circle cx="50" cy="50" r="32" fill="%23ffcc00"/><path d="M50 25 L65 72 L35 72 Z" fill="%23002b66"/><circle cx="50" cy="48" r="8" fill="%23ffffff"/><text x="50" y="90" font-family="Arial,sans-serif" font-weight="900" font-size="9" fill="%23ffffff" text-anchor="middle">EQUINOCCIAL</text></svg>';
  }
  if (search.includes('aig')) return '/assets/aistudio/AIG_METROPOLITANA_88a65e9c.png';
  if (search.includes('sur') || search.includes('aseg')) return '/assets/aistudio/ASEGURADORA_DEL_SUR_9bca60d8.png';
  if (search.includes('atl')) return '/assets/aistudio/ATLANTIDA_f3d36255.png';
  if (search.includes('motriz') || search.includes('mundo')) return '/assets/aistudio/CASA_MOTRIZ_1e8ed06e.png';
  if (search.includes('chubb')) return '/assets/aistudio/CHUBB_778d32c9.png';
  if (search.includes('hispana')) return '/assets/aistudio/HISPANA__7d57a856.png';
  if (search.includes('latina')) return '/assets/aistudio/LATINA_SEGUROS_8aab98b9.png';
  if (search.includes('mapfre')) return '/assets/aistudio/MAPFRE_633dda66.png';
  if (search.includes('sweaden')) return '/assets/aistudio/SWEADEN_217b7e4f.png';
  if (search.includes('unido')) return '/assets/aistudio/UNIDOS_667396d0.png';
  if (search.includes('zurich')) return '/assets/aistudio/ZURICH_b7c2fedb.png';

  return '/assets/aistudio/AIG_METROPOLITANA_88a65e9c.png';
};
