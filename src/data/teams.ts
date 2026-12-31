export const STAT_META = [
    { key: 'flat',       short: 'DÜZ', full: 'Düz Yol (Flat)' },
    { key: 'mountain',   short: 'DAĞ', full: 'Tırmanış (Mountain)' },
    { key: 'punch',      short: 'TEP', full: 'Tepe Patlayıcılığı (Punch)' },
    { key: 'sprint',     short: 'SPR', full: 'Sprint' },
    { key: 'accel',      short: 'HIZ', full: 'Hızlanma (Acceleration)' },
    { key: 'stamina',    short: 'DAY', full: 'Dayanıklılık (Stamina)' },
    { key: 'resistance', short: 'DİR', full: 'Direnç (Resistance)' },
    { key: 'recovery',   short: 'TOP', full: 'Toparlanma (Recovery)' },
    { key: 'tt',         short: 'ZK',  full: 'Zamana Karşı (Time Trial)' },
    { key: 'downhill',   short: 'İNİ', full: 'İniş ve Viraj (Downhill)' }
] as const;

export const TEAMS = [
    {
        id: 'anadolu', name: 'Anadolu Pro', isPlayer: true,
        primary: 0xdc2626, secondary: 0xfbbf24, hex: '#ef4444',
        riders: [
            { name: 'Kaan Demir',   num: '01', role: 'Lider',     stats: { flat:83, mountain:91, punch:88, sprint:72, accel:81, stamina:90, resistance:87, recovery:88, tt:82, downhill:84 } },
            { name: 'Lucas Silva',  num: '02', role: 'Tırmanış',  stats: { flat:76, mountain:93, punch:86, sprint:68, accel:79, stamina:86, resistance:84, recovery:85, tt:75, downhill:81 } },
            { name: 'Marco Rossi',  num: '03', role: 'Sprinter',  stats: { flat:85, mountain:68, punch:78, sprint:95, accel:93, stamina:80, resistance:79, recovery:82, tt:76, downhill:83 } },
            { name: 'Emre Yılmaz',  num: '04', role: 'Puncheur',  stats: { flat:82, mountain:82, punch:91, sprint:81, accel:86, stamina:84, resistance:85, recovery:83, tt:80, downhill:88 } },
            { name: 'Mert Kaya',    num: '05', role: 'Domestik',  stats: { flat:88, mountain:75, punch:74, sprint:75, accel:77, stamina:89, resistance:88, recovery:86, tt:89, downhill:80 } },
            { name: 'Can Arslan',   num: '06', role: 'Domestik',  stats: { flat:86, mountain:78, punch:76, sprint:74, accel:78, stamina:88, resistance:86, recovery:87, tt:85, downhill:82 } }
        ]
    },
    {
        id: 'alpler', name: 'Alpler Aero', isPlayer: false,
        primary: 0x2563eb, secondary: 0x38bdf8, hex: '#3b82f6',
        riders: [
            { name: 'L. Moreau',   num: '11', role: 'Lider',    stats: { flat:84, mountain:90, punch:85, sprint:74, accel:80, stamina:89, resistance:86, recovery:87, tt:84, downhill:86 } },
            { name: 'M. Weber',    num: '12', role: 'Tırmanış', stats: { flat:77, mountain:89, punch:83, sprint:69, accel:77, stamina:85, resistance:83, recovery:84, tt:76, downhill:80 } },
            { name: 'T. Van Dijk', num: '13', role: 'Sprinter', stats: { flat:86, mountain:69, punch:77, sprint:92, accel:90, stamina:81, resistance:80, recovery:81, tt:78, downhill:82 } },
            { name: 'J. Laurent',  num: '14', role: 'Puncheur', stats: { flat:81, mountain:80, punch:88, sprint:80, accel:84, stamina:83, resistance:82, recovery:82, tt:79, downhill:85 } },
            { name: 'H. Keller',   num: '15', role: 'Domestik', stats: { flat:85, mountain:74, punch:73, sprint:74, accel:76, stamina:86, resistance:85, recovery:84, tt:86, downhill:79 } },
            { name: 'P. Bernard',  num: '16', role: 'Domestik', stats: { flat:84, mountain:76, punch:75, sprint:73, accel:76, stamina:85, resistance:84, recovery:85, tt:83, downhill:80 } }
        ]
    },
    {
        id: 'zumrut', name: 'Zümrüt Velo', isPlayer: false,
        primary: 0x059669, secondary: 0xa7f3d0, hex: '#10b981',
        riders: [
            { name: 'C. Mendoza', num: '21', role: 'Lider',    stats: { flat:82, mountain:91, punch:86, sprint:73, accel:81, stamina:88, resistance:85, recovery:86, tt:81, downhill:85 } },
            { name: 'A. Conti',   num: '22', role: 'Tırmanış', stats: { flat:78, mountain:88, punch:84, sprint:71, accel:78, stamina:84, resistance:82, recovery:83, tt:77, downhill:84 } },
            { name: 'S. Bennett', num: '23', role: 'Sprinter', stats: { flat:84, mountain:67, punch:76, sprint:91, accel:89, stamina:80, resistance:78, recovery:80, tt:75, downhill:81 } },
            { name: 'D. Novak',   num: '24', role: 'Puncheur', stats: { flat:82, mountain:81, punch:87, sprint:79, accel:83, stamina:83, resistance:83, recovery:81, tt:80, downhill:84 } },
            { name: 'R. Costa',   num: '25', role: 'Domestik', stats: { flat:84, mountain:75, punch:74, sprint:73, accel:75, stamina:85, resistance:84, recovery:83, tt:84, downhill:79 } },
            { name: 'F. Lind',    num: '26', role: 'Domestik', stats: { flat:83, mountain:75, punch:74, sprint:72, accel:75, stamina:84, resistance:83, recovery:84, tt:82, downhill:80 } }
        ]
    }
];
