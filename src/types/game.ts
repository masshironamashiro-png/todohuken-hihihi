export type RegionId =
  | 'hokkaido_tohoku'
  | 'kanto'
  | 'chubu'
  | 'kinki'
  | 'chugoku'
  | 'shikoku'
  | 'kyushu_okinawa'
  | 'all_japan';

export type MinigameTheme =
  | 'fireworks'
  | 'baseball'
  | 'shinkansen'
  | 'takoyaki'
  | 'peach'
  | 'udon'
  | 'coconut';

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
  minigameTitle: string;
  minigameTheme: MinigameTheme | 'medley';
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
  melody: string[];
  harmony: (string[] | '-')[];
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

export type TargetVariant =
  | 'normal'
  | 'fast'
  | 'curve'
  | 'train_cross'
  | 'train_far'
  | 'train_tunnel'
  | 'takoyaki_relay'
  | 'firework_ignite'
  | 'firework_burst'
  | 'firework_rapid'
  | 'fake_bowl'
  | 'big_peach_1'
  | 'big_peach_2'
  | 'udon_chop'
  | 'shisa_dance';

export interface PitchTarget {
  id: string;
  /** Beat within Bar 0 when the object/cue starts */
  launchBeat: number;
  /** Beat relative to Bar 0 start when player must act (e.g. 2, 4, 4.5, 5, 5.5, 6, 6.5) */
  hitBeat: number;
  /** Beat relative to Bar 0 start for the "はいっ！" cue (-1 for silent tunnel prediction) */
  haiBeat: number;
  kind: 'region' | 'pref';
  targetId: string;
  main: string;
  kana: string;
  sub: string;
  emoji: string;
  owner: 1 | 2;
  prefObj?: Prefecture;
  regionObj?: RegionInfo;
  status: 'waiting' | 'flying' | 'holding' | 'perfect' | 'good' | 'miss';
  variant?: TargetVariant;
  slotIndex?: number;
  /** Total takoyaki wells (2, 3, or 4) */
  totalSlots?: number;
  /** River or train lane index (0, 1, 2) */
  laneIndex?: number;
  /** Right train lane index (0, 1, 2) for Shinkansen crossing */
  partnerLaneIndex?: number;
  /** Fraction (0..1) of track visible before entering tunnel */
  tunnelVisibleRatio?: number;
  /** Exact beat when train dives into the tunnel */
  tunnelEnterBeat?: number;
  /** True on the first transparent-tunnel demo round */
  isDemoGhost?: boolean;
  cueLabel?: string;
  isFake?: boolean;
  launchPerfTime?: number;
  hitPerfTime?: number;
}

export type RoundType =
  | 'normal'
  | 'double'
  | 'fast'
  | 'sync'
  | 'slow_curve'
  | 'firework_two_step'
  | 'firework_starmine'
  | 'tunnel_predict'
  | 'shinkansen_adjacent'
  | 'shinkansen_far'
  | 'takoyaki_wave'
  | 'takoyaki_offbeat2'
  | 'takoyaki_syncopated3'
  | 'takoyaki_double_offbeat'
  | 'river_sort'
  | 'river_all_fake'
  | 'double_peach'
  | 'triplet_udon'
  | 'shisa_dance';

export interface CharacterMood {
  state: 'idle' | 'happy' | 'oops' | 'fever';
  label: string;
  timestamp: number;
}

export interface ShisaCueStep {
  beat: number;
  syllable: string;
}
