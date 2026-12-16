export type SfxId =
    | 'uiClick'
    | 'uiTab'
    | 'uiConfirm'
    | 'uiError'
    | 'cashTransfer'
    | 'whistleKickoff'
    | 'whistleFulltime'
    | 'goalRoar'
    | 'goalMiss'
    | 'cardWhistle'
    | 'penaltyKick'
    | 'crowdAmbient'
    | 'matchTunnel'
    | 'trophyAnthem';

export interface SfxAssetSpec {
    id: SfxId;
    url: string;
    gain: number;
    trimSilence?: boolean;
    preloadBuffer?: boolean;
    /** Set false when the MP3 asset is not present yet to avoid 404s and use clean Web Audio fallback. */
    hasAssetFile?: boolean;
}

export interface MusicTrack {
    id: string;
    title: string;
    subtitle: string;
    genre: string;
    durationLabel: string;
    url: string;
}

export const SFX_CATALOG: Record<SfxId, SfxAssetSpec> = {
    uiClick: {
        id: 'uiClick',
        url: '/assets/audio/sfx/ui-click.mp3',
        gain: 0.34,
        trimSilence: true,
        preloadBuffer: true,
        hasAssetFile: true,
    },
    uiTab: {
        id: 'uiTab',
        url: '/assets/audio/sfx/ui-tab.mp3',
        gain: 0.40,
        trimSilence: true,
        preloadBuffer: true,
    },
    uiConfirm: {
        id: 'uiConfirm',
        url: '/assets/audio/sfx/ui-confirm.mp3',
        gain: 0.56,
        trimSilence: true,
        preloadBuffer: true,
    },
    uiError: {
        id: 'uiError',
        url: '/assets/audio/sfx/ui-error.mp3',
        gain: 0.50,
        trimSilence: true,
        preloadBuffer: true,
    },
    cashTransfer: {
        id: 'cashTransfer',
        url: '/assets/audio/sfx/cash-transfer.mp3',
        gain: 0.60,
        trimSilence: true,
        preloadBuffer: true,
    },
    whistleKickoff: {
        id: 'whistleKickoff',
        url: '/assets/audio/sfx/whistle-kickoff.mp3',
        gain: 0.30,
        trimSilence: true,
        preloadBuffer: true,
    },
    whistleFulltime: {
        id: 'whistleFulltime',
        url: '/assets/audio/sfx/whistle-fulltime.mp3',
        gain: 0.32,
        trimSilence: true,
        preloadBuffer: true,
    },
    goalRoar: {
        id: 'goalRoar',
        url: '/assets/audio/sfx/goal-roar.mp3',
        gain: 0.36,
        trimSilence: true,
        preloadBuffer: true,
    },
    goalMiss: {
        id: 'goalMiss',
        url: '/assets/audio/sfx/goal-miss-aww.mp3',
        gain: 0.28,
        trimSilence: true,
        preloadBuffer: true,
    },
    cardWhistle: {
        id: 'cardWhistle',
        url: '/assets/audio/sfx/card-whistle.mp3',
        gain: 0.26,
        trimSilence: true,
        preloadBuffer: true,
    },
    penaltyKick: {
        id: 'penaltyKick',
        url: '/assets/audio/sfx/penalty-kick.mp3',
        gain: 0.32,
        trimSilence: true,
        preloadBuffer: true,
    },
    crowdAmbient: {
        id: 'crowdAmbient',
        url: '/assets/audio/sfx/crowd-ambient.mp3',
        gain: 0.14,
        trimSilence: false,
        preloadBuffer: false,
    },
    matchTunnel: {
        id: 'matchTunnel',
        url: '/assets/audio/sfx/match-tunnel-stinger.mp3',
        gain: 0.6,
        trimSilence: true,
        preloadBuffer: false,
    },
    trophyAnthem: {
        id: 'trophyAnthem',
        url: '/assets/audio/sfx/trophy-anthem.mp3',
        gain: 0.68,
        trimSilence: true,
        preloadBuffer: false,
        hasAssetFile: true,
    },
};

export const MUSIC_PLAYLIST: MusicTrack[] = [
    {
        id: 'winning-streak',
        title: 'Winning Streak',
        subtitle: 'Apex Trax · Apertura',
        genre: 'Stadium Progressive',
        durationLabel: '3:03',
        url: '/assets/audio/music/winning-streak.mp3',
    },
    {
        id: 'touchdown-groove',
        title: 'Touchdown Groove',
        subtitle: 'Apex Trax · Vestuario',
        genre: 'Electro-Pop',
        durationLabel: '3:05',
        url: '/assets/audio/music/touchdown-groove.mp3',
    },
    {
        id: 'sunny-match-day',
        title: 'Sunny Match Day',
        subtitle: 'Apex Trax · Clásico',
        genre: 'Nu-Disco & Brass',
        durationLabel: '3:16',
        url: '/assets/audio/music/sunny-match-day.mp3',
    },
    {
        id: 'estadio-en-vivo',
        title: 'Estadio en Vivo',
        subtitle: 'Apex Trax · Tribuna',
        genre: 'Latin Brass House',
        durationLabel: '1:40',
        url: '/assets/audio/music/estadio-en-vivo.mp3',
    },
    {
        id: 'verano-de-accordion',
        title: 'Verano de Accordion',
        subtitle: 'Apex Trax · Sudamérica',
        genre: 'Latin Pop Groove',
        durationLabel: '2:56',
        url: '/assets/audio/music/verano-de-accordion.mp3',
    },
    {
        id: 'eh-oh-eh',
        title: 'Eh Oh Eh',
        subtitle: 'Apex Trax · Estadio',
        genre: 'Stadium Anthem',
        durationLabel: '4:30',
        url: '/assets/audio/music/Eh-oh-eh.mp3',
    },
    {
        id: 'noct-electrotango',
        title: 'Noct Electrotango',
        subtitle: 'Apex Trax · Nocturno',
        genre: 'Electrotango',
        durationLabel: '3:10',
        url: '/assets/audio/music/Noct%20electrotango.mp3',
    },
];
