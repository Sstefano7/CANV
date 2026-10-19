import type {
  NewsArticle,
  Match,
  Player,
  TechnicalStaff,
  Discipline,
  Sponsor,
  Product,
  GalleryImage,
  PalmaresEntry,
} from '../types';
import { TBD_MATCH_DATE } from '../utils/dateUtils';

// ============================================================
// Mock Disciplines
// ============================================================
export const mockDisciplines: Discipline[] = [
  {
    id: 'd1',
    name: 'Fútbol',
    category: 'Primera División',
    is_active: true,
    sort_order: 1,
    schedules: 'Martes a Viernes - 19:30hs a 21:30hs',
    created_at: '2024-01-01',
  },
  {
    id: 'd2',
    name: 'Fútbol',
    category: 'Reserva (Sub 25)',
    is_active: true,
    sort_order: 2,
    schedules: 'Martes a Viernes - 18:00hs a 20:00hs',
    created_at: '2024-01-01',
  },
  {
    id: 'd3',
    name: 'Fútbol',
    category: 'Primera División Femenino',
    is_active: true,
    sort_order: 3,
    schedules: 'Lunes, Miércoles y Viernes - 18:30hs a 20:30hs',
    created_at: '2024-01-01',
  },
  {
    id: 'd4',
    name: 'Fútbol',
    category: 'Pre-Veteranos',
    is_active: true,
    sort_order: 4,
    schedules: 'Martes y Jueves - 20:30hs a 22:30hs',
    created_at: '2024-01-01',
  },
];

// ============================================================
// Mock News
// ============================================================
export const mockNews: NewsArticle[] = [
  {
    id: 'n-final',
    title: '¡A la Gran Final! La Primera División clasificó tras finalizar 1° en la fase regular',
    slug: 'primera-division-clasifica-gran-final',
    excerpt:
      'Histórica campaña del equipo de Primera División Masculino: tras una fase regular impecable en lo más alto de la tabla de posiciones, el C.A.N.V. disputará la final del campeonato.',
    content:
      '<p>¡El Club Atlético Nueva Vizcaya está en la Gran Final! En una campaña inolvidable para la institución, el plantel superior de Primera División Masculino selló su pasaje a la gran final del torneo tras culminar en el primer puesto de la fase regular de la tabla de posiciones.</p><p>El equipo rojinegro demostró solidez defensiva, contundencia goleadora y un enorme temple en cada una de las fechas disputadas, respaldado por el apoyo incansable de toda la hinchada de Nueva Vizcaya.</p><p>Desde la comisión directiva y toda la familia rojinegra felicitamos a los jugadores y al cuerpo técnico por este gran logro. En los próximos días se darán a conocer los detalles de día, horario y sede para el partido decisivo. ¡A copar la cancha y soñar juntos por la gloria!</p>',
    image_url: '/images/club/primera.jpg',
    category: 'Fútbol',
    is_published: true,
    published_at: '2026-04-18T20:00:00Z',
    created_at: '2026-04-18T20:00:00Z',
  },
  {
    id: 'n1',
    title: 'Gran victoria en el clásico local: Nueva Vizcaya 3 - 1 Deportivo Centro',
    slug: 'victoria-clasico-local',
    excerpt:
      'El equipo de primera división se impuso con autoridad en un estadio colmado de hinchas que celebraron una tarde histórica.',
    content: '<p>El equipo de primera división se impuso con autoridad...</p>',
    image_url: '/images/club/primera-2.jpg',
    category: 'Fútbol',
    is_published: true,
    published_at: '2026-04-14T20:00:00Z',
    created_at: '2026-04-14T20:00:00Z',
  },
  {
    id: 'n2',
    title: 'La Reserva (Sub 25) brilla con goleada y lidera la tabla de posiciones',
    slug: 'reserva-sub-25-goleada',
    excerpt:
      'Gran desempeño del semillero rojinegro con victoria 3-0 en condición de visitante para afianzarse como punteros.',
    content: '<p>La Reserva (Sub 25) de Nueva Vizcaya demostró un nivel superlativo...</p>',
    image_url: '/images/club/reserva-3.jpg',
    category: 'Fútbol',
    is_published: true,
    published_at: '2026-04-12T18:00:00Z',
    created_at: '2026-04-12T18:00:00Z',
  },
  {
    id: 'n3',
    title: 'Apertura de entrenamientos para las divisiones de fútbol C.A.N.V. 2026',
    slug: 'inscripciones-inferiores-2026',
    excerpt:
      'El club abre sus puertas para que todos los jóvenes puedan sumarse a la gran familia rojinegra.',
    content: '<p>El Club Atlético Nueva Vizcaya abre inscripciones...</p>',
    image_url: '/images/club/reserva.jpg',
    category: 'Institucional',
    is_published: true,
    published_at: '2026-04-10T10:00:00Z',
    created_at: '2026-04-10T10:00:00Z',
  },
  {
    id: 'n4',
    title: 'Cena anual de socios: Una noche para celebrar los 65 años del club',
    slug: 'cena-anual-socios',
    excerpt:
      'El próximo sábado 26 de abril se realizará la tradicional cena de confraternidad en el salón principal.',
    content: '<p>Una noche especial para celebrar...</p>',
    image_url: '/images/club/primera-2.jpg',
    category: 'Institucional',
    is_published: true,
    published_at: '2026-04-08T14:00:00Z',
    created_at: '2026-04-08T14:00:00Z',
  },
  {
    id: 'n5',
    title: 'El fútbol femenino debuta con victoria histórica en el torneo provincial',
    slug: 'futbol-femenino-debut',
    excerpt:
      'Excelente inicio para nuestras jugadoras en el certamen con triunfo contundente defendiendo la camiseta rojinegra.',
    content: '<p>El equipo de Primera División Femenino brilló en la fecha inaugural...</p>',
    image_url: '/images/club/femenino.jpg',
    category: 'Fútbol',
    is_published: true,
    published_at: '2026-04-06T19:00:00Z',
    created_at: '2026-04-06T19:00:00Z',
  },
  {
    id: 'n6',
    title: 'Nuevo acuerdo de sponsors: Bienvenida Distribuidora El Progreso',
    slug: 'nuevo-sponsor-el-progreso',
    excerpt:
      'El club suma un nuevo aliado estratégico que refuerza el crecimiento institucional del C.A.N.V.',
    content: '<p>Con gran orgullo anunciamos...</p>',
    image_url: 'https://images.unsplash.com/photo-1560179707-f14e90ef3623?w=800&q=80',
    category: 'Institucional',
    is_published: true,
    published_at: '2026-04-04T11:00:00Z',
    created_at: '2026-04-04T11:00:00Z',
  },
];

// ============================================================
// Mock Matches
// ============================================================
export const mockMatches: Match[] = [
  {
    id: 'm1',
    discipline_id: 'd1',
    discipline: mockDisciplines[0],
    opponent_name: 'Dieguito',
    opponent_logo_url: '/images/escudos/Dieguito.png',
    match_date: '2026-04-20T16:00:00Z',
    location: 'local',
    venue_name: 'Estadio C.A.N.V.',
    result: 'Pendiente',
    is_featured: true,
    competition: 'Liga Federalense de Fútbol',
    created_at: '2026-04-01T00:00:00Z',
  },
  {
    id: 'm2',
    discipline_id: 'd2',
    discipline: mockDisciplines[1],
    opponent_name: 'Talleres',
    opponent_logo_url: '/images/escudos/Talleres.png',
    match_date: '2026-04-19T14:30:00Z',
    location: 'visitante',
    venue_name: 'Cancha Club Talleres',
    result: 'Pendiente',
    is_featured: false,
    competition: 'Torneo Oficial Reserva Sub-25',
    created_at: '2026-04-01T00:00:00Z',
  },
  {
    id: 'm3',
    discipline_id: 'd3',
    discipline: mockDisciplines[2],
    opponent_name: 'Defensores del Sur',
    opponent_logo_url: '/images/escudos/Defensores.png',
    match_date: TBD_MATCH_DATE,
    location: 'local',
    venue_name: 'Cancha a definir',
    result: 'Pendiente',
    is_featured: true,
    competition: 'Copa de Oro · Zona Oro · Semifinal 2',
    created_at: '2026-04-01T00:00:00Z',
  },
  {
    id: 'm4',
    discipline_id: 'd1',
    discipline: mockDisciplines[0],
    opponent_name: 'El Silbido',
    opponent_logo_url: '/images/escudos/el-silbido.png',
    match_date: '2026-04-14T17:00:00Z',
    location: 'local',
    venue_name: 'Estadio C.A.N.V.',
    result: '3-1',
    is_featured: false,
    competition: 'Liga Federalense de Fútbol',
    created_at: '2026-04-01T00:00:00Z',
  },
  {
    id: 'm5',
    discipline_id: 'd2',
    discipline: mockDisciplines[1],
    opponent_name: 'Ateneo',
    opponent_logo_url: '/images/escudos/Ateneo.png',
    match_date: '2026-04-12T15:30:00Z',
    location: 'local',
    venue_name: 'Estadio C.A.N.V.',
    result: '2-0',
    is_featured: false,
    competition: 'Torneo Oficial Reserva Sub-25',
    created_at: '2026-04-01T00:00:00Z',
  },
  {
    id: 'm6',
    discipline_id: 'd3',
    discipline: mockDisciplines[2],
    opponent_name: '4 Hachazos',
    opponent_logo_url: '/images/escudos/4-hachazos.png',
    match_date: '2026-04-11T16:00:00Z',
    location: 'visitante',
    venue_name: 'Cancha 4 Hachazos',
    result: '4-1',
    is_featured: false,
    competition: 'Torneo Apertura Femenino 2026',
    created_at: '2026-04-01T00:00:00Z',
  },
];

// ============================================================
// Mock Players
// ============================================================
export const mockPlayers: Player[] = [
  // --- Primera División ---
  {
    id: 'p1',
    discipline_id: 'd1',
    discipline: mockDisciplines[0],
    full_name: 'Sebastián Romero',
    position: 'Arquero',
    shirt_number: 1,
    photo_url:
      'https://images.unsplash.com/photo-1568602471122-7832951cc4c5?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p2',
    discipline_id: 'd1',
    discipline: mockDisciplines[0],
    full_name: 'Rodrigo Méndez',
    position: 'Defensor',
    shirt_number: 4,
    photo_url:
      'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p3',
    discipline_id: 'd1',
    discipline: mockDisciplines[0],
    full_name: 'Lucas Fernández',
    position: 'Defensor',
    shirt_number: 2,
    photo_url:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p4',
    discipline_id: 'd1',
    discipline: mockDisciplines[0],
    full_name: 'Ezequiel Torres',
    position: 'Mediocampista',
    shirt_number: 8,
    photo_url:
      'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p5',
    discipline_id: 'd1',
    discipline: mockDisciplines[0],
    full_name: 'Mateo Álvarez',
    position: 'Mediocampista',
    shirt_number: 10,
    photo_url:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p6',
    discipline_id: 'd1',
    discipline: mockDisciplines[0],
    full_name: 'Franco Giménez',
    position: 'Delantero',
    shirt_number: 9,
    photo_url:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },

  // --- Reserva (Sub 25) ---
  {
    id: 'p7',
    discipline_id: 'd2',
    discipline: mockDisciplines[1],
    full_name: 'Lautaro Benítez',
    position: 'Arquero',
    shirt_number: 1,
    photo_url:
      'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p8',
    discipline_id: 'd2',
    discipline: mockDisciplines[1],
    full_name: 'Ignacio Cardozo',
    position: 'Defensor',
    shirt_number: 3,
    photo_url:
      'https://images.unsplash.com/photo-1599566150163-29194dcaad36?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p9',
    discipline_id: 'd2',
    discipline: mockDisciplines[1],
    full_name: 'Thiago Herrera',
    position: 'Mediocampista',
    shirt_number: 5,
    photo_url:
      'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p10',
    discipline_id: 'd2',
    discipline: mockDisciplines[1],
    full_name: 'Joaquín Morales',
    position: 'Mediocampista',
    shirt_number: 11,
    photo_url:
      'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p11',
    discipline_id: 'd2',
    discipline: mockDisciplines[1],
    full_name: 'Santiago Silva',
    position: 'Delantero',
    shirt_number: 7,
    photo_url:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },

  // --- Primera División Femenino ---
  {
    id: 'p12',
    discipline_id: 'd3',
    discipline: mockDisciplines[2],
    full_name: 'Valentina Cruz',
    position: 'Arquera',
    shirt_number: 1,
    photo_url:
      'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p13',
    discipline_id: 'd3',
    discipline: mockDisciplines[2],
    full_name: 'Camila Ríos',
    position: 'Defensora',
    shirt_number: 2,
    photo_url:
      'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p14',
    discipline_id: 'd3',
    discipline: mockDisciplines[2],
    full_name: 'Florencia Gómez',
    position: 'Defensora',
    shirt_number: 6,
    photo_url:
      'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p15',
    discipline_id: 'd3',
    discipline: mockDisciplines[2],
    full_name: 'Lucía Martínez',
    position: 'Mediocampista',
    shirt_number: 8,
    photo_url:
      'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p16',
    discipline_id: 'd3',
    discipline: mockDisciplines[2],
    full_name: 'Antonella Díaz',
    position: 'Mediocampista',
    shirt_number: 10,
    photo_url:
      'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p17',
    discipline_id: 'd3',
    discipline: mockDisciplines[2],
    full_name: 'Sofía Benítez',
    position: 'Delantera',
    shirt_number: 9,
    photo_url:
      'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },

  // --- Pre-Veteranos ---
  {
    id: 'p-prev-1',
    discipline_id: 'd4',
    discipline: mockDisciplines[3],
    full_name: 'Oscar Benítez',
    position: 'Delantero',
    shirt_number: 9,
    photo_url:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p-prev-2',
    discipline_id: 'd4',
    discipline: mockDisciplines[3],
    full_name: 'Marcelo Fernández',
    position: 'Mediocampista',
    shirt_number: 10,
    photo_url:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p-prev-3',
    discipline_id: 'd4',
    discipline: mockDisciplines[3],
    full_name: 'Héctor Cáceres',
    position: 'Defensor Central',
    shirt_number: 2,
    photo_url:
      'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'p-prev-4',
    discipline_id: 'd4',
    discipline: mockDisciplines[3],
    full_name: 'Gustavo Maidana',
    position: 'Arquero',
    shirt_number: 1,
    photo_url:
      'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
];

// ============================================================
// Mock Technical Staff
// ============================================================
export const mockStaff: TechnicalStaff[] = [
  // --- Primera División ---
  {
    id: 'st1',
    discipline_id: 'd1',
    discipline: mockDisciplines[0],
    full_name: 'Carlos Bianchi',
    role: 'Director Técnico',
    photo_url:
      'https://images.unsplash.com/photo-1544723795-3ca315cadc88?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'st2',
    discipline_id: 'd1',
    discipline: mockDisciplines[0],
    full_name: 'Miguel Ángel',
    role: 'Ayudante de Campo',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'st3',
    discipline_id: 'd1',
    discipline: mockDisciplines[0],
    full_name: 'Julio Santella',
    role: 'Preparador Físico',
    is_archived: false,
    created_at: '2024-01-01',
  },

  // --- Reserva (Sub 25) ---
  {
    id: 'st4',
    discipline_id: 'd2',
    discipline: mockDisciplines[1],
    full_name: 'Diego Martínez',
    role: 'Director Técnico Reserva',
    photo_url:
      'https://images.unsplash.com/photo-1552058544-f2b08422138a?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'st5',
    discipline_id: 'd2',
    discipline: mockDisciplines[1],
    full_name: 'Pablo Ledesma',
    role: 'Preparador Físico Reserva',
    is_archived: false,
    created_at: '2024-01-01',
  },

  // --- Primera División Femenino ---
  {
    id: 'st6',
    discipline_id: 'd3',
    discipline: mockDisciplines[2],
    full_name: 'Andrea Ojeda',
    role: 'Directora Técnica Femenino',
    photo_url:
      'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
  {
    id: 'st7',
    discipline_id: 'd3',
    discipline: mockDisciplines[2],
    full_name: 'Romina Coronel',
    role: 'Preparadora Física Femenino',
    is_archived: false,
    created_at: '2024-01-01',
  },

  // --- Pre-Veteranos ---
  {
    id: 'st8',
    discipline_id: 'd4',
    discipline: mockDisciplines[3],
    full_name: 'Ramón "Beto" Giménez',
    role: 'Director Técnico Pre-Veteranos',
    photo_url:
      'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=400&h=500&fit=crop&q=80',
    is_archived: false,
    created_at: '2024-01-01',
  },
];
// ============================================================
// Mock Sponsors
// ============================================================
export const mockSponsors: Sponsor[] = [
  {
    id: 's1',
    name: 'Aeroposta Rural',
    logo_url: '/images/sponsors/1.jpg',
    website_url: '#',
    tier: 'principal',
    is_active: true,
    sort_order: 1,
    created_at: '2024-01-01',
  },
  {
    id: 's2',
    name: 'Hasan Disco',
    logo_url: '/images/sponsors/2.png',
    website_url: '#',
    tier: 'principal',
    is_active: true,
    sort_order: 2,
    created_at: '2024-01-01',
  },
  {
    id: 's3',
    name: 'Maxikioscos en Red',
    logo_url: '/images/sponsors/3.png',
    website_url: '#',
    tier: 'oficial',
    is_active: true,
    sort_order: 3,
    created_at: '2024-01-01',
  },
  {
    id: 's4',
    name: 'Tienda El Recuerdo',
    logo_url: '/images/sponsors/4.png',
    website_url: '#',
    tier: 'oficial',
    is_active: true,
    sort_order: 4,
    created_at: '2024-01-01',
  },
  {
    id: 's5',
    name: 'Carnicería El Moncho',
    logo_url: '/images/sponsors/5.png',
    website_url: '#',
    tier: 'colaborador',
    is_active: true,
    sort_order: 5,
    created_at: '2024-01-01',
  },
];

// ============================================================
// Mock Products
// ============================================================
export const mockProducts: Product[] = [
  {
    id: 'pr1',
    name: 'Camiseta Titular 2026',
    description:
      'Camiseta oficial del Club. Rojo y negro a franjas verticales con vivos blancos. Talle S a XXL.',
    price: 18500,
    image_url: 'https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?w=500&q=80',
    category: 'camisetas',
    whatsapp_link: 'https://wa.me/5493000000000?text=Quiero+la+Camiseta+Titular+2026',
    is_available: true,
    created_at: '2024-01-01',
  },
  {
    id: 'pr2',
    name: 'Camiseta Alternativa 2026',
    description: 'Camiseta blanca con detalles rojos y negros. Talle S a XXL.',
    price: 18500,
    image_url: 'https://images.unsplash.com/photo-1551698618-1dfe5d97d256?w=500&q=80',
    category: 'camisetas',
    whatsapp_link: 'https://wa.me/5493000000000?text=Quiero+la+Camiseta+Alternativa+2026',
    is_available: true,
    created_at: '2024-01-01',
  },
  {
    id: 'pr3',
    name: 'Short Oficial',
    description: 'Short negro oficial del club con vivos rojos y blancos. Talle único ajustable.',
    price: 9500,
    image_url: 'https://images.unsplash.com/photo-1578681994506-b8f463449011?w=500&q=80',
    category: 'shorts',
    whatsapp_link: 'https://wa.me/5493000000000?text=Quiero+el+Short+Oficial',
    is_available: true,
    created_at: '2024-01-01',
  },
  {
    id: 'pr4',
    name: 'Buzo con Capucha',
    description: 'Buzo oficial de invierno con capucha y escudo bordado.',
    price: 22000,
    image_url: 'https://images.unsplash.com/photo-1564557287817-3785e38ec1f5?w=500&q=80',
    category: 'accesorios',
    whatsapp_link: 'https://wa.me/5493000000000?text=Quiero+el+Buzo',
    is_available: true,
    created_at: '2024-01-01',
  },
  {
    id: 'pr5',
    name: 'Gorra C.A.N.V.',
    description: 'Gorra bordada con el escudo oficial. Regulable.',
    price: 7500,
    image_url: 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?w=500&q=80',
    category: 'accesorios',
    whatsapp_link: 'https://wa.me/5493000000000?text=Quiero+la+Gorra',
    is_available: true,
    created_at: '2024-01-01',
  },
  {
    id: 'pr6',
    name: 'Botines Personalizados',
    description: 'Botines con escudo del club grabado. Disponibles en varios talles.',
    price: 35000,
    image_url: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=500&q=80',
    category: 'accesorios',
    whatsapp_link: 'https://wa.me/5493000000000?text=Quiero+los+Botines',
    is_available: false,
    created_at: '2024-01-01',
  },
];

// ============================================================
// Mock Gallery
// ============================================================
export const mockGallery: GalleryImage[] = [
  {
    id: 'g1',
    title: 'Plantel Oficial Primera División',
    image_url: '/images/club/primera.jpg',
    event_name: 'Primera División',
    created_at: '2026-04-14T00:00:00Z',
  },
  {
    id: 'g2',
    title: 'Plantel Primera División Femenino',
    image_url: '/images/club/femenino.jpg',
    event_name: 'Fútbol Femenino',
    created_at: '2026-04-10T00:00:00Z',
  },
  {
    id: 'g3',
    title: 'Plantel Reserva (Sub 25) - Entrenamiento y Plantel',
    image_url: '/images/club/reserva-3.jpg',
    event_name: 'Reserva Sub 25',
    created_at: '2026-04-08T00:00:00Z',
  },
  {
    id: 'g4',
    title: 'Primera División - Formación en Cancha',
    image_url: '/images/club/primera-2.jpg',
    event_name: 'Primera División',
    created_at: '2026-03-28T00:00:00Z',
  },
  {
    id: 'g5',
    title: 'Reserva (Sub 25) - Noche de Partido',
    image_url: '/images/club/reserva.jpg',
    event_name: 'Reserva Sub 25',
    created_at: '2026-03-20T00:00:00Z',
  },
  {
    id: 'g6',
    title: 'Reserva en Torneo Oficial',
    image_url: '/images/club/reserva-2.jpg',
    event_name: 'Reserva Sub-25',
    category: 'Reserva Sub-25',
    created_at: '2026-03-15T00:00:00Z',
  },
  {
    id: 'g7',
    title: 'Inauguración Histórica y Primer Gran Equipo CANV',
    image_url: '/images/club/primera.jpg',
    event_name: 'Fotos Históricas',
    category: 'Fotos Históricas',
    year: '1978',
    created_at: '1978-05-12T00:00:00Z',
  },
  {
    id: 'g8',
    title: 'Plantel Campeón Regional Década del 90',
    image_url: '/images/club/primera-2.jpg',
    event_name: 'Fotos Históricas',
    category: 'Fotos Históricas',
    year: '1994',
    created_at: '1994-11-20T00:00:00Z',
  },
  {
    id: 'g-prev',
    title: 'Plantel Oficial Pre-Veteranos C.A.N.V.',
    image_url: '/images/club/primera-2.jpg',
    event_name: 'Pre-Veteranos',
    category: 'Pre-Veteranos',
    created_at: '2026-04-12T00:00:00Z',
  },
];

// ============================================================
// Mock Palmarés
// ============================================================
export const mockPalmares: PalmaresEntry[] = [
  {
    id: 'pal1',
    title: 'Campeón Liga Regional',
    competition: 'Liga Regional de Fútbol',
    year: 2023,
    discipline: mockDisciplines[0],
    created_at: '2024-01-01',
  },
  {
    id: 'pal2',
    title: 'Subcampeón Provincial',
    competition: 'Torneo Provincial Amateur',
    year: 2022,
    discipline: mockDisciplines[0],
    created_at: '2024-01-01',
  },
  {
    id: 'pal3',
    title: 'Campeón Clausura',
    competition: 'Torneo Clausura Zona Norte',
    year: 2021,
    discipline: mockDisciplines[0],
    created_at: '2024-01-01',
  },
  {
    id: 'pal4',
    title: 'Campeón Apertura',
    competition: 'Torneo Apertura Zona Norte',
    year: 2019,
    discipline: mockDisciplines[0],
    created_at: '2024-01-01',
  },
  {
    id: 'pal5',
    title: 'Campeón Torneo Reserva',
    competition: 'Torneo Oficial de Reserva (Sub 25)',
    year: 2024,
    discipline: mockDisciplines[1],
    created_at: '2024-01-01',
  },
  {
    id: 'pal6',
    title: 'Campeonas Apertura Femenino',
    competition: 'Liga Departamental de Fútbol Femenino',
    year: 2023,
    discipline: mockDisciplines[2],
    created_at: '2024-01-01',
  },
  {
    id: 'pal7',
    title: 'Copa Integración',
    competition: 'Copa Integración Entrerriana',
    year: 2018,
    discipline: mockDisciplines[0],
    created_at: '2024-01-01',
  },
];
