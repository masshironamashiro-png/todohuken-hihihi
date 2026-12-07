import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, FastForward, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { musicEngine, StepEventInfo } from '../audio/MusicEngine';
import { PREFECTURES, REGIONS, STAGES } from '../data/prefectures';
import { SONGS } from '../data/songs';
import {
  CallItem,
  CharacterMood,
  PlayMode,
  Prefecture,
  RegionId,
  RoundType,
  SongSectionName,
  SpeedMode,
} from '../types/game';
import { BeatCharacter } from './BeatCharacter';
import { JapanMapBoard, TileFlash } from './JapanMapBoard';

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
  voiceEnabled: boolean;
  onToggleMute: () => void;
  onToggleVoice: () => void;
  onQuit: () => void;
  onFinish: (summary: GameResultSummary) => void;
}

type CyclePhase = 'intro' | 'call' | 'hai_gap' | 'response' | 'rest' | 'fever';

interface BuiltRound {
  pattern: CallItem[];
  roundType: RoundType;
  activeOwner: 1 | 2 | 'both';
  warpRegionId: Exclude<RegionId, 'all_japan'> | null;
  warpLabel: string | null;
}

interface MutableEngineState {
  active: boolean;
  phase: CyclePhase;
  isPractice: boolean;
  roundIndex: number;
  totalRounds: number;
  roundType: RoundType;
  activeOwner: 1 | 2 | 'both';
  warpRegionId: Exclude<RegionId, 'all_japan'> | null;
  pattern: CallItem[];
  hits: boolean[];
  responseStartPerf: number;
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
}

function pickPrompt(pref: Prefecture, mode: 'name' | 'capital' | 'specialty' | 'mix') {
  let m = mode;
  if (m === 'mix') {
    const list: ('name' | 'capital' | 'specialty')[] = ['name', 'capital', 'specialty'];
    m = list[Math.floor(Math.random() * list.length)];
  }
  if (m === 'name') {
    return {
      main: pref.name,
      kana: pref.kana,
      sub: 'けんの名前',
      speech: pref.kana,
    };
  }
  if (m === 'capital') {
    return {
      main: pref.capital,
      kana: pref.capitalKana,
      sub: '県庁所在地',
      speech: pref.capitalKana,
    };
  }
  return {
    main: pref.specialty,
    kana: pref.specialtyKana,
    sub: '名産・名所',
    speech: pref.specialtyKana,
  };
}

const QUARTER_PATTERNS: number[][] = [
  [0, 2],
  [0, 1, 2],
  [1, 3],
];

const SYNCOPATED_PATTERNS: number[][] = [
  [0, 1.5, 2], // リズム天国風「タ・タ・タン！」
  [0, 2, 2.5], // 「タン・タタ！」
  [0, 1, 2],
  [1, 3],
];

function buildRoundCalls(
  regionId: RegionId,
  stageId: number,
  stageMode: 'name' | 'capital' | 'specialty' | 'mix',
  isPractice: boolean,
  playMode: PlayMode,
  roundIndex: number
): BuiltRound {
  const owner: 1 | 2 =
    playMode === 'coop_relay' || playMode === 'coop_sync'
      ? roundIndex % 2 === 0
        ? 1
        : 2
      : 1;

  // =========================================================================
  // 全国制覇リミックス：無理な反応中ズームをなくし、
  // 「地方ダーツ（全図）」と「事前ワープズーム（地方拡大）」を交互に楽しくプレイ！
  // =========================================================================
  if (regionId === 'all_japan') {
    const subRegs = REGIONS.filter((r) => r.id !== 'all_japan');

    // 偶数ラウンド：日本全体の地図から 2つの地方をリズムよくタッチ！
    if (roundIndex % 2 === 0) {
      const r1 = subRegs[Math.floor(Math.random() * subRegs.length)];
      let r2 = subRegs[Math.floor(Math.random() * subRegs.length)];
      while (r2.id === r1.id) {
        r2 = subRegs[Math.floor(Math.random() * subRegs.length)];
      }
      return {
        roundType: 'normal',
        activeOwner: owner,
        warpRegionId: null,
        warpLabel: null,
        pattern: [
          {
            beat: 0,
            kind: 'region',
            targetId: r1.id,
            main: r1.shortName,
            kana: r1.kana,
            sub: '1ぱく目：地方',
            emoji: r1.emoji,
            owner,
            regionObj: r1,
            speechText: r1.kana,
          },
          {
            beat: 2,
            kind: 'region',
            targetId: r2.id,
            main: r2.shortName,
            kana: r2.kana,
            sub: '3ぱく目：地方',
            emoji: r2.emoji,
            owner,
            regionObj: r2,
            speechText: r2.kana,
          },
        ],
      };
    }

    // 奇数ラウンド：コール開始と同時にその地方へ事前ワープ！ゆっくり見つけてタッチ！
    const chosenReg = subRegs[Math.floor(Math.random() * subRegs.length)];
    const regPrefs = PREFECTURES.filter((p) => p.region === chosenReg.id);
    const p1 = regPrefs[Math.floor(Math.random() * regPrefs.length)];
    let p2 = regPrefs[Math.floor(Math.random() * regPrefs.length)];
    if (regPrefs.length > 1 && Math.random() < 0.7) {
      while (p2.id === p1.id) p2 = regPrefs[Math.floor(Math.random() * regPrefs.length)];
    }

    const q1 = pickPrompt(p1, stageMode);
    const q2 = pickPrompt(p2, stageMode);
    const warpId = chosenReg.id as Exclude<RegionId, 'all_japan'>;

    // 練習中は1問だけ、本番は[0, 2]の2問で無理なく楽しく！
    const items: CallItem[] = isPractice
      ? [
          {
            beat: 0,
            kind: 'pref',
            targetId: p1.id,
            main: q1.main,
            kana: q1.kana,
            sub: `1ぱく目：${q1.sub}`,
            emoji: p1.emoji,
            owner,
            prefObj: p1,
            speechText: q1.speech,
          },
        ]
      : [
          {
            beat: 0,
            kind: 'pref',
            targetId: p1.id,
            main: q1.main,
            kana: q1.kana,
            sub: `1ぱく目：${q1.sub}`,
            emoji: p1.emoji,
            owner,
            prefObj: p1,
            speechText: q1.speech,
          },
          {
            beat: 2,
            kind: 'pref',
            targetId: p2.id,
            main: q2.main,
            kana: q2.kana,
            sub: `3ぱく目：${q2.sub}`,
            emoji: p2.emoji,
            owner,
            prefObj: p2,
            speechText: q2.speech,
          },
        ];

    return {
      roundType: 'normal',
      activeOwner: owner,
      warpRegionId: warpId,
      warpLabel: `${chosenReg.emoji} ${chosenReg.shortName}へ ワープ！`,
      pattern: items,
    };
  }

  // =========================================================================
  // 各地方モード
  // =========================================================================
  const regPrefs = PREFECTURES.filter((p) => p.region === regionId);

  // 2人でシンクロ協力モード：奇数ラウンドはシンクロチャンス！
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
      pattern: [
        {
          beat: 0,
          kind: 'pref',
          targetId: p1.id,
          main: q1.main,
          kana: q1.kana,
          sub: '1P 青をタッチ！',
          emoji: p1.emoji,
          owner: 1,
          prefObj: p1,
          speechText: q1.speech,
        },
        {
          beat: 2,
          kind: 'pref',
          targetId: p2.id,
          main: q2.main,
          kana: q2.kana,
          sub: '2P 赤をタッチ！',
          emoji: p2.emoji,
          owner: 2,
          prefObj: p2,
          speechText: q2.speech,
        },
      ],
    };
  }

  // リズム天国風「おなじ県を3連打（タ・タ・タン！）」イベント（Stage 2以降でたまに発生）
  const doTripleSame = !isPractice && stageId >= 2 && Math.random() < 0.28;
  if (doTripleSame) {
    const p = regPrefs[Math.floor(Math.random() * regPrefs.length)];
    const q = pickPrompt(p, stageMode);
    const beats = stageId >= 3 ? [0, 1.5, 2] : [0, 1, 2];
    return {
      roundType: 'normal',
      activeOwner: owner,
      warpRegionId: regionId,
      warpLabel: null,
      pattern: beats.map((b, idx) => ({
        beat: b,
        kind: 'pref',
        targetId: p.id,
        main: idx === 0 ? q.main : 'おなじ県！',
        kana: idx === 0 ? q.kana : `${idx + 1}かいめ！`,
        sub: idx === 0 ? `3れん打！${q.sub}` : `${idx + 1}つめの拍`,
        emoji: p.emoji,
        owner,
        prefObj: p,
        speechText: idx === 0 ? `${q.speech}、3回！` : '',
      })),
    };
  }

  const beatsPool = isPractice
    ? [[0, 2]]
    : stageId >= 3
      ? SYNCOPATED_PATTERNS
      : QUARTER_PATTERNS;
  const beats = beatsPool[Math.floor(Math.random() * beatsPool.length)];

  const picked: Prefecture[] = [];
  const repeatFirst = beats.length >= 2 && Math.random() < 0.42;
  beats.forEach((_, idx) => {
    let p: Prefecture;
    if (idx === 1 && repeatFirst) {
      p = picked[0];
    } else {
      p = regPrefs[Math.floor(Math.random() * regPrefs.length)];
      if (picked.length > 0 && regPrefs.length > 1 && Math.random() < 0.72) {
        while (p.id === picked[picked.length - 1].id) {
          p = regPrefs[Math.floor(Math.random() * regPrefs.length)];
        }
      }
    }
    picked.push(p);
  });

  const pattern: CallItem[] = beats.map((b, idx) => {
    const p = picked[idx];
    const q = pickPrompt(p, stageMode);
    const beatNumText = Number.isInteger(b) ? `${b + 1}ぱく目` : `${Math.floor(b) + 1}・うら`;
    return {
      beat: b,
      kind: 'pref',
      targetId: p.id,
      main: q.main,
      kana: q.kana,
      sub: `${beatNumText}：${q.sub}`,
      emoji: p.emoji,
      owner,
      prefObj: p,
      speechText: q.speech,
    };
  });

  return {
    roundType: 'normal',
    activeOwner: owner,
    warpRegionId: regionId,
    warpLabel: null,
    pattern,
  };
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
  voiceEnabled,
  onToggleMute,
  onToggleVoice,
  onQuit,
  onFinish,
}) => {
  const region = REGIONS.find((r) => r.id === regionId) || REGIONS[1];
  const stage = STAGES.find((s) => s.id === stageId) || STAGES[0];
  const song = SONGS[regionId];

  const speedMult = speedMode === 'slow' ? 0.85 : speedMode === 'fast' ? 1.14 : 1;
  const bpm = Math.round((song.baseBpm + stage.bpmOffset) * speedMult);

  // UI Display states
  const [phase, setPhase] = useState<CyclePhase>('intro');
  const [isPractice, setIsPractice] = useState(true);
  const [roundIndex, setRoundIndex] = useState(0);
  const [roundType, setRoundType] = useState<RoundType>('normal');
  const [activeOwner, setActiveOwner] = useState<1 | 2 | 'both'>(1);
  const [pattern, setPattern] = useState<CallItem[]>([]);
  const [hits, setHits] = useState<boolean[]>([]);
  const [activeBeat, setActiveBeat] = useState<number>(-1);
  const [stepProgressPct, setStepProgressPct] = useState<number>(0);
  const [activeCallIdx, setActiveCallIdx] = useState<number>(-1);
  const [beatTick, setBeatTick] = useState(0);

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

  const stateRef = useRef<MutableEngineState>({
    active: true,
    phase: 'intro',
    isPractice: true,
    roundIndex: 0,
    totalRounds: stage.rounds,
    roundType: 'normal',
    activeOwner: 1,
    warpRegionId: null,
    pattern: [],
    hits: [],
    responseStartPerf: 0,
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
      st.totalNotes > 0 ? Math.round((st.hitNotes / st.totalNotes) * 100) : 100;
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
    musicEngine.warmupSpeech();

    const startNextRoundData = (practiceFlag: boolean, nextIdx: number) => {
      const built = buildRoundCalls(
        regionId,
        stageId,
        stage.mode,
        practiceFlag,
        playMode,
        nextIdx
      );
      st.pattern = built.pattern;
      st.hits = built.pattern.map(() => false);
      st.roundType = built.roundType;
      st.activeOwner = built.activeOwner;
      st.warpRegionId = built.warpRegionId;

      setPattern(built.pattern);
      setHits(st.hits);
      setRoundType(built.roundType);
      setActiveOwner(built.activeOwner);
      setActiveCallIdx(-1);
      setZoomRegionId(built.warpRegionId);
      setWarpLabel(built.warpLabel);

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

      setStepProgressPct(Math.round(((step16 + 1) / 16) * 100));

      if (isQuarter) {
        setBeatTick((t) => t + 1);
        setActiveBeat(beat);
      }

      // Intro (bars 0 and 1)
      if (barIndex < 2) {
        if (barIndex === 0 && step16 === 0) {
          st.phase = 'intro';
          setPhase('intro');
          musicEngine.setSection('intro');
        }
        // Pickup "せーのっ！" on bar 1 beat 3
        if (barIndex === 1 && step16 === 8) {
          musicEngine.playSenoCue();
        }
        return;
      }

      // Fever Finale!
      if (st.inFeverFinale) {
        if (barIndex >= st.feverEndBar) {
          completeGame();
          return;
        }
        return;
      }

      // Handle practice skip request at clean bar boundary
      if (st.skipRequested && step16 === 0) {
        st.skipRequested = false;
        st.isPractice = false;
        st.roundIndex = 0;
        st.cycleBaseBar = barIndex;
        setIsPractice(false);
        setRoundIndex(0);
        startNextRoundData(false, 0);
      }

      const relBar = (barIndex - st.cycleBaseBar) % 4;

      // Bar 0 of cycle: CALL
      if (relBar === 0) {
        if (step16 === 0) {
          if (st.pattern.length === 0) {
            startNextRoundData(st.isPractice, st.roundIndex);
          }
          st.phase = 'call';
          setPhase('call');
          setActiveCallIdx(-1);

          const speechPhrase = st.pattern
            .map((c) => c.speechText)
            .filter(Boolean)
            .join('、');
          if (speechPhrase) {
            musicEngine.speakJapanese(speechPhrase, bpm > 116 ? 1.24 : 1.12);
          }
        }

        const exactBeatPos = step16 / 4;
        const matchIdx = st.pattern.findIndex((p) => Math.abs(p.beat - exactBeatPos) < 0.01);
        if (matchIdx !== -1) {
          const item = st.pattern[matchIdx];
          setActiveCallIdx(matchIdx);
          musicEngine.playCallPing(item.beat, st.roundType === 'sync');

          if (st.isPractice || st.roundType === 'sync') {
            triggerGuideFlash(item.targetId, st.quarterMs * 0.85);
          }
        }
      }

      // Bar 1 of cycle: HAI! GAP
      else if (relBar === 1) {
        if (step16 === 0) {
          st.phase = 'hai_gap';
          setPhase('hai_gap');
          setActiveCallIdx(-1);
          musicEngine.playHaiCue();
        }
      }

      // Bar 2 of cycle: RESPONSE
      else if (relBar === 2) {
        if (step16 === 0) {
          st.phase = 'response';
          st.responseStartPerf = perfTime;
          setPhase('response');
        }

        if (st.isPractice) {
          const exactBeatPos = step16 / 4;
          const matchIdx = st.pattern.findIndex((p) => Math.abs(p.beat - exactBeatPos) < 0.01);
          if (matchIdx !== -1) {
            const item = st.pattern[matchIdx];
            triggerGuideFlash(item.targetId, st.quarterMs * 0.8);
          }
        }
      }

      // Bar 3 of cycle: REST / EVALUATE / ADVANCE
      else if (relBar === 3) {
        if (step16 === 0) {
          st.phase = 'rest';
          setPhase('rest');

          if (!st.isPractice) {
            st.totalNotes += st.pattern.length;
            let anyMissed = false;
            st.hits.forEach((wasHit, idx) => {
              if (!wasHit) {
                anyMissed = true;
                const exp = st.pattern[idx];
                if (exp?.prefObj) {
                  st.missedMap.set(exp.prefObj.id, exp.prefObj);
                }
              }
            });
            if (anyMissed) {
              st.combo = 0;
              st.groovePct = Math.max(10, st.groovePct - 8);
              setCombo(0);
              setGroovePct(st.groovePct);
              setMood({ state: 'oops', label: 'おしい！リズムにのろう', timestamp: Date.now() });
            }
          }
        }

        // Pickup cue on beat 3 right before Fever Finale
        if (
          step16 === 8 &&
          !st.isPractice &&
          st.roundIndex + 1 >= st.totalRounds &&
          st.feverBars > 0
        ) {
          musicEngine.playSenoCue();
        }

        if (step16 === 15) {
          if (st.isPractice) {
            const nextPIdx = st.roundIndex + 1;
            if (nextPIdx >= 2) {
              st.isPractice = false;
              st.roundIndex = 0;
              setIsPractice(false);
              setRoundIndex(0);
              startNextRoundData(false, 0);
            } else {
              st.roundIndex = nextPIdx;
              setRoundIndex(nextPIdx);
              startNextRoundData(true, nextPIdx);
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
                musicEngine.speakJapanese('フィーバータイム！どこでも連打！', 1.2);
                setMood({ state: 'fever', label: 'フィーバー連打!!', timestamp: Date.now() });
              } else {
                completeGame();
              }
            } else {
              st.roundIndex = nextIdx;
              setRoundIndex(nextIdx);
              startNextRoundData(false, nextIdx);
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

    // Fever Finale Tap!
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

    if (st.phase !== 'response') return;

    let matchIdx = -1;
    if (st.roundType === 'sync') {
      matchIdx = st.pattern.findIndex(
        (item, idx) => !st.hits[idx] && item.targetId === tileId && item.kind === kind
      );
      if (matchIdx === -1) {
        musicEngine.playJudge('miss');
        triggerTileFlash(tileId, 'miss');
        spawnFloatingPopup(clientX, clientY, 'ちがうよ〜', '#EF4444');
        setMood({ state: 'oops', label: 'おっと！', timestamp: Date.now() });
        return;
      }
    } else {
      const nextIdx = st.hits.findIndex((h) => !h);
      if (nextIdx === -1) return;
      const expected = st.pattern[nextIdx];
      if (expected.targetId !== tileId || expected.kind !== kind) {
        musicEngine.playJudge('miss');
        triggerTileFlash(tileId, 'miss');
        spawnFloatingPopup(clientX, clientY, 'ちがうよ〜', '#EF4444');
        setMood({ state: 'oops', label: 'あわてずに！', timestamp: Date.now() });
        if (!st.isPractice) {
          st.combo = 0;
          st.groovePct = Math.max(10, st.groovePct - 6);
          setCombo(0);
          setGroovePct(st.groovePct);
          if (expected.prefObj) {
            st.missedMap.set(expected.prefObj.id, expected.prefObj);
          }
        }
        return;
      }
      matchIdx = nextIdx;
    }

    const expected = st.pattern[matchIdx];
    const elapsed = performance.now() - st.responseStartPerf;
    const targetTime = expected.beat * st.quarterMs;
    const diff = Math.abs(elapsed - targetTime);

    const perfectWindow = st.roundType === 'sync' ? st.quarterMs * 0.72 : st.quarterMs * 0.54;
    const isPerfect = diff <= perfectWindow;

    st.hits[matchIdx] = true;
    setHits([...st.hits]);

    triggerTileFlash(tileId, isPerfect ? 'perfect' : 'good');
    const allHitNow = st.hits.every(Boolean);

    if (st.roundType === 'sync' && allHitNow) {
      musicEngine.playSyncSuccess();
      spawnFloatingPopup(clientX, clientY, `${expected.emoji} ナイスシンクロ!!`, '#16A34A');
      setMood({ state: 'happy', label: 'シンクロ大成功！', timestamp: Date.now() });
    } else {
      musicEngine.playJudge(isPerfect ? 'perfect' : 'good', st.combo);
      spawnFloatingPopup(
        clientX,
        clientY,
        `${expected.emoji} ${isPerfect ? 'PERFECT!' : 'GOOD!'}`,
        isPerfect ? '#16A34A' : '#0284C7'
      );
      setMood({
        state: 'happy',
        label: isPerfect ? 'サイコー！' : 'ナイス！',
        timestamp: Date.now(),
      });
    }

    if (expected.kind === 'pref') {
      st.clearedSet.add(expected.targetId);
    }

    if (!st.isPractice) {
      st.hitNotes += 1;
      st.combo += 1;
      st.maxCombo = Math.max(st.maxCombo, st.combo);
      const syncMult = st.roundType === 'sync' && allHitNow ? 2 : 1;
      st.score += ((isPerfect ? 150 : 100) + st.combo * 12) * syncMult;
      st.groovePct = Math.min(100, st.groovePct + (isPerfect ? 12 : 7));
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
  const targetBeatsSet = new Set(pattern.map((p) => Math.floor(p.beat)));
  const syncGuides =
    roundType === 'sync' && (phase === 'call' || phase === 'response')
      ? pattern.map((p) => ({ tileId: p.targetId, owner: p.owner }))
      : [];

  const turnInstruction = (() => {
    if (phase === 'intro') return 'イントロ：曲のノリをかんじよう！';
    if (phase === 'fever') return 'フィーバータイム！どこでも連打だ！';
    if (phase === 'call') {
      if (roundType === 'sync') return 'おてほん！1P(青) と 2P(赤) を覚えよう';
      if (playMode === 'coop_relay') return `おてほん！（つぎは ${activeOwner}P のばん）`;
      return 'おてほん！音と場所をよくきいてね';
    }
    if (phase === 'hai_gap') {
      if (roundType === 'sync') return 'はいっ！ふたりで準備！';
      if (playMode !== 'solo') return `はいっ！${activeOwner}P のばん！`;
      return 'はいっ！つぎは あなたの番！';
    }
    if (phase === 'response') {
      if (roundType === 'sync') return 'ふたりで 青(1P) と 赤(2P) をタッチ！';
      if (playMode !== 'solo') return `${activeOwner}P タッチしよう！`;
      return 'いま！丸い拍にあわせてタッチ！';
    }
    return 'いい調子！そのままリズムキープ！';
  })();

  const progressPct = isPractice
    ? 8
    : phase === 'fever'
      ? 96
      : Math.round((roundIndex / stage.rounds) * 100);

  return (
    <div
      className={`min-h-screen w-full max-w-6xl mx-auto px-3 sm:px-5 py-3 flex flex-col gap-3 transition-colors duration-300 ${
        isFeverBg ? 'bg-gradient-to-b from-[#FEF9C3]/60 to-transparent' : ''
      }`}
    >
      {/* 上部ステータスバー */}
      <header className="toy-card px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 bg-white">
        <button
          type="button"
          onClick={() => {
            musicEngine.stop();
            onQuit();
          }}
          className="toy-btn px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-black text-[#1E293B] flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>もどる</span>
        </button>

        <div className="text-center min-w-0">
          <div className="text-xs sm:text-sm font-black text-[#1E293B] truncate">
            {region.emoji} {region.shortName} · {stage.title}
          </div>
          <div className="text-[11px] font-bold text-slate-600 tabular-nums">
            {isPractice
              ? 'れんしゅうパート（ガイドつき）'
              : phase === 'fever'
                ? 'フィーバーボーナス！'
                : `ほんばん ${roundIndex + 1} / ${stage.rounds} · ${stage.arrangeLabel}`}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleVoice}
            className={`p-2 rounded-xl border-2 border-[#1E293B] ${
              voiceEnabled ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-slate-100 text-slate-500'
            }`}
            aria-label="よみあげ切り替え"
            title="よみあげ切り替え"
          >
            {voiceEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          </button>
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

      {/* メインプレイエリア（スマホ＝縦積み / タブレット・PC＝2カラム） */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 flex-1 items-stretch">
        {/* 左カラム：リズムステージ（キャラクター・ビート・お題カード） */}
        <section className="toy-card p-3 sm:p-4 bg-[#1E293B] text-white lg:col-span-5 flex flex-col justify-between gap-3">
          {/* キャラ＆グルーヴゲージ */}
          <div className="flex items-center justify-between gap-3">
            <BeatCharacter
              beatTick={beatTick}
              mood={mood}
              playMode={playMode}
              activeOwner={activeOwner}
              isFever={isFeverBg}
            />

            <div className="flex-1 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-black">
                <span className="text-[#FDE047]">お祭りゲージ</span>
                <span className="tabular-nums text-white">{combo} コンボ</span>
              </div>
              <div className="w-full h-3.5 rounded-full bg-slate-700 border border-white/25 overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    isFeverBg
                      ? 'bg-gradient-to-r from-[#FACC15] via-[#FB7185] to-[#38BDF8]'
                      : 'bg-[#22C55E]'
                  }`}
                  style={{ width: `${groovePct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-300">
                <span className="truncate">♪ {song.title}</span>
                <span className="tabular-nums shrink-0">BPM {bpm}</span>
              </div>
            </div>
          </div>

          {/* 4拍ビジュアル＋スイープバー */}
          <div className="bg-slate-800/80 rounded-2xl px-3 py-2 border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {[0, 1, 2, 3].map((b) => {
                  const isNow = activeBeat === b;
                  const isTarget = targetBeatsSet.has(b);
                  const bg = isNow
                    ? phase === 'response'
                      ? 'bg-[#22C55E] text-[#0F172A] scale-110'
                      : 'bg-[#FACC15] text-[#0F172A] scale-110'
                    : isTarget && phase === 'response'
                      ? 'bg-[#FDBA74] text-[#0F172A]'
                      : 'bg-slate-600 text-slate-200';
                  return (
                    <span
                      key={b}
                      className={`w-7 h-7 rounded-full border-2 border-white/70 flex items-center justify-center text-xs font-black transition-transform duration-100 tabular-nums ${bg} ${
                        isTarget ? 'ring-2 ring-[#FB923C]' : ''
                      }`}
                    >
                      {b + 1}
                    </span>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-black text-[#FEF08A] truncate">
                  {turnInstruction}
                </span>
                {isPractice && (
                  <button
                    type="button"
                    onClick={handleSkipPractice}
                    className="px-2.5 py-1 rounded-lg bg-[#FACC15] text-[#1E293B] text-[11px] font-black flex items-center gap-0.5 whitespace-nowrap shrink-0"
                  >
                    <span>本番へ</span>
                    <FastForward className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* 小節内の16分スイープバー */}
            <div className="w-full h-1.5 bg-slate-700 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-75 ${
                  phase === 'response' ? 'bg-[#4ADE80]' : 'bg-[#FACC15]'
                }`}
                style={{ width: `${stepProgressPct}%` }}
              />
            </div>
          </div>

          {/* 大型お題表示＆「はいっ！」カットイン */}
          <div className="relative min-h-[112px] sm:min-h-[130px] rounded-2xl bg-[#293548] border-2 border-white/20 p-2.5 flex items-center justify-center overflow-hidden">
            {phase === 'intro' ? (
              <div className="text-center space-y-1">
                <div className="text-lg sm:text-xl font-black text-[#7DD3FC]">
                  ♪ イントロ・グルーヴ ♪
                </div>
                <div className="text-xs font-bold text-slate-300">
                  キャラクターといっしょにリズムにのろう！
                </div>
              </div>
            ) : phase === 'fever' ? (
              <div className="text-center space-y-1">
                <div className="text-2xl sm:text-3xl font-black text-[#FDE047] hai-pop">
                  お祭りフィーバー連打！
                </div>
                <div className="text-xs font-bold text-white tabular-nums">
                  地図のどこでも連打でボーナス！（いま {feverTaps} れん打）
                </div>
              </div>
            ) : (
              <div
                className="w-full grid gap-2"
                style={{ gridTemplateColumns: `repeat(${Math.max(1, pattern.length)}, minmax(0, 1fr))` }}
              >
                {pattern.map((item, idx) => {
                  const isCalled = phase === 'call' && activeCallIdx === idx;
                  const isHit = hits[idx];
                  const isSync = roundType === 'sync';
                  const syncStyle = isSync
                    ? item.owner === 1
                      ? 'border-[#38BDF8] bg-[#0C4A6E]'
                      : 'border-[#FB7185] bg-[#881337]'
                    : 'border-white/20 bg-[#334155]';

                  return (
                    <div
                      key={`${item.targetId}_${idx}`}
                      className={`rounded-xl border-2 px-2 py-2 text-center flex flex-col justify-center transition-transform duration-100 ${
                        isHit
                          ? 'bg-[#166534] border-[#4ADE80]'
                          : isCalled
                            ? 'bg-[#EA580C] border-[#FACC15] scale-[1.03]'
                            : syncStyle
                      }`}
                    >
                      <div className="text-[10px] font-bold text-[#FDE68A] truncate">
                        {item.sub}
                      </div>
                      <div className="text-lg sm:text-xl font-black text-white leading-tight truncate mt-0.5">
                        {item.emoji} {item.main}
                      </div>
                      <div className="text-[11px] font-bold text-slate-200 truncate">
                        {item.kana}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* リズム天国風「はいっ！」カットイン */}
            {phase === 'hai_gap' && (
              <div className="absolute inset-0 bg-[#EA580C]/95 flex flex-col sm:flex-row items-center justify-center gap-2 z-10">
                <span className="text-3xl sm:text-4xl font-black text-[#FEF08A] drop-shadow-[0_3px_0_#1E293B] hai-pop">
                  はいっ！
                </span>
                <span className="text-xs sm:text-sm font-black text-white bg-[#1E293B]/80 px-3 py-1 rounded-full">
                  {roundType === 'sync'
                    ? 'ふたりで せーのっ！'
                    : playMode !== 'solo'
                      ? `${activeOwner}P のばん！`
                      : 'つぎは あなたの番！'}
                </span>
              </div>
            )}
          </div>

          {/* ステージ進行バー */}
          <div className="space-y-1">
            <div className="w-full h-2.5 bg-slate-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#4ADE80] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </section>

        {/* 右カラム：本物の日本地図ボード */}
        <section className="toy-card p-2.5 sm:p-3 bg-[#BAE6FD] lg:col-span-7 flex flex-col justify-between min-h-[340px] sm:min-h-[420px]">
          <div className="flex items-center justify-between px-1 mb-1.5">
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

          <div className="flex-1 min-h-[290px] sm:min-h-[370px]">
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
