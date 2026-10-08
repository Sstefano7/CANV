export interface GaleriaItem {
  id: string;
  image_url: string;
  title?: string;
  event_name?: string;
  category?: string;
  year?: string;
  is_featured: boolean;
  created_at: string;
}

export const CATEGORIAS_GALERIA = [
  { id: 'Primera División', label: 'Primera División', icon: '⚽' },
  { id: 'Reserva Sub-25', label: 'Reserva Sub-25', icon: '🏃' },
  { id: 'Fútbol Femenino', label: 'Fútbol Femenino', icon: '⚽' },
  { id: 'Pre-Veteranos', label: 'Pre-Veteranos', icon: '🎖️' },
  { id: 'Fotos Históricas', label: 'Fotos Históricas', icon: '📜' },
  { id: 'Institucional', label: 'Institucional / Club', icon: '🏛️' },
  { id: 'Eventos', label: 'Eventos y Festejos', icon: '🎉' },
];
