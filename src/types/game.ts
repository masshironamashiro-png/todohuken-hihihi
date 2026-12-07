export type RegionId =
  | 'hokkaido_tohoku'
  | 'kanto'
  | 'chubu'
  | 'kinki'
  | 'chugoku'
  | 'shikoku'
  | 'kyushu_okinawa'
  | 'all_japan';

export type PlayMode = 'solo' | 'coop_relay' | 'coop_sync';

export type SpeedMode = 'slow' | 'normal' | 'fast';

export type StageMode = 'name' | 'capital' | 'specialty' | 'mix';

export type ScreenState = 'select' | 'play' | 'result';

export type DrumKitStyle =
  | 'taiko_rock'
  | 'funk'
  | 'brass_march'
  | 'festival_jazz'
  | 'bossa'
  | 'samba'
  | 'island'
  | 'remix';

export type SongSectionName = 'intro' | 'verse' | 'chorus' | 'finale';

export type JudgeKind = 'perfect' | 'good' | 'miss';

export interface Prefecture {
  id: string;
  region: Exclude<RegionId, 'all_japan'>;
  name: string;
  kana: string;
  capital: string;
  capitalKana: string;
  specialty: string;
  specialtyKana: string;
  emoji: string;
  color: string;
  path: string;
  lx: number;
  ly: number;
  hitRadius?: number;
}

export interface RegionInfo {
  id: RegionId;
  name: string;
  kana: string;
  shortName: string;
  emoji: string;
  color: string;
  accentColor: string;
  viewBox: string;
}

export interface StageInfo {
  id: number;
  title: string;
  kana: string;
  desc: string;
  arrangeLabel: string;
  mode: StageMode;
  rounds: number;
  bpmOffset: number;
}

export interface SongSectionPattern {
  /** 32 16th-note steps (2 bars of 16 steps) */
  melody: string[];
  /** 32 16th-note steps of chords or '-' */
  harmony: (string[] | '-')[];
  /** 32 16th-note steps of bass notes or '-' */
  bass: string[];
}

export interface SongSpec {
  regionId: RegionId;
  title: string;
  motifLabel: string;
  subtitle: string;
  genreLabel: string;
  baseBpm: number;
  swing: number;
  drumKit: DrumKitStyle;
  leadWave: OscillatorType;
  harmonyWave: OscillatorType;
  sections: Record<SongSectionName, SongSectionPattern>;
}

export interface CallItem {
  /** Beat index within 1 bar: supports 0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5 */
  beat: number;
  kind: 'region' | 'pref';
  targetId: string;
  main: string;
  kana: string;
  sub: string;
  emoji: string;
  owner: 1 | 2;
  prefObj?: Prefecture;
  regionObj?: RegionInfo;
  speechText: string;
}

export type RoundType = 'normal' | 'sync' | 'fever';

export interface CharacterMood {
  state: 'idle' | 'happy' | 'oops' | 'fever';
  label: string;
  timestamp: number;
}
