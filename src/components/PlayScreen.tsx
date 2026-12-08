import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, FastForward, Volume2, VolumeX } from 'lucide-react';
import { musicEngine, StepEventInfo } from '../audio/MusicEngine';
import { PREFECTURES, REGIONS, STAGES } from '../data/prefectures';
import { SONGS } from '../data/songs';
import {
  CharacterMood,
  MinigameTheme,
  PitchTarget,
  PlayMode,
  Prefecture,
  RegionId,
  RoundType,
  ShisaCueStep,
  SongSectionName,
  SpeedMode,
} from '../types/game';
import { BeatCharacter } from './BeatCharacter';
import { JapanMapBoard, TileFlash } from './JapanMapBoard';
import { MinigameStage } from './MinigameStage';

export interface GameResultSummary {
  regionId: RegionId;
  stageId: number;
  playMode: PlayMode;
  score: number;
  accuracy: number;
  maxCombo: number;
  stars: number;
  missedPrefs: Prefecture[];
  clearedPrefIds: string[];
}

interface PlayScreenProps {
  regionId: RegionId;
  stageId: number;
  playMode: PlayMode;
  speedMode: SpeedMode;
  muted: boolean;
  onToggleMute: () => void;
  onQuit: () => void;
  onFinish: (summary: GameResultSummary) => void;
}

type EnginePhase = 'intro' | 'play' | 'fever';

interface BuiltRound {
  targets: PitchTarget[];
  roundType: RoundType;
  activeOwner: 1 | 2 | 'both';
  warpRegionId: Exclude<RegionId, 'all_japan'> | null;
  warpLabel: string | null;
  theme: MinigameTheme;
  takoyakiAiBeats: number[];
  shisaCues: ShisaCueStep[];
}

interface MutableEngineState {
  active: boolean;
  phase: EnginePhase;
  isPractice: boolean;
  roundIndex: number;
  totalRounds: number;
  roundType: RoundType;
  activeOwner: 1 | 2 | 'both';
  activeTheme: MinigameTheme;
  warpRegionId: Exclude<RegionId, 'all_japan'> | null;
  targets: PitchTarget[];
  takoyakiAiBeats: number[];
  shisaCues: ShisaCueStep[];
  score: number;
  combo: number;
  maxCombo: number;
  totalNotes: number;
  hitNotes: number;
  groovePct: number;
  feverTaps: number;
  missedMap: Map<string, Prefecture>;
  clearedSet: Set<string>;
  cycleBaseBar: number;
  skipRequested: boolean;
  feverBars: number;
  inFeverFinale: boolean;
  feverEndBar: number;
  quarterMs: number;
  roundEvaluated: boolean;
  lastAllJapanRegionId: Exclude<RegionId, 'all_japan'> | null;
}

const ALL_THEMES: MinigameTheme[] = [
  'fireworks',
  'baseball',
  'shinkansen',
  'takoyaki',
  'peach',
  'udon',
  'coconut',
];

const UDON_PATTERNS: { beats: number[]; label: string }[] = [
  { beats: [0, 1, 2], label: 'トン・トン・トン！' },
  { beats: [0, 0.5, 2], label: 'タ・タン・タン！' },
  { beats: [0, 1.5, 2], label: 'タン・タ・タン！' },
  { beats: [0, 0.5, 1, 2], label: 'タ・タ・タ・タン！' },
  { beats: [1, 2, 2.5], label: 'ウン・タン・タタン！' },
];

const SHISA_PATTERNS: {
  cues: ShisaCueStep[];
  label: string;
}[] = [
  {
    cues: [
      { beat: 0, syllable: 'イー' },
      { beat: 1, syllable: 'ヤー' },
      { beat: 2, syllable: 'サー' },
    ],
    label: '🌺 イー・ヤー・サー！（3回マネっこ）',
  },
  {
    cues: [
      { beat: 0, syllable: 'ハーイ' },
      { beat: 1.5, syllable: 'ヤ！' },
    ],
    label: '🌺 ハーイ・ヤ！（2回マネっこ）',
  },
  {
    cues: [
      { beat: 0, syllable: 'ハイ' },
      { beat: 0.5, syllable: 'サイ' },
      { beat: 1.5, syllable: 'サー！' },
    ],
    label: '🌺 ハイサイ・サー！（タタン・タン）',
  },
  {
    cues: [
      { beat: 0, syllable: 'チ' },
      { beat: 0.5, syllable: 'バ' },
      { beat: 1, syllable: 'リ' },
      { beat: 2, syllable: 'ヨー！' },
    ],
    label: '🌺 チ・バ・リ・ヨー！（4連マネっこ）',
  },
  {
    cues: [
      { beat: 1, syllable: 'イヤ' },
      { beat: 2, syllable: 'サッ' },
      { beat: 2.5, syllable: 'サ！' },
    ],
    label: '🌺 ウン・イヤサッサ！（休み入り）',
  },
];

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickPrompt(pref: Prefecture, mode: 'name' | 'capital' | 'specialty' | 'mix') {
  let m = mode;
  if (m === 'mix') {
    const list: ('name' | 'capital' | 'specialty')[] = ['name', 'capital', 'specialty'];
    m = list[Math.floor(Math.random() * list.length)];
  }
  if (m === 'name') return { main: pref.name, kana: pref.kana, sub: 'けんの名前' };
  if (m === 'capital') return { main: pref.capital, kana: pref.capitalKana, sub: '県庁所在地' };
  return { main: pref.specialty, kana: pref.specialtyKana, sub: '名産・名所' };
}

function buildThemeRound(
  theme: MinigameTheme,
  regPrefs: Prefecture[],
  stageId: number,
  stageMode: 'name' | 'capital' | 'specialty' | 'mix',
  isPractice: boolean,
  owner: 1 | 2,
  roundIndex: number,
  warpRegionId: Exclude<RegionId, 'all_japan'>,
  warpLabel: string | null
): BuiltRound {
  const uid = `${roundIndex}_${Date.now()}`;
  const pickPref = (excludeId?: string) => {
    const pool =
      excludeId && regPrefs.length > 1
        ? regPrefs.filter((p) => p.id !== excludeId)
        : regPrefs;
    return pool[Math.floor(Math.random() * pool.length)];
  };

  // =========================================================================
  // 1. 北海道・東北：お祭り・スターマイン花火（点火→開花 2段 / 3連スターマイン / 溜め大玉）
  // =========================================================================
  if (theme === 'fireworks') {
    const patIdx = isPractice ? roundIndex % 2 : (roundIndex + Math.floor(Math.random() * 2)) % 4;
    if (patIdx === 0) {
      // 点火(Beat 2) → 打ち上げ開花(Beat 4)
      const p = pickPref();
      const q = pickPrompt(p, stageMode);
      return {
        roundType: 'firework_two_step',
        activeOwner: owner,
        warpRegionId,
        warpLabel,
        theme,
        takoyakiAiBeats: [],
        shisaCues: [],
        targets: [
          {
            id: `fw_ign_${uid}`,
            launchBeat: 0,
            haiBeat: 1,
            hitBeat: 2,
            kind: 'pref',
            targetId: p.id,
            main: q.main,
            kana: q.kana,
            sub: q.sub,
            emoji: p.emoji,
            owner,
            prefObj: p,
            status: 'waiting',
            variant: 'firework_ignite',
            cueLabel: '① 2拍で点火！',
          },
          {
            id: `fw_bst_${uid}`,
            launchBeat: 2,
            haiBeat: 3,
            hitBeat: 4,
            kind: 'pref',
            targetId: p.id,
            main: q.main,
            kana: q.kana,
            sub: q.sub,
            emoji: p.emoji,
            owner,
            prefObj: p,
            status: 'waiting',
            variant: 'firework_burst',
            cueLabel: '② 4拍で開花！',
          },
        ],
      };
    }

    if (patIdx === 1) {
      // スターマイン3連発（Beats 4, 4.5, 5）
      const p = pickPref();
      const q = pickPrompt(p, stageMode);
      const hits = [4, 4.5, 5];
      return {
        roundType: 'firework_starmine',
        activeOwner: owner,
        warpRegionId,
        warpLabel,
        theme,
        takoyakiAiBeats: [],
        shisaCues: [],
        targets: hits.map((hb, idx) => ({
          id: `fw_sm_${uid}_${idx}`,
          launchBeat: idx * 0.5,
          haiBeat: 3,
          hitBeat: hb,
          kind: 'pref',
          targetId: p.id,
          main: q.main,
          kana: q.kana,
          sub: q.sub,
          emoji: p.emoji,
          owner,
          prefObj: p,
          status: 'waiting',
          variant: 'firework_rapid',
          cueLabel: `スターマイン ${idx + 1}/3`,
        })),
      };
    }

    if (patIdx === 2 && !isPractice) {
      // ツイン県花火（2つの県を Beats 4 & 6）
      const p1 = pickPref();
      const p2 = pickPref(p1.id);
      const q1 = pickPrompt(p1, stageMode);
      const q2 = pickPrompt(p2, stageMode);
      return {
        roundType: 'double',
        activeOwner: owner,
        warpRegionId,
        warpLabel,
        theme,
        takoyakiAiBeats: [],
        shisaCues: [],
        targets: [
          {
            id: `fw_tw0_${uid}`,
            launchBeat: 0,
            haiBeat: 3,
            hitBeat: 4,
            kind: 'pref',
            targetId: p1.id,
            main: q1.main,
            kana: q1.kana,
            sub: q1.sub,
            emoji: p1.emoji,
            owner,
            prefObj: p1,
            status: 'waiting',
            variant: 'firework_burst',
            cueLabel: '1発目！',
          },
          {
            id: `fw_tw1_${uid}`,
            launchBeat: 2,
            haiBeat: 5,
            hitBeat: 6,
            kind: 'pref',
            targetId: p2.id,
            main: q2.main,
            kana: q2.kana,
            sub: q2.sub,
            emoji: p2.emoji,
            owner,
            prefObj: p2,
            status: 'waiting',
            variant: 'firework_burst',
            cueLabel: '2発目！',
          },
        ],
      };
    }

    // 溜め大玉（5拍目ドカン！）
    const p = pickPref();
    const q = pickPrompt(p, stageMode);
    return {
      roundType: 'slow_curve',
      activeOwner: owner,
      warpRegionId,
      warpLabel,
      theme,
      takoyakiAiBeats: [],
      shisaCues: [],
      targets: [
        {
          id: `fw_big_${uid}`,
          launchBeat: 0,
          haiBeat: 4,
          hitBeat: 5,
          kind: 'pref',
          targetId: p.id,
          main: q.main,
          kana: q.kana,
          sub: q.sub,
          emoji: p.emoji,
          owner,
          prefObj: p,
          status: 'waiting',
          variant: 'firework_burst',
          cueLabel: '🎆 ゆっくり大玉！5拍目',
        },
      ],
    };
  }

  // =========================================================================
  // 2. 関東：ナイト球場・バッティング（ストレート / スローカーブ / 剛速球 / 2きゅう連続）
  // =========================================================================
  if (theme === 'baseball') {
    const roll = Math.random();
    if (!isPractice && stageId >= 2 && roll < 0.36) {
      const p = pickPref();
      const q = pickPrompt(p, stageMode);
      return {
        roundType: 'slow_curve',
        activeOwner: owner,
        warpRegionId,
        warpLabel,
        theme,
        takoyakiAiBeats: [],
        shisaCues: [],
        targets: [
          {
            id: `bb_curve_${uid}`,
            launchBeat: 0,
            haiBeat: 4,
            hitBeat: 5,
            kind: 'pref',
            targetId: p.id,
            main: q.main,
            kana: q.kana,
            sub: q.sub,
            emoji: p.emoji,
            owner,
            prefObj: p,
            status: 'waiting',
            variant: 'curve',
            cueLabel: '🌀 カーブ(ゆっくり)',
          },
        ],
      };
    }
    if (!isPractice && stageId >= 2 && roll < 0.7) {
      const p1 = pickPref();
      const p2 = pickPref(p1.id);
      const q1 = pickPrompt(p1, stageMode);
      const q2 = pickPrompt(p2, stageMode);
      return {
        roundType: 'double',
        activeOwner: owner,
        warpRegionId,
        warpLabel,
        theme,
        takoyakiAiBeats: [],
        shisaCues: [],
        targets: [
          {
            id: `bb_d0_${uid}`,
            launchBeat: 0,
            haiBeat: 3,
            hitBeat: 4,
            kind: 'pref',
            targetId: p1.id,
            main: q1.main,
            kana: q1.kana,
            sub: q1.sub,
            emoji: p1.emoji,
            owner,
            prefObj: p1,
            status: 'waiting',
            variant: 'normal',
            cueLabel: '1きゅう目',
          },
          {
            id: `bb_d1_${uid}`,
            launchBeat: 2,
            haiBeat: 5,
            hitBeat: 6,
            kind: 'pref',
            targetId: p2.id,
            main: q2.main,
            kana: q2.kana,
            sub: q2.sub,
            emoji: p2.emoji,
            owner,
            prefObj: p2,
            status: 'waiting',
            variant: 'normal',
            cueLabel: '2きゅう目',
          },
        ],
      };
    }
    const isFast = !isPractice && stageId >= 3 && Math.random() < 0.5;
    const p = pickPref();
    const q = pickPrompt(p, stageMode);
    return {
      roundType: isFast ? 'fast' : 'normal',
      activeOwner: owner,
      warpRegionId,
      warpLabel,
      theme,
      takoyakiAiBeats: [],
      shisaCues: [],
      targets: [
        {
          id: `bb_${uid}`,
          launchBeat: isFast ? 1.5 : 0,
          haiBeat: 3,
          hitBeat: 4,
          kind: 'pref',
          targetId: p.id,
          main: q.main,
          kana: q.kana,
          sub: q.sub,
          emoji: p.emoji,
          owner,
          prefObj: p,
          status: 'waiting',
          variant: isFast ? 'fast' : 'normal',
          cueLabel: isFast ? '⚡ 剛速球' : 'ストレート',
        },
      ],
    };
  }

  // =========================================================================
  // 3. 中部：アルプス・新幹線トンネル・リズム予測（お手本1回→トンネル長が段々短くなる！）
  // =========================================================================
  if (theme === 'shinkansen') {
    const p = pickPref();
    const q = pickPrompt(p, stageMode);

    // れんしゅう①：透けて見えるお手本（4拍目に到着するリズムと速さを目で覚える！）
    if (isPractice && roundIndex === 0) {
      const visibleRatio = 0.56;
      const launchBeat = 0;
      const hitBeat = 4;
      const tunnelEnterBeat =
        Math.round((launchBeat + (hitBeat - launchBeat) * visibleRatio) * 4) / 4;
      return {
        roundType: 'tunnel_predict',
        activeOwner: owner,
        warpRegionId,
        warpLabel,
        theme,
        takoyakiAiBeats: [],
        shisaCues: [],
        targets: [
          {
            id: `sh_demo_${uid}`,
            launchBeat,
            haiBeat: -1,
            hitBeat,
            kind: 'pref',
            targetId: p.id,
            main: q.main,
            kana: q.kana,
            sub: q.sub,
            emoji: p.emoji,
            owner,
            prefObj: p,
            status: 'waiting',
            variant: 'train_tunnel',
            tunnelVisibleRatio: visibleRatio,
            tunnelEnterBeat,
            isDemoGhost: true,
            cueLabel: '👀 お手本（透けて見えるよ！）',
          },
        ],
      };
    }

    // れんしゅう②：同じ速さ・同じトンネルで実際に予測してタッチ！
    if (isPractice) {
      const visibleRatio = 0.56;
      const launchBeat = 0;
      const hitBeat = 4;
      const tunnelEnterBeat =
        Math.round((launchBeat + (hitBeat - launchBeat) * visibleRatio) * 4) / 4;
      return {
        roundType: 'tunnel_predict',
        activeOwner: owner,
        warpRegionId,
        warpLabel,
        theme,
        takoyakiAiBeats: [],
        shisaCues: [],
        targets: [
          {
            id: `sh_prac_${uid}`,
            launchBeat,
            haiBeat: -1,
            hitBeat,
            kind: 'pref',
            targetId: p.id,
            main: q.main,
            kana: q.kana,
            sub: q.sub,
            emoji: p.emoji,
            owner,
            prefObj: p,
            status: 'waiting',
            variant: 'train_tunnel',
            tunnelVisibleRatio: visibleRatio,
            tunnelEnterBeat,
            isDemoGhost: false,
            cueLabel: '🚇 れんしゅう：4拍目到着！',
          },
        ],
      };
    }

    // 本番：ラウンド・ステージが進むごとにトンネルに入る前の見える距離が少しずつ短くなる＆速さも変化！
    const ratios = [0.54, 0.44, 0.34, 0.25];
    const ratioIdx = Math.min(
      ratios.length - 1,
      Math.floor((roundIndex + Math.max(0, stageId - 1)) / 2)
    );
    const visibleRatio = ratios[ratioIdx];

    const hitOptions =
      stageId === 1
        ? [4, 5]
        : stageId === 2
          ? [4, 4.5, 5]
          : [3.5, 4, 4.5, 5, 5.5];
    const hitBeat =
      hitOptions[(roundIndex + Math.floor(Math.random() * hitOptions.length)) % hitOptions.length];
    const launchBeat = stageId >= 3 && roundIndex % 3 === 2 ? 0.5 : 0;
    const tunnelEnterBeat =
      Math.round((launchBeat + (hitBeat - launchBeat) * visibleRatio) * 4) / 4;

    const cueLabel =
      visibleRatio <= 0.26
        ? '🚇 超短！一瞬で見抜け！'
        : visibleRatio <= 0.36
          ? '🚇 みじかめ予測！'
          : hitBeat <= 4
            ? '🚇 スピード予測！'
            : '🚇 ゆっくり長距離！';

    return {
      roundType: 'tunnel_predict',
      activeOwner: owner,
      warpRegionId,
      warpLabel,
      theme,
      takoyakiAiBeats: [],
      shisaCues: [],
      targets: [
        {
          id: `sh_tun_${uid}`,
          launchBeat,
          haiBeat: -1,
          hitBeat,
          kind: 'pref',
          targetId: p.id,
          main: q.main,
          kana: q.kana,
          sub: q.sub,
          emoji: p.emoji,
          owner,
          prefObj: p,
          status: 'waiting',
          variant: 'train_tunnel',
          tunnelVisibleRatio: visibleRatio,
          tunnelEnterBeat,
          isDemoGhost: false,
          cueLabel,
        },
      ],
    };
  }

  // =========================================================================
  // 4. 近畿：変則たこ焼きリレー（2個裏拍 / 3個タタン裏拍 / 4個W返し / 4個ノーマル）
  // =========================================================================
  if (theme === 'takoyaki') {
    const patIdx = isPractice ? roundIndex % 2 : (roundIndex + Math.floor(Math.random() * 3)) % 4;
    const p1 = pickPref();
    const q1 = pickPrompt(p1, stageMode);

    if (patIdx === 1) {
      // 2個・裏拍リレー（店員① Beat 2 → はいっ！Beat 3 → キミ② Beat 4.5）
      return {
        roundType: 'takoyaki_offbeat2',
        activeOwner: owner,
        warpRegionId,
        warpLabel,
        theme,
        takoyakiAiBeats: [2],
        shisaCues: [],
        targets: [
          {
            id: `tk_2off_${uid}`,
            launchBeat: 0,
            haiBeat: 3,
            hitBeat: 4.5,
            kind: 'pref',
            targetId: p1.id,
            main: q1.main,
            kana: q1.kana,
            sub: q1.sub,
            emoji: p1.emoji,
            owner,
            prefObj: p1,
            status: 'waiting',
            variant: 'takoyaki_relay',
            totalSlots: 2,
            cueLabel: '2個・裏拍(ン・クルッ!)',
          },
        ],
      };
    }

    if (patIdx === 2) {
      // 3個・タタン裏拍（店員① Beat 0, 店員② Beat 1.5 → はいっ！Beat 3 → キミ③ Beat 4.5）
      return {
        roundType: 'takoyaki_syncopated3',
        activeOwner: owner,
        warpRegionId,
        warpLabel,
        theme,
        takoyakiAiBeats: [0, 1.5],
        shisaCues: [],
        targets: [
          {
            id: `tk_3sync_${uid}`,
            launchBeat: 0,
            haiBeat: 3,
            hitBeat: 4.5,
            kind: 'pref',
            targetId: p1.id,
            main: q1.main,
            kana: q1.kana,
            sub: q1.sub,
            emoji: p1.emoji,
            owner,
            prefObj: p1,
            status: 'waiting',
            variant: 'takoyaki_relay',
            totalSlots: 3,
            cueLabel: '3個・タ・タン→裏拍！',
          },
        ],
      };
    }

    if (patIdx === 3 && !isPractice) {
      // 4個・W裏拍リレー（店員①② Beats 0, 1 → キミ③ Beat 4 & キミ④ Beat 4.5）
      const p2 = pickPref(p1.id);
      const q2 = pickPrompt(p2, stageMode);
      return {
        roundType: 'takoyaki_double_offbeat',
        activeOwner: owner,
        warpRegionId,
        warpLabel,
        theme,
        takoyakiAiBeats: [0, 1],
        shisaCues: [],
        targets: [
          {
            id: `tk_w0_${uid}`,
            launchBeat: 0,
            haiBeat: 3,
            hitBeat: 4,
            kind: 'pref',
            targetId: p1.id,
            main: q1.main,
            kana: q1.kana,
            sub: q1.sub,
            emoji: p1.emoji,
            owner,
            prefObj: p1,
            status: 'waiting',
            variant: 'takoyaki_relay',
            totalSlots: 4,
            cueLabel: '4個・Wクルッ①(4拍)',
          },
          {
            id: `tk_w1_${uid}`,
            launchBeat: 1.5,
            haiBeat: 3,
            hitBeat: 4.5,
            kind: 'pref',
            targetId: p2.id,
            main: q2.main,
            kana: q2.kana,
            sub: q2.sub,
            emoji: p2.emoji,
            owner,
            prefObj: p2,
            status: 'waiting',
            variant: 'takoyaki_relay',
            totalSlots: 4,
            cueLabel: '4個・Wクルッ②(4.5拍)',
          },
        ],
      };
    }

    // 4個・ノーマルリレー
    return {
      roundType: 'takoyaki_wave',
      activeOwner: owner,
      warpRegionId,
      warpLabel,
      theme,
      takoyakiAiBeats: [0, 1, 2],
      shisaCues: [],
      targets: [
        {
          id: `tk_4_${uid}`,
          launchBeat: 0,
          haiBeat: 3,
          hitBeat: 4,
          kind: 'pref',
          targetId: p1.id,
          main: q1.main,
          kana: q1.kana,
          sub: q1.sub,
          emoji: p1.emoji,
          owner,
          prefObj: p1,
          status: 'waiting',
          variant: 'takoyaki_relay',
          totalSlots: 4,
          cueLabel: '店員①②③→キミ④！',
        },
      ],
    };
  }

  // =========================================================================
  // 5. 中国：どんぶらこ・3レーン同時川ながれ仕分け（桃＋どんぶり複数混在！）
  // =========================================================================
  if (theme === 'peach') {
    const lanes = shuffleArray([0, 1, 2]);
    const patIdx = isPractice ? roundIndex % 2 : (roundIndex + Math.floor(Math.random() * 3)) % 5;

    if (patIdx === 0) {
      // 3レーン同時：1桃 + 2どんぶり（当たりレーンを見抜いてタップ！）
      const p = pickPref();
      const q = pickPrompt(p, stageMode);
      return {
        roundType: 'river_sort',
        activeOwner: owner,
        warpRegionId,
        warpLabel,
        theme,
        takoyakiAiBeats: [],
        shisaCues: [],
        targets: [
          {
            id: `rv_peach_${uid}`,
            launchBeat: 0,
            haiBeat: 3,
            hitBeat: 4,
            kind: 'pref',
            targetId: p.id,
            main: q.main,
            kana: q.kana,
            sub: q.sub,
            emoji: p.emoji,
            owner,
            prefObj: p,
            status: 'waiting',
            variant: 'normal',
            laneIndex: lanes[0],
            cueLabel: '当たり桃！',
          },
          {
            id: `rv_bowl1_${uid}`,
            launchBeat: 0,
            haiBeat: 3,
            hitBeat: 4,
            kind: 'pref',
            targetId: p.id,
            main: 'どんぶり',
            kana: 'おすな！',
            sub: 'ハズレ',
            emoji: '🥣',
            owner,
            status: 'waiting',
            variant: 'fake_bowl',
            isFake: true,
            laneIndex: lanes[1],
          },
          {
            id: `rv_bowl2_${uid}`,
            launchBeat: 0,
            haiBeat: 3,
            hitBeat: 4,
            kind: 'pref',
            targetId: p.id,
            main: 'どんぶり',
            kana: 'おすな！',
            sub: 'ハズレ',
            emoji: '🥣',
            owner,
            status: 'waiting',
            variant: 'fake_bowl',
            isFake: true,
            laneIndex: lanes[2],
          },
        ],
      };
    }

    if (patIdx === 1) {
      // フェイント「全部どんぶり！」（3レーン全部ハズレ＝押さずにスルー！）
      const p = pickPref();
      return {
        roundType: 'river_all_fake',
        activeOwner: owner,
        warpRegionId,
        warpLabel,
        theme,
        takoyakiAiBeats: [],
        shisaCues: [],
        targets: lanes.map((ln, idx) => ({
          id: `rv_allfake_${uid}_${idx}`,
          launchBeat: 0,
          haiBeat: 3,
          hitBeat: 4,
          kind: 'pref',
          targetId: p.id,
          main: 'どんぶり',
          kana: 'おすな！',
          sub: '全部ハズレ',
          emoji: '🥣',
          owner,
          status: 'waiting',
          variant: 'fake_bowl',
          isFake: true,
          laneIndex: ln,
        })),
      };
    }

    if (patIdx === 2) {
      // 時間差仕分け：先頭どんぶり(Beat 4 スルー) → 1.5拍後に本物の桃(Beat 5.5 タップ！)
      const p = pickPref();
      const q = pickPrompt(p, stageMode);
      return {
        roundType: 'river_sort',
        activeOwner: owner,
        warpRegionId,
        warpLabel,
        theme,
        takoyakiAiBeats: [],
        shisaCues: [],
        targets: [
          {
            id: `rv_stfake_${uid}`,
            launchBeat: 0,
            haiBeat: 3,
            hitBeat: 4,
            kind: 'pref',
            targetId: p.id,
            main: 'どんぶり',
            kana: 'まだおすな！',
            sub: '先頭ハズレ',
            emoji: '🥣',
            owner,
            status: 'waiting',
            variant: 'fake_bowl',
            isFake: true,
            laneIndex: lanes[0],
          },
          {
            id: `rv_streal_${uid}`,
            launchBeat: 1.5,
            haiBeat: 4.5,
            hitBeat: 5.5,
            kind: 'pref',
            targetId: p.id,
            main: q.main,
            kana: q.kana,
            sub: q.sub,
            emoji: p.emoji,
            owner,
            prefObj: p,
            status: 'waiting',
            variant: 'normal',
            laneIndex: lanes[1],
            cueLabel: '5.5拍の本物桃！',
          },
        ],
      };
    }

    if (patIdx === 3) {
      // 2桃(時間差：Beat 4 & Beat 5.5) + 1おじゃまどんぶり！
      const p1 = pickPref();
      const p2 = pickPref(p1.id);
      const q1 = pickPrompt(p1, stageMode);
      const q2 = pickPrompt(p2, stageMode);
      return {
        roundType: 'river_sort',
        activeOwner: owner,
        warpRegionId,
        warpLabel,
        theme,
        takoyakiAiBeats: [],
        shisaCues: [],
        targets: [
          {
            id: `rv_2p0_${uid}`,
            launchBeat: 0,
            haiBeat: 3,
            hitBeat: 4,
            kind: 'pref',
            targetId: p1.id,
            main: q1.main,
            kana: q1.kana,
            sub: q1.sub,
            emoji: p1.emoji,
            owner,
            prefObj: p1,
            status: 'waiting',
            variant: 'normal',
            laneIndex: lanes[0],
            cueLabel: '① 4拍桃！',
          },
          {
            id: `rv_2p_decoy_${uid}`,
            launchBeat: 0,
            haiBeat: 3,
            hitBeat: 4,
            kind: 'pref',
            targetId: p1.id,
            main: 'どんぶり',
            kana: 'おすな！',
            sub: 'おじゃま',
            emoji: '🥣',
            owner,
            status: 'waiting',
            variant: 'fake_bowl',
            isFake: true,
            laneIndex: lanes[1],
          },
          {
            id: `rv_2p1_${uid}`,
            launchBeat: 1.5,
            haiBeat: 4.5,
            hitBeat: 5.5,
            kind: 'pref',
            targetId: p2.id,
            main: q2.main,
            kana: q2.kana,
            sub: q2.sub,
            emoji: p2.emoji,
            owner,
            prefObj: p2,
            status: 'waiting',
            variant: 'normal',
            laneIndex: lanes[2],
            cueLabel: '② 5.5拍桃！',
          },
        ],
      };
    }

    // デカ桃2回わり + おじゃまどんぶり
    const p = pickPref();
    const q = pickPrompt(p, stageMode);
    return {
      roundType: 'double_peach',
      activeOwner: owner,
      warpRegionId,
      warpLabel,
      theme,
      takoyakiAiBeats: [],
      shisaCues: [],
      targets: [
        {
          id: `pc_1_${uid}`,
          launchBeat: 0,
          haiBeat: 3,
          hitBeat: 4,
          kind: 'pref',
          targetId: p.id,
          main: q.main,
          kana: q.kana,
          sub: q.sub,
          emoji: p.emoji,
          owner,
          prefObj: p,
          status: 'waiting',
          variant: 'big_peach_1',
          laneIndex: lanes[0],
          cueLabel: '① まず割る！',
        },
        {
          id: `pc_dec_${uid}`,
          launchBeat: 0,
          haiBeat: 3,
          hitBeat: 4,
          kind: 'pref',
          targetId: p.id,
          main: 'どんぶり',
          kana: 'おすな！',
          sub: 'ハズレ',
          emoji: '🥣',
          owner,
          status: 'waiting',
          variant: 'fake_bowl',
          isFake: true,
          laneIndex: lanes[2],
        },
        {
          id: `pc_2_${uid}`,
          launchBeat: 0,
          haiBeat: 5,
          hitBeat: 6,
          kind: 'pref',
          targetId: p.id,
          main: q.main,
          kana: q.kana,
          sub: q.sub,
          emoji: p.emoji,
          owner,
          prefObj: p,
          status: 'waiting',
          variant: 'big_peach_2',
          laneIndex: lanes[0],
          cueLabel: '② 中身ゲット！',
        },
      ],
    };
  }

  // =========================================================================
  // 6. 四国：さぬきうどん・5パターン手拍子コピー！（リングなし・聴いて真似！）
  // =========================================================================
  if (theme === 'udon') {
    const p = pickPref();
    const q = pickPrompt(p, stageMode);
    const maxPat = isPractice ? 2 : stageId === 1 ? 3 : UDON_PATTERNS.length;
    const patIdx = isPractice
      ? roundIndex % 2
      : (roundIndex + Math.floor(Math.random() * 2)) % maxPat;
    const pat = UDON_PATTERNS[patIdx];

    return {
      roundType: 'triplet_udon',
      activeOwner: owner,
      warpRegionId,
      warpLabel,
      theme,
      takoyakiAiBeats: [],
      shisaCues: [],
      targets: pat.beats.map((lb, idx) => ({
        id: `udon_${uid}_${idx}`,
        launchBeat: lb,
        haiBeat: 3,
        hitBeat: lb + 4,
        kind: 'pref',
        targetId: p.id,
        main: q.main,
        kana: q.kana,
        sub: q.sub,
        emoji: p.emoji,
        owner,
        prefObj: p,
        status: 'waiting',
        variant: 'udon_chop',
        cueLabel: pat.label,
      })),
    };
  }

  // =========================================================================
  // 7. 九州・沖縄：シーサーかけ声マネっこ！（聴いた言葉と同じリズムで押す！）
  // =========================================================================
  const p = pickPref();
  const q = pickPrompt(p, stageMode);
  const maxShisa = isPractice ? 2 : stageId === 1 ? 3 : SHISA_PATTERNS.length;
  const shisaIdx = isPractice
    ? roundIndex % 2
    : (roundIndex + Math.floor(Math.random() * 2)) % maxShisa;
  const sPat = SHISA_PATTERNS[shisaIdx];

  return {
    roundType: 'shisa_dance',
    activeOwner: owner,
    warpRegionId,
    warpLabel,
    theme,
    takoyakiAiBeats: [],
    shisaCues: sPat.cues,
    targets: sPat.cues.map((cue, idx) => ({
      id: `shisa_${uid}_${idx}`,
      launchBeat: cue.beat,
      haiBeat: 3,
      hitBeat: cue.beat + 4,
      kind: 'pref',
      targetId: p.id,
      main: q.main,
      kana: q.kana,
      sub: q.sub,
      emoji: p.emoji,
      owner,
      prefObj: p,
      status: 'waiting',
      variant: 'shisa_dance',
      cueLabel: sPat.label,
    })),
  };
}

function buildRoundTargets(
  regionId: RegionId,
  stageId: number,
  stageMode: 'name' | 'capital' | 'specialty' | 'mix',
  isPractice: boolean,
  playMode: PlayMode,
  roundIndex: number,
  lastAllJapanRegionId: Exclude<RegionId, 'all_japan'> | null
): BuiltRound {
  const regionInfo = REGIONS.find((r) => r.id === regionId);
  const baseTheme: MinigameTheme =
    regionInfo && regionInfo.minigameTheme !== 'medley'
      ? regionInfo.minigameTheme
      : ALL_THEMES[roundIndex % ALL_THEMES.length];

  const owner: 1 | 2 =
    playMode === 'coop_relay' || playMode === 'coop_sync'
      ? roundIndex % 2 === 0
        ? 1
        : 2
      : 1;

  // 全国制覇メドレー：地方をタッチ -> 次の出題はその地方へワープ＆その地方のミニゲーム！
  if (regionId === 'all_japan') {
    const subRegs = REGIONS.filter((r) => r.id !== 'all_japan');

    if (roundIndex % 2 === 0) {
      const candidates = lastAllJapanRegionId
        ? subRegs.filter((r) => r.id !== lastAllJapanRegionId)
        : subRegs;
      const r1 = candidates[Math.floor(Math.random() * candidates.length)];

      return {
        roundType: 'normal',
        activeOwner: owner,
        warpRegionId: null,
        warpLabel: null,
        theme: 'shinkansen',
        takoyakiAiBeats: [],
        shisaCues: [],
        targets: [
          {
            id: `r${roundIndex}_0_${Date.now()}`,
            launchBeat: 0,
            haiBeat: 3,
            hitBeat: 4,
            kind: 'region',
            targetId: r1.id,
            main: r1.shortName,
            kana: r1.kana,
            sub: 'つぎはココへ行くよ！',
            emoji: r1.emoji,
            owner,
            regionObj: r1,
            status: 'waiting',
            variant: 'train_cross',
            laneIndex: 1,
            partnerLaneIndex: 1,
            cueLabel: '全国メドレー',
          },
        ],
      };
    }

    const chosenReg =
      subRegs.find((r) => r.id === lastAllJapanRegionId) ||
      subRegs[Math.floor(Math.random() * subRegs.length)];
    const regPrefs = PREFECTURES.filter((p) => p.region === chosenReg.id);
    const warpId = chosenReg.id as Exclude<RegionId, 'all_japan'>;
    const regTheme: MinigameTheme =
      chosenReg.minigameTheme !== 'medley' ? chosenReg.minigameTheme : 'fireworks';

    return buildThemeRound(
      regTheme,
      regPrefs,
      stageId,
      stageMode,
      isPractice,
      owner,
      roundIndex,
      warpId,
      `${chosenReg.emoji} ${chosenReg.shortName}へ ワープ！`
    );
  }

  const regPrefs = PREFECTURES.filter((p) => p.region === regionId);

  const isSyncRound =
    playMode === 'coop_sync' && !isPractice && roundIndex % 2 === 1 && regPrefs.length >= 2;

  if (isSyncRound) {
    const p1 = regPrefs[Math.floor(Math.random() * regPrefs.length)];
    let p2 = regPrefs[Math.floor(Math.random() * regPrefs.length)];
    while (p2.id === p1.id) {
      p2 = regPrefs[Math.floor(Math.random() * regPrefs.length)];
    }
    const q1 = pickPrompt(p1, stageMode);
    const q2 = pickPrompt(p2, stageMode);

    return {
      roundType: 'sync',
      activeOwner: 'both',
      warpRegionId: regionId,
      warpLabel: null,
      theme: baseTheme,
      takoyakiAiBeats: [],
      shisaCues: [],
      targets: [
        {
          id: `r${roundIndex}_p1_${Date.now()}`,
          launchBeat: 0,
          haiBeat: 3,
          hitBeat: 4,
          kind: 'pref',
          targetId: p1.id,
          main: q1.main,
          kana: q1.kana,
          sub: q1.sub,
          emoji: p1.emoji,
          owner: 1,
          prefObj: p1,
          status: 'waiting',
          laneIndex: 0,
          partnerLaneIndex: 0,
        },
        {
          id: `r${roundIndex}_p2_${Date.now()}`,
          launchBeat: 0,
          haiBeat: 3,
          hitBeat: 4,
          kind: 'pref',
          targetId: p2.id,
          main: q2.main,
          kana: q2.kana,
          sub: q2.sub,
          emoji: p2.emoji,
          owner: 2,
          prefObj: p2,
          status: 'waiting',
          laneIndex: 2,
          partnerLaneIndex: 2,
        },
      ],
    };
  }

  return buildThemeRound(
    baseTheme,
    regPrefs,
    stageId,
    stageMode,
    isPractice,
    owner,
    roundIndex,
    regionId,
    null
  );
}

function spawnFloatingPopup(x: number, y: number, text: string, color: string) {
  const div = document.createElement('div');
  div.className = 'floating-judge text-base sm:text-lg';
  div.style.left = `${x}px`;
  div.style.top = `${y}px`;
  div.style.color = color;
  div.textContent = text;
  document.body.appendChild(div);
  window.setTimeout(() => div.remove(), 700);

  const ring = document.createElement('div');
  ring.className = 'tap-ripple';
  ring.style.left = `${x}px`;
  ring.style.top = `${y}px`;
  ring.style.color = color;
  document.body.appendChild(ring);
  window.setTimeout(() => ring.remove(), 440);
}

export const PlayScreen: React.FC<PlayScreenProps> = ({
  regionId,
  stageId,
  playMode,
  speedMode,
  muted,
  onToggleMute,
  onQuit,
  onFinish,
}) => {
  const region = REGIONS.find((r) => r.id === regionId) || REGIONS[1];
  const stage = STAGES.find((s) => s.id === stageId) || STAGES[0];
  const song = SONGS[regionId];

  const speedMult = speedMode === 'slow' ? 0.85 : speedMode === 'fast' ? 1.14 : 1;
  const bpm = Math.round((song.baseBpm + stage.bpmOffset) * speedMult);

  const initialTheme: MinigameTheme =
    region.minigameTheme !== 'medley' ? region.minigameTheme : 'shinkansen';

  const [phase, setPhase] = useState<EnginePhase>('intro');
  const [isPractice, setIsPractice] = useState(true);
  const [roundIndex, setRoundIndex] = useState(0);
  const [roundType, setRoundType] = useState<RoundType>('normal');
  const [activeOwner, setActiveOwner] = useState<1 | 2 | 'both'>(1);
  const [activeTheme, setActiveTheme] = useState<MinigameTheme>(initialTheme);
  const [targets, setTargets] = useState<PitchTarget[]>([]);
  const [haiFlashNonce, setHaiFlashNonce] = useState(0);
  const [beatTick, setBeatTick] = useState(0);
  const [activeBeat, setActiveBeat] = useState(-1);
  const [relBarState, setRelBarState] = useState(0);
  const [exactBeatState, setExactBeatState] = useState(0);
  const [takoyakiAiFlips, setTakoyakiAiFlips] = useState(0);
  const [shisaPoseStep, setShisaPoseStep] = useState(0);
  const [shisaWord, setShisaWord] = useState('');
  const [shisaCues, setShisaCues] = useState<ShisaCueStep[]>([]);

  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [groovePct, setGroovePct] = useState(30);
  const [feverTaps, setFeverTaps] = useState(0);

  const [zoomRegionId, setZoomRegionId] = useState<Exclude<RegionId, 'all_japan'> | null>(null);
  const [warpLabel, setWarpLabel] = useState<string | null>(null);
  const [guideTileId, setGuideTileId] = useState<string | null>(null);
  const [flashMap, setFlashMap] = useState<Record<string, TileFlash['kind']>>({});
  const [mood, setMood] = useState<CharacterMood>({
    state: 'idle',
    label: 'リズムにのろう！',
    timestamp: 0,
  });

  const totalRounds =
    regionId === 'all_japan' ? Math.max(6, stage.rounds + (stage.rounds % 2)) : stage.rounds;

  const stateRef = useRef<MutableEngineState>({
    active: true,
    phase: 'intro',
    isPractice: true,
    roundIndex: 0,
    totalRounds,
    roundType: 'normal',
    activeOwner: 1,
    activeTheme: initialTheme,
    warpRegionId: null,
    targets: [],
    takoyakiAiBeats: [],
    shisaCues: [],
    score: 0,
    combo: 0,
    maxCombo: 0,
    totalNotes: 0,
    hitNotes: 0,
    groovePct: 30,
    feverTaps: 0,
    missedMap: new Map(),
    clearedSet: new Set(),
    cycleBaseBar: 2,
    skipRequested: false,
    feverBars: stage.id === 4 ? 2 : stage.id === 3 ? 1 : 0,
    inFeverFinale: false,
    feverEndBar: 0,
    quarterMs: Math.round(60000 / bpm),
    roundEvaluated: false,
    lastAllJapanRegionId: null,
  });

  const finishCalledRef = useRef(false);

  const triggerGuideFlash = (tileId: string, durationMs: number) => {
    setGuideTileId(tileId);
    window.setTimeout(() => {
      setGuideTileId((prev) => (prev === tileId ? null : prev));
    }, durationMs);
  };

  const triggerTileFlash = (tileId: string, kind: TileFlash['kind']) => {
    setFlashMap((prev) => ({ ...prev, [tileId]: kind }));
    window.setTimeout(() => {
      setFlashMap((prev) => {
        const next = { ...prev };
        delete next[tileId];
        return next;
      });
    }, 240);
  };

  const completeGame = () => {
    if (finishCalledRef.current) return;
    finishCalledRef.current = true;
    const st = stateRef.current;
    st.active = false;
    musicEngine.stop();

    const accuracy =
      st.totalNotes > 0 ? Math.min(100, Math.round((st.hitNotes / st.totalNotes) * 100)) : 100;
    const stars = accuracy >= 85 ? 3 : accuracy >= 60 ? 2 : 1;

    musicEngine.playStageClearFanfare(stars);

    onFinish({
      regionId,
      stageId,
      playMode,
      score: st.score,
      accuracy,
      maxCombo: st.maxCombo,
      stars,
      missedPrefs: Array.from(st.missedMap.values()),
      clearedPrefIds: Array.from(st.clearedSet),
    });
  };

  useEffect(() => {
    const st = stateRef.current;
    st.active = true;
    finishCalledRef.current = false;

    const prepareRound = (practiceFlag: boolean, nextIdx: number) => {
      const built = buildRoundTargets(
        regionId,
        stageId,
        stage.mode,
        practiceFlag,
        playMode,
        nextIdx,
        st.lastAllJapanRegionId
      );
      if (regionId === 'all_japan' && nextIdx % 2 === 0 && built.targets[0]?.kind === 'region') {
        st.lastAllJapanRegionId = built.targets[0].targetId as Exclude<RegionId, 'all_japan'>;
      }
      st.targets = built.targets;
      st.roundType = built.roundType;
      st.activeOwner = built.activeOwner;
      st.warpRegionId = built.warpRegionId;
      st.activeTheme = built.theme;
      st.takoyakiAiBeats = built.takoyakiAiBeats;
      st.shisaCues = built.shisaCues;
      st.roundEvaluated = false;

      setTargets(built.targets);
      setRoundType(built.roundType);
      setActiveOwner(built.activeOwner);
      setActiveTheme(built.theme);
      setZoomRegionId(built.warpRegionId);
      setWarpLabel(built.warpLabel);
      setTakoyakiAiFlips(0);
      setShisaPoseStep(0);
      setShisaWord(built.shisaCues[0]?.syllable ?? '');
      setShisaCues(built.shisaCues);

      let nextSection: SongSectionName = 'verse';
      if (!practiceFlag) {
        if (nextIdx >= st.totalRounds - 1) nextSection = 'finale';
        else if (nextIdx >= Math.floor(st.totalRounds / 2)) nextSection = 'chorus';
        else nextSection = 'verse';
      }
      musicEngine.setSection(nextSection);
    };

    const handleStep = (ev: StepEventInfo) => {
      if (!st.active) return;
      const { step16, beat, isQuarter, barIndex, perfTime } = ev;

      if (isQuarter) {
        setBeatTick((t) => t + 1);
        setActiveBeat(beat);
      }

      if (barIndex < 2) {
        if (barIndex === 0 && step16 === 0) {
          st.phase = 'intro';
          setPhase('intro');
          musicEngine.setSection('intro');
        }
        if (barIndex === 1 && step16 === 8) {
          musicEngine.playSenoCue();
        }
        return;
      }

      if (st.inFeverFinale) {
        if (barIndex >= st.feverEndBar) {
          completeGame();
          return;
        }
        return;
      }

      if (st.skipRequested && step16 === 0) {
        st.skipRequested = false;
        st.isPractice = false;
        st.roundIndex = 0;
        st.cycleBaseBar = barIndex;
        setIsPractice(false);
        setRoundIndex(0);
        prepareRound(false, 0);
      }

      const relBar = (barIndex - st.cycleBaseBar) % 2;
      const absBeatInCycle = relBar * 4 + step16 / 4;
      if (step16 === 0) {
        setRelBarState(relBar);
      }
      if (step16 % 2 === 0) {
        setExactBeatState(absBeatInCycle);
      }

      // =====================================================================
      // 厳格な拍ウインドウ判定：目標の拍(+0.72拍)を過ぎたら即座に確定！
      // （見送り成功 or ミス）
      // =====================================================================
      if (st.phase === 'play' && st.targets.length > 0) {
        const now = performance.now();
        let changed = false;
        let missedAny = false;
        let dodgedFakeCount = 0;

        let demoCompleted = false;

        const checked = st.targets.map((t) => {
          if (
            t.status === 'flying' &&
            t.isDemoGhost &&
            t.hitPerfTime !== undefined &&
            now >= t.hitPerfTime + st.quarterMs * 0.12
          ) {
            changed = true;
            demoCompleted = true;
            return { ...t, status: 'perfect' as const };
          }
          if (
            t.status === 'flying' &&
            t.hitPerfTime !== undefined &&
            now > t.hitPerfTime + st.quarterMs * 0.72
          ) {
            changed = true;
            if (t.isFake) {
              dodgedFakeCount += 1;
              return { ...t, status: 'perfect' as const };
            }
            missedAny = true;
            if (!st.isPractice && t.prefObj) {
              st.missedMap.set(t.prefObj.id, t.prefObj);
            }
            return { ...t, status: 'miss' as const };
          }
          return t;
        });

        const firstPeachMissed = checked.some(
          (t) => t.variant === 'big_peach_1' && t.status === 'miss'
        );
        const finalChecked = firstPeachMissed
          ? checked.map((t) =>
              t.variant === 'big_peach_2' && t.status === 'waiting'
                ? { ...t, status: 'miss' as const }
                : t
            )
          : checked;

        if (changed) {
          st.targets = finalChecked;
          setTargets(finalChecked);

          if (demoCompleted && !missedAny) {
            musicEngine.playMinigameHit('shinkansen', 'perfect', 0);
            setMood({
              state: 'happy',
              label: 'ここで駅に到着！つぎは隠れるよ！',
              timestamp: Date.now(),
            });
          }

          if (dodgedFakeCount > 0 && !missedAny) {
            // 全フェイク見送りラウンドや時間差どんぶり見送りの場合のみ加点（同時レーンで本物桃があった場合は1回だけ）
            const hadRealOnSameBeat = finalChecked.some((t) => !t.isFake);
            if (!hadRealOnSameBeat || st.roundType === 'river_sort') {
              musicEngine.playDodgeSuccess();
              if (!hadRealOnSameBeat) {
                setMood({
                  state: 'happy',
                  label:
                    st.activeTheme === 'shinkansen'
                      ? 'ナイス見送り！'
                      : '全部スルー大成功！',
                  timestamp: Date.now(),
                });
                if (!st.isPractice) {
                  st.hitNotes += 1;
                  st.combo += 1;
                  st.maxCombo = Math.max(st.maxCombo, st.combo);
                  st.score += 140 + st.combo * 12;
                  st.groovePct = Math.min(100, st.groovePct + 11);
                  setScore(st.score);
                  setCombo(st.combo);
                  setGroovePct(st.groovePct);
                }
              }
            }
          }

          if (missedAny) {
            musicEngine.playMinigameHit(st.activeTheme, 'miss');
            if (!st.isPractice) {
              st.combo = 0;
              st.groovePct = Math.max(10, st.groovePct - 8);
              setCombo(0);
              setGroovePct(st.groovePct);
            }
            setMood({
              state: 'oops',
              label: 'おしい！拍をすぎた！',
              timestamp: Date.now(),
            });
          }
        }
      }

      if (relBar === 0) {
        if (step16 === 0) {
          if (st.targets.length === 0) {
            prepareRound(st.isPractice, st.roundIndex);
          }
          st.phase = 'play';
          setPhase('play');
        }

        // 近畿・たこ焼き：設定されたビート配列に合わせてAI店員がひっくり返す
        if (st.activeTheme === 'takoyaki' && step16 % 2 === 0) {
          const aiIdx = st.takoyakiAiBeats.findIndex(
            (b) => Math.abs(b - absBeatInCycle) < 0.01
          );
          if (aiIdx >= 0) {
            setTakoyakiAiFlips(aiIdx + 1);
            musicEngine.playTakoyakiAiFlip(aiIdx);
          }
        }

        // 九州・沖縄・シーサー：言葉とリズムのパターンごとに発音＆ポーズ！
        if (st.activeTheme === 'coconut' && step16 % 2 === 0) {
          const cueIdx = st.shisaCues.findIndex(
            (c) => Math.abs(c.beat - absBeatInCycle) < 0.01
          );
          if (cueIdx >= 0) {
            const cue = st.shisaCues[cueIdx];
            setShisaPoseStep(cueIdx);
            setShisaWord(cue.syllable);
            musicEngine.playShisaSyllableCue(cue.syllable, cueIdx);
          }
        }

        // 四国・うどん：大将のリズムお手本（8分音符対応）
        if (st.activeTheme === 'udon' && step16 % 2 === 0) {
          const udonIdx = st.targets.findIndex(
            (t) => Math.abs(t.launchBeat - absBeatInCycle) < 0.01
          );
          if (udonIdx >= 0) {
            musicEngine.playUdonChefCue(udonIdx, st.targets.length);
          }
        }

        // 8分音符刻みでターゲットを発射
        if (step16 % 2 === 0) {
          let launchedAny = false;
          const updated = st.targets.map((t) => {
            if (t.variant === 'big_peach_2') return t;

            if (t.status === 'waiting' && Math.abs(t.launchBeat - absBeatInCycle) < 0.01) {
              launchedAny = true;
              const hitTime = perfTime + (t.hitBeat - t.launchBeat) * st.quarterMs;
              if (
                st.activeTheme !== 'takoyaki' &&
                st.activeTheme !== 'coconut' &&
                st.activeTheme !== 'udon'
              ) {
                musicEngine.playMinigameLaunch(st.activeTheme, t.variant ?? 'normal');
              }
              if ((st.isPractice || st.roundType === 'sync') && !t.isFake) {
                triggerGuideFlash(
                  t.targetId,
                  Math.max(400, (t.hitBeat - t.launchBeat + 0.7) * st.quarterMs)
                );
              }
              return {
                ...t,
                status: 'flying' as const,
                launchPerfTime: perfTime,
                hitPerfTime: hitTime,
              };
            }
            return t;
          });
          if (launchedAny) {
            st.targets = updated;
            setTargets(updated);
          }
        }
      }

      // 新幹線トンネル突入効果音（16分音符刻みの tunnelEnterBeat に合わせて再生）
      if (st.activeTheme === 'shinkansen') {
        const entering = st.targets.some(
          (t) =>
            t.variant === 'train_tunnel' &&
            t.tunnelEnterBeat !== undefined &&
            Math.abs(t.tunnelEnterBeat - absBeatInCycle) < 0.02
        );
        if (entering) {
          musicEngine.playTunnelEnter();
        }
      }

      // 「はいっ！」かけ声（Bar 0 でも Bar 1 でも haiBeat に合わせて鳴らす）
      if (step16 % 2 === 0) {
        const hasHaiNow = st.targets.some(
          (t) =>
            Math.abs(t.haiBeat - absBeatInCycle) < 0.01 &&
            (t.status === 'waiting' || t.status === 'flying')
        );
        if (hasHaiNow) {
          musicEngine.playHaiCue();
          setHaiFlashNonce((n) => n + 1);
        }
      }

      if (relBar === 1) {
        if (
          step16 === 8 &&
          !st.isPractice &&
          st.roundIndex + 1 >= st.totalRounds &&
          st.feverBars > 0
        ) {
          musicEngine.playSenoCue();
        }

        // ラウンド末の集計（フェイクは加算しない、全フェイク見送りラウンドは1ノート扱い）
        if (step16 === 14 && !st.roundEvaluated) {
          st.roundEvaluated = true;
          if (!st.isPractice) {
            const realCount = st.targets.filter((t) => !t.isFake).length;
            st.totalNotes += realCount > 0 ? realCount : 1;
          }
        }

        if (step16 === 15) {
          if (st.isPractice) {
            const nextPIdx = st.roundIndex + 1;
            if (nextPIdx >= 2) {
              st.isPractice = false;
              st.roundIndex = 0;
              setIsPractice(false);
              setRoundIndex(0);
              prepareRound(false, 0);
            } else {
              st.roundIndex = nextPIdx;
              setRoundIndex(nextPIdx);
              prepareRound(true, nextPIdx);
            }
          } else {
            const nextIdx = st.roundIndex + 1;
            if (nextIdx >= st.totalRounds) {
              if (st.feverBars > 0) {
                st.inFeverFinale = true;
                st.phase = 'fever';
                st.feverEndBar = barIndex + st.feverBars + 1;
                setPhase('fever');
                setWarpLabel(null);
                if (regionId === 'all_japan') {
                  setZoomRegionId(null);
                }
                musicEngine.setSection('finale');
                musicEngine.playCheerCue();
                setMood({
                  state: 'fever',
                  label: 'フィーバー連打!!',
                  timestamp: Date.now(),
                });
              } else {
                completeGame();
              }
            } else {
              st.roundIndex = nextIdx;
              setRoundIndex(nextIdx);
              prepareRound(false, nextIdx);
            }
          }
        }
      }
    };

    musicEngine.startSong(song, bpm, stageId, 'intro', handleStep);

    return () => {
      st.active = false;
      musicEngine.stop();
    };
  }, [regionId, stageId, playMode, speedMode]);

  const handleTileTap = (
    tileId: string,
    kind: 'region' | 'pref',
    clientX: number,
    clientY: number
  ) => {
    const st = stateRef.current;
    if (!st.active) return;

    if (st.phase === 'fever') {
      st.feverTaps += 1;
      st.score += 50;
      setFeverTaps(st.feverTaps);
      setScore(st.score);
      musicEngine.playFeverTap(st.feverTaps);
      triggerTileFlash(tileId, 'perfect');
      const pref = PREFECTURES.find((p) => p.id === tileId);
      const reg = REGIONS.find((r) => r.id === tileId);
      const em = pref?.emoji || reg?.emoji || '✨';
      spawnFloatingPopup(clientX, clientY, `${em} +50!`, '#EA580C');
      return;
    }

    if (st.phase !== 'play') return;

    const flyingList = st.targets.filter((t) => t.status === 'flying');
    if (flyingList.length === 0) return;

    const now = performance.now();

    // 1. まず「本物の当たりターゲット」のうち今の拍に近く一致するものを優先探査
    const realFlying = flyingList.filter((t) => !t.isFake);
    let matchedTarget: PitchTarget | undefined;
    if (st.roundType === 'sync') {
      matchedTarget = realFlying.find((t) => t.targetId === tileId && t.kind === kind);
    } else {
      matchedTarget = realFlying.find((t) => {
        if (t.targetId !== tileId || t.kind !== kind) return false;
        const hTime = t.hitPerfTime ?? now;
        return now >= hTime - st.quarterMs * 1.15;
      });
      if (!matchedTarget) {
        matchedTarget = realFlying.find((t) => t.targetId === tileId && t.kind === kind);
      }
    }

    // 2. 本物の当たりが無い（または今はフェイクだけ飛んでいる）ときのフェイク押下ミス判定
    if (!matchedTarget) {
      const fakeInWindow = flyingList.find((t) => {
        if (!t.isFake) return false;
        const hTime = t.hitPerfTime ?? now;
        return Math.abs(now - hTime) <= st.quarterMs * 0.95;
      });

      if (fakeInWindow) {
        const updated = st.targets.map((t) =>
          t.isFake && Math.abs(t.hitBeat - fakeInWindow.hitBeat) < 0.5
            ? { ...t, status: 'miss' as const }
            : t
        );
        st.targets = updated;
        setTargets(updated);
        musicEngine.playMinigameHit(st.activeTheme, 'miss');
        triggerTileFlash(tileId, 'miss');
        spawnFloatingPopup(
          clientX,
          clientY,
          st.activeTheme === 'shinkansen' ? '🚅 はなれてるよ！' : '🥣 おしちゃダメ〜！',
          '#EF4444'
        );
        setMood({
          state: 'oops',
          label:
            st.activeTheme === 'shinkansen'
              ? '1・3番線はスルー！'
              : 'どんぶりはスルー！',
          timestamp: Date.now(),
        });
        if (!st.isPractice) {
          st.combo = 0;
          st.groovePct = Math.max(10, st.groovePct - 7);
          setCombo(0);
          setGroovePct(st.groovePct);
        }
        return;
      }

      musicEngine.playMinigameHit(st.activeTheme, 'miss');
      triggerTileFlash(tileId, 'miss');
      spawnFloatingPopup(clientX, clientY, 'ちがうよ〜', '#EF4444');
      setMood({ state: 'oops', label: 'あわてずに！', timestamp: Date.now() });
      if (!st.isPractice) {
        st.combo = 0;
        st.groovePct = Math.max(10, st.groovePct - 5);
        setCombo(0);
        setGroovePct(st.groovePct);
      }
      return;
    }

    // 3. 厳格なタイミング判定
    const hitTime = matchedTarget.hitPerfTime ?? now;
    const diff = Math.abs(now - hitTime);
    if (now < hitTime - st.quarterMs * 1.1) {
      spawnFloatingPopup(clientX, clientY, 'まだはやいよ！', '#F59E0B');
      return;
    }
    if (now > hitTime + st.quarterMs * 0.78) {
      const updated = st.targets.map((t) =>
        t.id === matchedTarget!.id ? { ...t, status: 'miss' as const } : t
      );
      st.targets = updated;
      setTargets(updated);
      musicEngine.playMinigameHit(st.activeTheme, 'miss');
      triggerTileFlash(tileId, 'miss');
      spawnFloatingPopup(clientX, clientY, 'おそかった！', '#EF4444');
      if (!st.isPractice) {
        st.combo = 0;
        setCombo(0);
        if (matchedTarget.prefObj) st.missedMap.set(matchedTarget.prefObj.id, matchedTarget.prefObj);
      }
      return;
    }

    const perfectWindow = st.quarterMs * 0.48;
    const isPerfect = diff <= perfectWindow;
    const judgeKind = isPerfect ? 'perfect' : 'good';

    let updatedTargets = st.targets.map((t) => {
      if (t.id === matchedTarget!.id) {
        return { ...t, status: judgeKind as PitchTarget['status'] };
      }
      // 同じ拍に同時並行で流れていたおじゃまどんぶりは「見抜き成功」として解決
      if (t.isFake && Math.abs(t.hitBeat - matchedTarget!.hitBeat) < 0.5) {
        return { ...t, status: 'perfect' as const };
      }
      return t;
    });

    if (matchedTarget.variant === 'big_peach_1') {
      const baseLaunch = matchedTarget.launchPerfTime ?? now;
      const hit6Perf = baseLaunch + 6 * st.quarterMs;
      updatedTargets = updatedTargets.map((t) =>
        t.variant === 'big_peach_2'
          ? {
              ...t,
              status: 'flying' as const,
              launchPerfTime: now,
              hitPerfTime: Math.max(now + st.quarterMs * 0.6, hit6Perf),
            }
          : t
      );
    }

    st.targets = updatedTargets;
    setTargets(updatedTargets);

    triggerTileFlash(tileId, judgeKind);
    const allRealHitNow = updatedTargets
      .filter((t) => !t.isFake)
      .every((t) => t.status === 'perfect' || t.status === 'good');

    if (st.roundType === 'sync' && allRealHitNow) {
      musicEngine.playSyncSuccess();
      spawnFloatingPopup(
        clientX,
        clientY,
        `${matchedTarget.emoji} ナイスシンクロ!!`,
        '#16A34A'
      );
      setMood({ state: 'happy', label: 'シンクロ大成功！', timestamp: Date.now() });
    } else if (matchedTarget.variant === 'big_peach_1') {
      musicEngine.playPeachCrack();
      spawnFloatingPopup(clientX, clientY, '🍑 パキッ！もう1回！', '#DB2777');
      setMood({ state: 'happy', label: 'もう1回タッチ！', timestamp: Date.now() });
    } else {
      musicEngine.playMinigameHit(st.activeTheme, judgeKind, st.combo);
      spawnFloatingPopup(
        clientX,
        clientY,
        `${matchedTarget.emoji} ${isPerfect ? 'PERFECT!' : 'GOOD!'}`,
        isPerfect ? '#16A34A' : '#0284C7'
      );
      setMood({
        state: 'happy',
        label: isPerfect ? 'サイコー！' : 'ナイス！',
        timestamp: Date.now(),
      });
    }

    if (matchedTarget.kind === 'pref') {
      st.clearedSet.add(matchedTarget.targetId);
    }

    if (!st.isPractice) {
      st.hitNotes += 1;
      st.combo += 1;
      st.maxCombo = Math.max(st.maxCombo, st.combo);
      const syncMult = st.roundType === 'sync' && allRealHitNow ? 2 : 1;
      st.score += ((isPerfect ? 160 : 110) + st.combo * 14) * syncMult;
      st.groovePct = Math.min(100, st.groovePct + (isPerfect ? 13 : 8));
      setScore(st.score);
      setCombo(st.combo);
      setGroovePct(st.groovePct);
    }
  };

  const handleSkipPractice = () => {
    if (!isPractice) return;
    musicEngine.playUiTap();
    stateRef.current.skipRequested = true;
  };

  const isFeverBg = phase === 'fever' || groovePct >= 80;
  const syncGuides =
    roundType === 'sync' && phase === 'play'
      ? targets
          .filter((t) => t.status === 'flying')
          .map((t) => ({ tileId: t.targetId, owner: t.owner }))
      : [];

  const instructionText = (() => {
    if (phase === 'intro') return '曲のノリにあわせて準備しよう！';
    if (phase === 'fever') return 'フィーバー連打！地図のどこでもタップ！';
    if (roundType === 'sync') return 'ふたりで 青(1P) と 赤(2P) を同時タッチ！';
    if (roundType === 'firework_two_step') return '2拍目で点火→4拍目で開花！2回タッチ！';
    if (roundType === 'firework_starmine') return '「はいっ！」のあと タ・タ・タン！と3連発！';
    if (targets.some((t) => t.isDemoGhost)) {
      return 'まずはお手本！新幹線のスピードと駅につくタイミングを見よう！';
    }
    if (roundType === 'tunnel_predict') {
      return 'トンネルに入る前の速さから、駅に着くタイミングを予測してタッチ！';
    }
    if (roundType === 'takoyaki_offbeat2') return '2個リレー！店員のあと「ン・クルッ！」と裏拍でタッチ！';
    if (roundType === 'takoyaki_syncopated3') return '3個リレー！「タ・タン」のあと裏拍でタッチ！';
    if (roundType === 'takoyaki_double_offbeat') return '4個Wリレー！右の2つを順番にクルッ！';
    if (roundType === 'takoyaki_wave') return '店員①②③のあと、右端が自分の番でクルッ！';
    if (roundType === 'river_sort') return '流れてくる中から「桃🍑」の県だけタッチ！🥣はスルー！';
    if (roundType === 'river_all_fake') return '全部どんぶり(🥣)なら押さずにスルー！';
    if (roundType === 'slow_curve') return '1拍おそい！「はいっ！」が来てからタッチ！';
    if (roundType === 'double_peach') return 'デカ桃！同じ県を2回タッチ！（どんぶりはスルー）';
    if (roundType === 'triplet_udon') return '大将のリズムを聴いて、同じリズムでコピー！';
    if (roundType === 'shisa_dance') return 'シーサーのかけ声のあと「はいっ！」で同じリズムをマネして押そう！';
    if (roundType === 'double') return '2れん続！タイミングよく順番にタッチ！';
    if (roundType === 'fast') return 'はやだま！すぐ「はいっ！」でタッチ！';
    return '「はいっ！」の次の拍で下の地図をタッチ！';
  })();

  const progressPct = isPractice
    ? 8
    : phase === 'fever'
      ? 96
      : Math.round((roundIndex / totalRounds) * 100);

  return (
    <div
      className={`min-h-screen w-full max-w-5xl mx-auto px-3 sm:px-5 py-2.5 flex flex-col gap-2.5 transition-colors duration-300 ${
        isFeverBg ? 'bg-gradient-to-b from-[#FEF9C3]/70 to-transparent' : ''
      }`}
    >
      <header className="toy-card px-3 sm:px-4 py-2 flex items-center justify-between gap-2 bg-white">
        <button
          type="button"
          onClick={() => {
            musicEngine.stop();
            onQuit();
          }}
          className="toy-btn px-2.5 py-1.5 rounded-xl bg-slate-100 text-xs font-black text-[#1E293B] flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>もどる</span>
        </button>

        <div className="text-center min-w-0">
          <div className="text-xs sm:text-sm font-black text-[#1E293B] truncate">
            {region.emoji} {region.shortName} · {stage.title}
          </div>
          <div className="text-[11px] font-bold text-slate-600 tabular-nums truncate">
            {isPractice
              ? 'れんしゅう（ガイドつき）'
              : phase === 'fever'
                ? 'フィーバーボーナス！'
                : `ほんばん ${roundIndex + 1} / ${totalRounds} · ♪ ${song.title} (BPM ${bpm})`}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            className={`p-2 rounded-xl border-2 border-[#1E293B] ${
              !muted ? 'bg-white text-[#1E293B]' : 'bg-rose-100 text-rose-700'
            }`}
            aria-label="ミュート切り替え"
            title="ミュート切り替え"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <div className="text-right pl-1">
            <div className="text-[10px] font-bold text-slate-500">スコア</div>
            <div className="text-base sm:text-lg font-black text-[#EA580C] leading-none tabular-nums">
              {score}
            </div>
          </div>
        </div>
      </header>

      <section className="toy-card px-3 sm:px-4 py-2 bg-[#1E293B] text-white flex items-center justify-between gap-3">
        <div className="shrink-0 scale-90 origin-left -my-1.5">
          <BeatCharacter
            beatTick={beatTick}
            mood={mood}
            playMode={playMode}
            activeOwner={activeOwner}
            isFever={isFeverBg}
          />
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs font-black">
            <span className="text-[#FDE047] truncate">{mood.label}</span>
            <span className="tabular-nums text-white shrink-0">{combo} コンボ</span>
          </div>
          <div className="grid grid-cols-12 gap-2 items-center">
            <div className="col-span-7 h-3 rounded-full bg-slate-700 border border-white/25 overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  isFeverBg
                    ? 'bg-gradient-to-r from-[#FACC15] via-[#FB7185] to-[#38BDF8]'
                    : 'bg-[#22C55E]'
                }`}
                style={{ width: `${groovePct}%` }}
              />
            </div>
            <div className="col-span-5 h-3 rounded-full bg-slate-700 border border-white/20 overflow-hidden">
              <div
                className="h-full bg-[#38BDF8] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {isPractice && (
          <button
            type="button"
            onClick={handleSkipPractice}
            className="toy-btn px-3 py-1.5 rounded-xl bg-[#FACC15] text-[#1E293B] text-xs font-black flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <span>本番へ</span>
            <FastForward className="w-3.5 h-3.5" />
          </button>
        )}
      </section>

      <div className="flex flex-col gap-2.5 flex-1">
        <MinigameStage
          theme={activeTheme}
          targets={targets}
          phase={phase}
          roundType={roundType}
          haiFlashNonce={haiFlashNonce}
          activeOwner={activeOwner}
          playMode={playMode}
          beatTick={beatTick}
          activeBeat={activeBeat}
          relBar={relBarState}
          exactBeat={exactBeatState}
          takoyakiAiFlips={takoyakiAiFlips}
          shisaPoseStep={shisaPoseStep}
          shisaWord={shisaWord}
          shisaCues={shisaCues}
          feverTaps={feverTaps}
          instructionText={instructionText}
        />

        <section className="toy-card p-2 sm:p-2.5 bg-[#BAE6FD] flex-1 flex flex-col min-h-[300px] sm:min-h-[380px]">
          <div className="flex items-center justify-between px-1.5 mb-1">
            <span className="text-xs font-black text-[#0C4A6E]">
              {regionId === 'all_japan' && !zoomRegionId
                ? '日本ぜんたいの地図（地方をタッチ！）'
                : '本物の日本地図（都道府県をタッチ！）'}
            </span>
            <span className="text-xs font-black text-[#0369A1] tabular-nums">
              {playMode === 'coop_sync'
                ? 'ふたり協力モード'
                : playMode === 'coop_relay'
                  ? 'バトン交代モード'
                  : '1人プレイ'}
            </span>
          </div>

          <div className="flex-1 min-h-[260px] sm:min-h-[340px]">
            <JapanMapBoard
              selectedRegionId={regionId}
              zoomRegionId={zoomRegionId}
              guideTileId={guideTileId}
              syncGuides={syncGuides}
              flashMap={flashMap}
              isPractice={isPractice}
              isFever={isFeverBg}
              beatPulseKey={beatTick}
              warpLabel={warpLabel}
              onTileTap={handleTileTap}
            />
          </div>
        </section>
      </div>
    </div>
  );
};
