export type SurfaceType = 'asphalt' | 'pave' | 'gravel';
export type SectorType = 'sprint' | 'climb' | 'pave' | 'gravel' | 'corner' | 'finish' | 'flat';

export interface CourseWaypoint {
    t: number;
    x: number;
    y: number;
}

export interface CourseSector {
    id: string;
    name: string;
    startProgress: number;
    endProgress: number;
    surface: SurfaceType;
    roadWidth: number;
    stars: number;
    avgGrade: number;
    maxGrade: number;
    type: SectorType;
    tip: string;
    kmLabel: string;
}

export interface CourseDef {
    id: string;
    name: string;
    subtitle: string;
    distanceKm: number;
    worldLength: number;
    difficultyStars: number;
    profileTag: string;
    forecastWind: string;
    forecastWeather: string;
    windNote: string;
    komProgress: number;
    sprintProgress: number;
    keySectorIds: string[];
    waypoints: CourseWaypoint[];
    sectors: CourseSector[];
}

export const COURSES: CourseDef[] = [
    {
        id: 'anadolu_classic',
        name: 'Anadolu Klasiği',
        subtitle: 'Tepelik bahar klasiği',
        distanceKm: 5.5,
        worldLength: 5500,
        difficultyStars: 4,
        profileTag: 'Tepelik & Teknik',
        forecastWind: 'Yan rüzgar 20 km/s',
        forecastWeather: 'Açık, 22°C',
        windNote: 'Yan rüzgar 20 km/s — 1. km’den sonra eşelon fırsatı.',
        komProgress: 3.5 / 5.5,
        sprintProgress: 1.8 / 5.5,
        keySectorIds: ['kartal', 'inis'],
        waypoints: [
            { t: 0.00, x: 0, y: 4.0 },
            { t: 0.06, x: 14, y: 4.1 },
            { t: 0.12, x: -6, y: 4.2 },
            { t: 0.18, x: 28, y: 4.3 },
            { t: 0.24, x: 10, y: 4.4 },
            { t: 0.30, x: -28, y: 4.5 },
            { t: 0.33, x: -8, y: 4.5 },
            { t: 0.36, x: 16, y: 4.6 },
            { t: 0.42, x: -22, y: 5.0 },
            { t: 0.47, x: 8, y: 6.4 },
            { t: 0.50, x: 24, y: 10.6 },
            { t: 0.54, x: -10, y: 17.4 },
            { t: 0.58, x: 18, y: 24.2 },
            { t: 0.61, x: -4, y: 29.4 },
            { t: 0.64, x: 12, y: 34.0 },
            { t: 0.68, x: 36, y: 26.2 },
            { t: 0.72, x: -24, y: 18.0 },
            { t: 0.76, x: 20, y: 12.4 },
            { t: 0.80, x: -8, y: 11.2 },
            { t: 0.84, x: 6, y: 12.0 },
            { t: 0.87, x: 14, y: 17.2 },
            { t: 0.91, x: -4, y: 21.6 },
            { t: 0.95, x: 8, y: 22.8 },
            { t: 1.00, x: 2, y: 23.8 }
        ],
        sectors: [
            { id: 'start', name: 'Start Düzlüğü', startProgress: 0, endProgress: 0.15, surface: 'asphalt', roadWidth: 11.5, stars: 1, avgGrade: 0.4, maxGrade: 1, type: 'flat', tip: 'Pelotonu toplu tut, erken enerji yakma.', kmLabel: '0.0 – 0.8 km' },
            { id: 'vadi', name: 'Vadi Düzlüğü & Rüzgar Koridoru', startProgress: 0.15, endProgress: 0.30, surface: 'asphalt', roadWidth: 11.5, stars: 2, avgGrade: 0.2, maxGrade: 1, type: 'flat', tip: 'Yan rüzgarda eşelon kur, açıkta kalan kopar.', kmLabel: '0.9 km' },
            { id: 'sprint', name: 'Ara Sprint Kapısı', startProgress: 0.30, endProgress: 0.36, surface: 'asphalt', roadWidth: 11.5, stars: 3, avgGrade: 0.5, maxGrade: 1, type: 'sprint', tip: 'Sprinteri son 300 metrede öne çıkar.', kmLabel: '1.8 km' },
            { id: 'kartal', name: 'Kartal Tepesi KOM', startProgress: 0.49, endProgress: 0.64, surface: 'asphalt', roadWidth: 7.6, stars: 5, avgGrade: 6.8, maxGrade: 8, type: 'climb', tip: 'Daralan yola önde gir; arkada kalanlar kopar.', kmLabel: '2.7 – 3.5 km' },
            { id: 'inis', name: 'Hızlı Virajlı İniş', startProgress: 0.65, endProgress: 0.78, surface: 'asphalt', roadWidth: 8.4, stars: 4, avgGrade: -5.4, maxGrade: -7, type: 'corner', tip: 'İNİ statı kritik; teknik S-virajlarda risk alma.', kmLabel: '3.6 – 4.3 km' },
            { id: 'duvar', name: 'Küçük Duvar Tepesi', startProgress: 0.84, endProgress: 0.91, surface: 'asphalt', roadWidth: 9.2, stars: 3, avgGrade: 5.5, maxGrade: 7, type: 'climb', tip: 'Kısa sert rampa; puncher atağı için ideal.', kmLabel: '4.6 – 5.0 km' },
            { id: 'finish', name: 'Şehir Bulvarı Finişi', startProgress: 0.91, endProgress: 1, surface: 'asphalt', roadWidth: 11.5, stars: 2, avgGrade: 1.5, maxGrade: 2.5, type: 'finish', tip: 'Hafif çıkışlı sprint; treni son 400 metrede aç.', kmLabel: '5.5 km' }
        ]
    },
    {
        id: 'trakya_pave',
        name: 'Trakya Pavé & Köy Klasiği',
        subtitle: 'Taşlı ve dar köy yolları',
        distanceKm: 5.5,
        worldLength: 5500,
        difficultyStars: 5,
        profileTag: 'Taşlı & Dar Köy Yolları',
        forecastWind: 'Yan rüzgar 16 km/s',
        forecastWeather: 'Parçalı bulutlu, 19°C',
        windNote: 'Yan rüzgar 16 km/s — dar pavéye girmeden pozisyon al.',
        komProgress: 2.8 / 5.5,
        sprintProgress: 1.9 / 5.5,
        keySectorIds: ['pave1', 'gravel'],
        waypoints: [
            { t: 0.00, x: 0, y: 3.0 },
            { t: 0.08, x: 18, y: 3.1 },
            { t: 0.16, x: -14, y: 3.2 },
            { t: 0.24, x: 22, y: 3.15 },
            { t: 0.32, x: -18, y: 3.25 },
            { t: 0.40, x: 26, y: 3.6 },
            { t: 0.46, x: -22, y: 4.3 },
            { t: 0.52, x: 16, y: 4.8 },
            { t: 0.58, x: -28, y: 4.2 },
            { t: 0.66, x: 20, y: 3.6 },
            { t: 0.74, x: -16, y: 3.3 },
            { t: 0.82, x: 12, y: 3.15 },
            { t: 0.90, x: -8, y: 3.05 },
            { t: 1.00, x: 0, y: 3.0 }
        ],
        sectors: [
            { id: 'open', name: 'Açılış Asfaltı', startProgress: 0, endProgress: 0.145, surface: 'asphalt', roadWidth: 11.5, stars: 1, avgGrade: 0.3, maxGrade: 1, type: 'flat', tip: 'Taşlı sektöre kadar enerji sakla.', kmLabel: '0.0 – 0.8 km' },
            { id: 'pave3', name: 'Sektör 3: Eski Değirmen Pavé', startProgress: 0.145, endProgress: 0.255, surface: 'pave', roadWidth: 7.2, stars: 3, avgGrade: 0.6, maxGrade: 1.5, type: 'pave', tip: 'İlk eleme noktası; dar yola önde gir.', kmLabel: '0.8 – 1.4 km' },
            { id: 'sprint', name: 'Köy Meydanı Ara Sprint', startProgress: 0.32, endProgress: 0.38, surface: 'asphalt', roadWidth: 9.0, stars: 2, avgGrade: 0.2, maxGrade: 1, type: 'sprint', tip: 'Meydan sprinti kısa; konumunu erken al.', kmLabel: '1.9 km' },
            { id: 'gravel', name: 'Sektör 2: Bağ Yolu Toprak Geçişi', startProgress: 0.436, endProgress: 0.545, surface: 'gravel', roadWidth: 6.6, stars: 4, avgGrade: 3.5, maxGrade: 4, type: 'gravel', tip: 'Düz ama bozuk taş ve dar şerit; rüzgara açık, İNİ statı virajda belirleyici.', kmLabel: '2.4 – 3.0 km' },
            { id: 'pave1', name: 'Sektör 1: Çınarlı Orman Pavé', startProgress: 0.673, endProgress: 0.818, surface: 'pave', roadWidth: 6.0, stars: 5, avgGrade: 1.1, maxGrade: 2, type: 'pave', tip: 'Düz ama bozuk taş, dar şerit ve rüzgara açık; 300 m önce öne yerleş.', kmLabel: '3.7 – 4.5 km' },
            { id: 'finish', name: 'Düz Asfalt Finiş Düzlüğü', startProgress: 0.873, endProgress: 1, surface: 'asphalt', roadWidth: 11.5, stars: 2, avgGrade: 0.1, maxGrade: 1, type: 'finish', tip: 'Kalan küçük gruptan sprint.', kmLabel: '4.8 – 5.5 km' }
        ]
    }
];

export function getCourse(id: string): CourseDef {
    return COURSES.find(course => course.id === id) || COURSES[0];
}

export const DEFAULT_ROAD_WIDTH = 11.5;

export function sectorAt(course: CourseDef, t: number): CourseSector | null {
    return course.sectors.find(sector => t >= sector.startProgress && t <= sector.endProgress) || null;
}

export function courseHasClimb(course: CourseDef): boolean {
    return course.sectors.some(sector => sector.type === 'climb');
}
