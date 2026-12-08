import React, { useEffect, useRef } from 'react';
import {
  MinigameTheme,
  PitchTarget,
  PlayMode,
  RoundType,
  ShisaCueStep,
} from '../types/game';

interface MinigameStageProps {
  theme: MinigameTheme;
  targets: PitchTarget[];
  phase: 'intro' | 'play' | 'fever';
  roundType: RoundType;
  haiFlashNonce: number;
  activeOwner: 1 | 2 | 'both';
  playMode: PlayMode;
  beatTick: number;
  activeBeat: number;
  relBar: number;
  exactBeat: number;
  takoyakiAiFlips: number;
  shisaPoseStep: number;
  shisaWord: string;
  shisaCues: ShisaCueStep[];
  feverTaps: number;
  instructionText: string;
}

interface ThemeVisualConfig {
  label: string;
  skyClass: string;
  hitText: string;
  missText: string;
  objectEmoji: string;
}

const THEME_CONFIGS: Record<MinigameTheme, ThemeVisualConfig> = {
  fireworks: {
    label: 'お祭り・スターマイン花火',
    skyClass: 'from-[#0F172A] via-[#1E1B4B] to-[#312E81]',
    hitText: 'ドカーン!!',
    missText: '不発…',
    objectEmoji: '🎆',
  },
  baseball: {
    label: 'ナイト球場・バッティング',
    skyClass: 'from-[#0C4A6E] via-[#0369A1] to-[#15803D]',
    hitText: 'カキーン!!',
    missText: 'ズコーッ！',
    objectEmoji: '⚾',
  },
  shinkansen: {
    label: 'アルプス・新幹線トンネル予測',
    skyClass: 'from-[#0284C7] via-[#38BDF8] to-[#BAE6FD]',
    hitText: 'ピタッ到着!!',
    missText: 'ズレた！',
    objectEmoji: '🚅',
  },
  takoyaki: {
    label: 'なにわ・変則たこ焼きリレー',
    skyClass: 'from-[#7C2D12] via-[#C2410C] to-[#F97316]',
    hitText: 'クルッ!!',
    missText: 'コゲた…',
    objectEmoji: '🐙',
  },
  peach: {
    label: 'どんぶらこ・3レーン川ながれ仕分け',
    skyClass: 'from-[#38BDF8] via-[#7DD3FC] to-[#0284C7]',
    hitText: 'パッカーン!!',
    missText: 'ミス！',
    objectEmoji: '🍑',
  },
  udon: {
    label: 'さぬきうどん・音まね手拍子',
    skyClass: 'from-[#FEF3C7] via-[#FDE68A] to-[#F59E0B]',
    hitText: 'コシ抜群!!',
    missText: 'ズレた…',
    objectEmoji: '🍥',
  },
  coconut: {
    label: '南国・シーサーかけ声ダンス',
    skyClass: 'from-[#0EA5E9] via-[#22D3EE] to-[#99F6E4]',
    hitText: 'ハイサイ!!',
    missText: 'ズッコケ！',
    objectEmoji: '🦁',
  },
};

const ThemeBackdrop: React.FC<{ theme: MinigameTheme; beatTick: number }> = ({
  theme,
  beatTick,
}) => {
  const pulse = beatTick % 2 === 0;

  switch (theme) {
    case 'fireworks':
      return (
        <svg
          viewBox="0 0 600 220"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <circle cx="80" cy="36" r="2.2" fill="#FEF08A" opacity={pulse ? 1 : 0.45} />
          <circle cx="210" cy="24" r="2" fill="#FFFFFF" opacity={pulse ? 0.5 : 1} />
          <circle cx="340" cy="42" r="2.5" fill="#FDE047" opacity={pulse ? 1 : 0.4} />
          <circle cx="490" cy="28" r="2.2" fill="#FFFFFF" opacity={pulse ? 0.4 : 1} />
          {[70, 160, 440, 530].map((cx, i) => (
            <g
              key={cx}
              transform={`translate(${cx}, ${pulse ? (i % 2 === 0 ? 0 : 3) : i % 2 === 0 ? 3 : 0})`}
            >
              <line x1="0" y1="0" x2="0" y2="12" stroke="#FACC15" strokeWidth="2" />
              <ellipse
                cx="0"
                cy="22"
                rx="11"
                ry="13"
                fill={i % 2 === 0 ? '#EF4444' : '#F97316'}
                stroke="#1E293B"
                strokeWidth="2"
              />
              <rect x="-5" y="9" width="10" height="4" fill="#1E293B" />
            </g>
          ))}
          <rect x="0" y="182" width="600" height="38" fill="#0F172A" />
          <rect x="0" y="178" width="600" height="4" fill="#38BDF8" opacity="0.55" />
          {/* 打ち上げ筒 */}
          <rect x="276" y="164" width="48" height="24" rx="5" fill="#475569" stroke="#FACC15" strokeWidth="2" />
        </svg>
      );

    case 'baseball':
      return (
        <svg
          viewBox="0 0 600 220"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <rect x="38" y="12" width="44" height="18" rx="4" fill="#FEF9C3" stroke="#1E293B" strokeWidth="2" />
          <rect x="518" y="12" width="44" height="18" rx="4" fill="#FEF9C3" stroke="#1E293B" strokeWidth="2" />
          <polygon points="60,30 15,175 140,175" fill="#FEF08A" opacity={pulse ? 0.14 : 0.08} />
          <polygon points="540,30 450,175 585,175" fill="#FEF08A" opacity={pulse ? 0.14 : 0.08} />
          <rect x="0" y="138" width="600" height="82" fill="#16A34A" />
          <path d="M 0,145 L 600,145" stroke="#FEF08A" strokeWidth="4" />
          <ellipse cx="94" cy="176" rx="44" ry="14" fill="#D97706" opacity="0.85" />
          <ellipse cx="404" cy="182" rx="68" ry="18" fill="#B45309" opacity="0.7" />
          <polygon points="396,175 410,175 414,184 403,191 392,184" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2" />
        </svg>
      );

    case 'shinkansen':
      return (
        <svg
          viewBox="0 0 600 220"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <polygon points="45,148 165,34 285,148" fill="#475569" opacity="0.6" />
          <polygon points="128,68 165,34 202,68 184,64 165,74 146,64" fill="#FFFFFF" />
          <polygon points="260,148 395,28 530,148" fill="#64748B" opacity="0.55" />
          <polygon points="354,66 395,28 436,66 414,62 395,72 375,62" fill="#FFFFFF" />
          {/* 線路ベース */}
          <rect x="0" y="142" width="600" height="78" fill="#334155" />
          <rect x="0" y="142" width="600" height="4" fill="#FACC15" />
          <line x1="0" y1="170" x2="600" y2="170" stroke="#CBD5E1" strokeWidth="4" strokeDasharray="16 10" />
          {/* 等間隔スピード目安ポール（リズム予測の手がかり） */}
          {[110, 172, 234, 296, 358, 420].map((px) => (
            <g key={px}>
              <line x1={px} y1="126" x2={px} y2="146" stroke="#FEF08A" strokeWidth="2.5" opacity="0.85" />
              <circle cx={px} cy="124" r="3" fill="#FACC15" />
            </g>
          ))}
          {/* 右側の到着駅ホーム */}
          <rect x="486" y="128" width="96" height="22" rx="5" fill="#FFFBEB" stroke="#1E293B" strokeWidth="2" />
          <line x1="510" y1="112" x2="510" y2="196" stroke="#EF4444" strokeWidth="3.5" strokeDasharray="6 4" />
        </svg>
      );

    case 'takoyaki':
      return (
        <svg
          viewBox="0 0 600 220"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          {[0, 60, 120, 180, 240, 300, 360, 420, 480, 540].map((x, idx) => (
            <rect
              key={x}
              x={x}
              y="0"
              width="60"
              height="30"
              fill={idx % 2 === 0 ? '#EF4444' : '#FFFBEB'}
              stroke="#1E293B"
              strokeWidth="2"
            />
          ))}
          <rect x="28" y="88" width="544" height="110" rx="18" fill="#1E293B" stroke="#0F172A" strokeWidth="3" />
        </svg>
      );

    case 'peach':
      return (
        <svg
          viewBox="0 0 600 220"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <path d="M 0,68 Q 160,34 320,66 T 600,58 L 600,90 L 0,90 Z" fill="#4ADE80" />
          <rect x="0" y="72" width="600" height="148" fill="#0284C7" />
          {/* 3本の川レーンガイド */}
          {[94, 134, 174].map((y) => (
            <path
              key={y}
              d={
                pulse
                  ? `M 16,${y} Q 100,${y - 6} 184,${y} T 350,${y} T 520,${y}`
                  : `M 28,${y} Q 112,${y + 6} 196,${y} T 362,${y} T 532,${y}`
              }
              fill="none"
              stroke="#BAE6FD"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.7"
            />
          ))}
          <line x1="414" y1="68" x2="414" y2="205" stroke="#FEF08A" strokeWidth="3" strokeDasharray="6 5" opacity="0.85" />
        </svg>
      );

    case 'udon':
      return (
        <svg
          viewBox="0 0 600 220"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          {[30, 170, 310, 450].map((x) => (
            <rect key={x} x={x} y="0" width="120" height="36" rx="6" fill="#1E3A8A" stroke="#1E293B" strokeWidth="2" />
          ))}
          <rect x="0" y="158" width="600" height="62" fill="#B45309" stroke="#78350F" strokeWidth="3" />
          <rect x="190" y="144" width="220" height="24" rx="8" fill="#FEF3C7" stroke="#78350F" strokeWidth="3" />
        </svg>
      );

    case 'coconut':
      return (
        <svg
          viewBox="0 0 600 220"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <circle cx="515" cy="46" r="24" fill="#FDE047" stroke="#F59E0B" strokeWidth="3" />
          <rect x="0" y="142" width="600" height="32" fill="#0284C7" />
          <path d="M 0,168 Q 220,152 600,166 L 600,220 L 0,220 Z" fill="#FDE68A" />
        </svg>
      );
  }
};

function getRoundTagText(roundType: RoundType): string | null {
  switch (roundType) {
    case 'firework_two_step':
      return '🔥 点火→開花 2段うち！';
    case 'firework_starmine':
      return '🎆 スターマイン3連発！';
    case 'tunnel_predict':
      return '🚇 トンネル抜けて駅でピタッ！';
    case 'takoyaki_offbeat2':
      return '🐙 2個・裏拍(ン・パッ!)';
    case 'takoyaki_syncopated3':
      return '🐙 3個・タタン裏拍！';
    case 'takoyaki_double_offbeat':
      return '🐙 4個・W返し！';
    case 'takoyaki_wave':
      return '🐙 4個・リレー！';
    case 'river_sort':
    case 'river_all_fake':
      return '🍑 桃だけタッチ・🥣スルー！';
    case 'double_peach':
      return '🍑 デカ桃 2回わり！';
    case 'slow_curve':
      return '🌀 スローカーブ！';
    case 'triplet_udon':
      return '🍥 リズム聴きとりコピー！';
    case 'shisa_dance':
      return '🌺 かけ声でリズム変化！';
    case 'sync':
      return 'ふたり同時！';
    case 'double':
      return '2れん続！';
    case 'fast':
      return '⚡ はやだま！';
    default:
      return null;
  }
}

export const MinigameStage: React.FC<MinigameStageProps> = ({
  theme,
  targets,
  phase,
  roundType,
  haiFlashNonce,
  activeOwner,
  playMode,
  beatTick,
  activeBeat,
  relBar,
  exactBeat,
  takoyakiAiFlips,
  shisaPoseStep,
  shisaWord,
  shisaCues,
  feverTaps,
  instructionText,
}) => {
  const cfg = THEME_CONFIGS[theme];
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const targetRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const targetsDataRef = useRef<PitchTarget[]>(targets);
  targetsDataRef.current = targets;

  // 60fps アニメーションループ（野球・3レーン新幹線・3レーン川ながれ・花火打ち上げ）
  useEffect(() => {
    let rafId = 0;
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const tick = () => {
      const box = stageBoxRef.current;
      const list = targetsDataRef.current;
      const now = performance.now();

      if (
        box &&
        list.length > 0 &&
        (theme === 'baseball' || theme === 'shinkansen' || theme === 'peach' || theme === 'fireworks')
      ) {
        const w = box.clientWidth || 500;
        const h = box.clientHeight || 200;

        list.forEach((t, idx) => {
          const el = targetRefs.current.get(t.id);

          // 1. 中部「新幹線トンネル・リズム予測」（等速で直進→トンネルの中へ→駅でピタッ！）
          if (theme === 'shinkansen') {
            const startX = 0.08 * w;
            const stationX = 0.85 * w;
            const yTrack = 0.71 * h;

            if (t.status === 'waiting') {
              if (el) {
                el.style.opacity = '0';
                el.style.transform = `translate3d(${startX}px, ${yTrack}px, 0) translate(-50%, -50%)`;
              }
            } else if (t.status === 'flying') {
              const lTime = t.launchPerfTime ?? now;
              const hTime = t.hitPerfTime ?? now + 1600;
              const span = Math.max(180, hTime - lTime);
              const raw = (now - lTime) / span;
              const easeT = reduceMotion ? 0.92 : Math.max(0, Math.min(1.16, raw));
              const curX = startX + (stationX - startX) * easeT;
              if (el) {
                el.style.opacity = raw < -0.04 ? '0' : '1';
                el.style.transform = `translate3d(${curX}px, ${yTrack}px, 0) translate(-50%, -50%)`;
              }
            } else {
              if (el) {
                el.style.opacity = '1';
                el.style.transform = `translate3d(${stationX}px, ${yTrack}px, 0) translate(-50%, -50%) scale(1.06)`;
              }
            }
            return;
          }

          if (!el) return;

          // 2. 北海道・東北「スターマイン・点火→開花花火」
          if (theme === 'fireworks') {
            const slotCount = Math.max(1, list.length);
            const xSlots =
              slotCount === 3
                ? [0.24 * w, 0.5 * w, 0.76 * w]
                : slotCount === 2 && roundType !== 'firework_two_step'
                  ? [0.34 * w, 0.66 * w]
                  : [0.5 * w, 0.5 * w];
            const targetX = xSlots[idx] ?? 0.5 * w;
            const yTube = 0.78 * h;
            const ySky = 0.34 * h;

            if (t.status === 'waiting') {
              el.style.opacity = '0';
            } else if (t.status === 'flying') {
              const lTime = t.launchPerfTime ?? now;
              const hTime = t.hitPerfTime ?? now + 1000;
              const span = Math.max(180, hTime - lTime);
              const raw = Math.max(0, Math.min(1.1, (now - lTime) / span));

              if (t.variant === 'firework_ignite') {
                // 点火玉：左下から筒へスッと入る
                const curX = 0.16 * w + (0.5 * w - 0.16 * w) * raw;
                el.style.opacity = '1';
                el.style.transform = `translate3d(${curX}px, ${yTube}px, 0) translate(-50%, -50%)`;
              } else {
                // 開花玉・スターマイン：筒から夜空の爆発ポイントへ急上昇！
                const curY = yTube + (ySky - yTube) * (reduceMotion ? 0.9 : raw);
                el.style.opacity = '1';
                el.style.transform = `translate3d(${targetX}px, ${curY}px, 0) translate(-50%, -50%) scale(${
                  raw > 0.85 ? 1.12 : 0.95
                })`;
              }
            } else {
              const endY = t.variant === 'firework_ignite' ? yTube : ySky;
              el.style.opacity = '1';
              el.style.transform = `translate3d(${targetX}px, ${endY}px, 0) translate(-50%, -50%) scale(1.06)`;
            }
            return;
          }

          // 3. 関東（野球）＆ 中国（3レーン川ながれ仕分け）
          const isBaseball = theme === 'baseball';
          const riverLaneY = [0.42 * h, 0.61 * h, 0.8 * h];
          const x0 = isBaseball ? 0.15 * w : 0.14 * w;
          const y0 = isBaseball ? 0.6 * h : riverLaneY[t.laneIndex ?? 1] ?? 0.61 * h;
          const x1 = isBaseball ? 0.66 * w : 0.69 * w;
          const y1 = isBaseball ? 0.62 * h : riverLaneY[t.laneIndex ?? 1] ?? 0.61 * h;
          const syncOffsetY = list.length > 1 && roundType === 'sync' ? (idx === 0 ? -22 : 22) : 0;

          if (t.status === 'waiting') {
            el.style.opacity = '0';
            el.style.transform = `translate3d(${x0}px, ${y0 + syncOffsetY}px, 0) translate(-50%, -50%) scale(0.75)`;
          } else if (t.status === 'flying') {
            const lTime = t.launchPerfTime ?? now;
            const hTime = t.hitPerfTime ?? now + 1400;
            const span = Math.max(180, hTime - lTime);
            const raw = (now - lTime) / span;
            const easeT = reduceMotion ? 0.9 : Math.max(0, Math.min(1.12, raw));
            let curX = x0 + (x1 - x0) * easeT;
            let curY = y0 + (y1 - y0) * easeT + syncOffsetY;
            let scale = raw >= 0.86 && raw <= 1.14 ? 1.08 : 0.94 + Math.min(1, easeT) * 0.08;

            if (isBaseball) {
              const lift = t.variant === 'curve' ? 84 : t.variant === 'fast' ? 10 : 30;
              curY -= reduceMotion ? 0 : Math.sin(Math.min(1, easeT) * Math.PI) * lift;
            } else if (theme === 'peach') {
              if (t.variant === 'big_peach_2') {
                curX = x1;
                curY = y1 + syncOffsetY;
                scale = 1.12;
              } else {
                curY += Math.sin(Math.min(1, easeT) * Math.PI * 3.5) * 6;
              }
            }

            el.style.opacity = raw < -0.05 ? '0' : '1';
            el.style.transform = `translate3d(${curX}px, ${curY}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
          } else {
            el.style.opacity = '1';
            el.style.transform = `translate3d(${x1}px, ${y1 + syncOffsetY}px, 0) translate(-50%, -50%) scale(${
              t.status === 'miss' ? 0.92 : 1.05
            })`;
          }
        });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [theme, roundType]);

  const anyHit = targets.some((t) => !t.isFake && (t.status === 'perfect' || t.status === 'good'));
  const anyMiss = targets.some((t) => t.status === 'miss');
  const activeTarget = targets.find((t) => t.status === 'flying') || targets[0];
  const isHaiNow =
    haiFlashNonce > 0 &&
    activeTarget &&
    activeBeat === Math.floor(activeTarget.haiBeat) % 4;

  const primaryTarget = targets.find((t) => !t.isFake) || targets[0];
  const roundTag = getRoundTagText(roundType);

  // たこ焼きの穴数（2, 3, or 4）
  const takoTotalSlots = primaryTarget?.totalSlots ?? 4;
  const takoAiCount =
    roundType === 'takoyaki_double_offbeat'
      ? 2
      : takoTotalSlots - 1;

  return (
    <div
      ref={stageBoxRef}
      className={`relative w-full h-[204px] sm:h-[228px] rounded-2xl border-3 border-[#1E293B] bg-gradient-to-b ${cfg.skyClass} overflow-hidden shadow-[0_4px_0_#1E293B]`}
    >
      <ThemeBackdrop theme={theme} beatTick={beatTick} />

      {/* 上部HUD：ミニゲーム名・パターンタグ・4拍インジケータ */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-3 pt-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="px-2 py-0.5 rounded-lg bg-[#1E293B]/85 text-[#FEF08A] text-[11px] font-black border border-white/30 truncate">
            {cfg.objectEmoji} {cfg.label}
          </span>
          {roundTag && (
            <span className="px-2 py-0.5 rounded-lg bg-[#FACC15] text-[#1E293B] text-[11px] font-black border border-[#1E293B] shrink-0">
              {roundTag}
            </span>
          )}
        </div>

        {/* 1・2・3・はいっ！ 小節インジケータ */}
        <div className="flex items-center gap-1 shrink-0 bg-[#0F172A]/75 px-2 py-1 rounded-xl border border-white/25">
          {[0, 1, 2, 3].map((b) => {
            const isNow = activeBeat === b;
            const haiSlot = activeTarget ? Math.floor(activeTarget.haiBeat) % 4 : 3;
            const isHaiSlot = b === haiSlot;
            const label = isHaiSlot ? 'はい!' : String(b + 1);
            return (
              <span
                key={b}
                className={`min-w-[22px] h-5 px-1 rounded-md text-[10px] font-black flex items-center justify-center tabular-nums transition-transform duration-100 ${
                  isNow
                    ? isHaiSlot
                      ? 'bg-[#EF4444] text-white scale-110'
                      : 'bg-[#FACC15] text-[#0F172A] scale-110'
                    : 'bg-slate-700 text-slate-300'
                }`}
              >
                {label}
              </span>
            );
          })}
        </div>
      </div>

      {/* 下部ガイダンス帯 */}
      <div className="absolute bottom-1.5 left-3 right-3 z-20 flex items-center justify-between pointer-events-none">
        <span className="px-2.5 py-0.5 rounded-lg bg-[#0F172A]/85 text-white text-[11px] font-black border border-white/20 truncate">
          {instructionText}
        </span>
        {playMode !== 'solo' && (
          <span
            className={`px-2 py-0.5 rounded-lg text-[11px] font-black border border-[#1E293B] shrink-0 ${
              activeOwner === 'both'
                ? 'bg-[#FEF08A] text-[#1E293B]'
                : activeOwner === 1
                  ? 'bg-[#38BDF8] text-[#0F172A]'
                  : 'bg-[#FB7185] text-white'
            }`}
          >
            {activeOwner === 'both' ? '1P & 2P' : `${activeOwner}P のばん`}
          </span>
        )}
      </div>

      {/* ===================================================================== */}
      {/* 1. 近畿：変則たこ焼きリレー（2・3・4個 / 表拍・裏拍・W返し） */}
      {/* ===================================================================== */}
      {phase === 'play' && theme === 'takoyaki' && primaryTarget && (
        <div className="absolute inset-x-4 top-10 bottom-9 z-20 flex flex-col items-center justify-between pointer-events-none">
          {/* 押し始め予告バッジ（はいっ！＆表/裏の合図） */}
          <div className="h-6 flex items-center justify-center">
            {isHaiNow && !anyHit && !anyMiss ? (
              <div
                key={`hai-tako-${haiFlashNonce}`}
                className="px-3.5 py-0.5 rounded-xl bg-[#EF4444] border-2 border-white text-[#FEF08A] text-sm font-black shadow-lg hai-pop"
              >
                {primaryTarget.hitBeat % 1 === 0.5
                  ? 'はいっ！ → ン・(裏拍で)クルッ！'
                  : 'はいっ！ → 次でクルッ！'}
              </div>
            ) : relBar === 1 && !anyHit && !anyMiss ? (
              <div className="px-3 py-0.5 rounded-xl bg-[#EA580C] border border-[#FEF08A] text-white text-xs font-black">
                {activeTarget && activeTarget.hitBeat % 1 === 0.5
                  ? 'いま！ン・クルッ！（裏拍）'
                  : 'いま！キミの番！クルッ！'}
              </div>
            ) : (
              <div className="px-3 py-0.5 rounded-xl bg-[#0F172A]/70 text-[#FDE68A] text-[11px] font-black">
                店員が返したら、右がキミの番！
              </div>
            )}
          </div>

          <div
            className={`w-full max-w-lg grid gap-3 items-center ${
              takoTotalSlots === 2
                ? 'grid-cols-2 max-w-xs'
                : takoTotalSlots === 3
                  ? 'grid-cols-3 max-w-md'
                  : 'grid-cols-4'
            }`}
          >
            {Array.from({ length: takoTotalSlots }).map((_, slot) => {
              const isPlayerSlot = slot >= takoAiCount;
              const pIdx = slot - takoAiCount;
              const playerTarget = isPlayerSlot ? targets[pIdx] ?? primaryTarget : undefined;
              const aiFlipped = !isPlayerSlot && takoyakiAiFlips > slot;

              const pHit =
                playerTarget &&
                (playerTarget.status === 'perfect' || playerTarget.status === 'good');
              const pMiss = playerTarget && playerTarget.status === 'miss';
              const isOffbeat = playerTarget && playerTarget.hitBeat % 1 === 0.5;
              const isNextTarget =
                isPlayerSlot && playerTarget && activeTarget?.id === playerTarget.id;
              const isWarmup = isNextTarget && exactBeat >= 2.5 && relBar === 0;
              const isHot = isNextTarget && playerTarget?.status === 'flying' && relBar === 1;

              return (
                <div key={slot} className="relative flex flex-col items-center">
                  {/* もうすぐキミの番！点線予告リング */}
                  {(isWarmup || isHot) && !pHit && !pMiss && (
                    <div
                      className={`absolute -inset-1.5 rounded-full border-3 border-dashed pointer-events-none ${
                        isHot
                          ? 'border-[#FACC15] animate-ping opacity-75'
                          : 'border-[#FEF08A]'
                      }`}
                    />
                  )}
                  <div
                    className={`w-13 h-13 sm:w-15 sm:h-15 rounded-full border-3 flex flex-col items-center justify-center shadow-md transition-transform duration-100 ${
                      pHit
                        ? 'bg-[#22C55E] border-[#FEF08A] scale-110'
                        : pMiss
                          ? 'bg-[#1E293B] border-[#EF4444]'
                          : aiFlipped
                            ? 'bg-[#F59E0B] border-[#FEF08A] scale-105'
                            : isHot
                              ? 'bg-[#EF4444] border-[#FEF08A] scale-115'
                              : isWarmup
                                ? 'bg-[#EA580C] border-[#FACC15] scale-105'
                                : isPlayerSlot
                                  ? 'bg-[#FDBA74] border-white'
                                  : 'bg-[#78350F] border-[#475569]'
                    }`}
                  >
                    <span className="text-xl sm:text-2xl leading-none">
                      {pHit ? '✨' : pMiss ? '💨' : aiFlipped ? '🥢' : '🐙'}
                    </span>
                    <span className="text-[9px] font-black text-white leading-none mt-0.5">
                      {pHit
                        ? 'クルッ!'
                        : pMiss
                          ? 'コゲ'
                          : aiFlipped
                            ? '店員!'
                            : isPlayerSlot
                              ? isOffbeat
                                ? '裏拍!'
                                : 'キミ!'
                              : `${slot + 1}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="px-4 py-1 rounded-2xl bg-[#FFFDF7] border-3 border-[#1E293B] shadow-[0_3px_0_#1E293B] text-center">
            <span className="text-[10px] font-black text-[#EA580C] mr-1.5">
              {primaryTarget.cueLabel || primaryTarget.sub}
            </span>
            <span className="text-base sm:text-lg font-black text-[#1E293B]">
              {primaryTarget.emoji} {primaryTarget.main}（{primaryTarget.kana}）
            </span>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2. 四国：さぬきうどん・5パターン音まね手拍子（タイムライン表示！） */}
      {/* ===================================================================== */}
      {phase === 'play' && theme === 'udon' && primaryTarget && (
        <div className="absolute inset-x-4 top-10 bottom-9 z-20 flex flex-col items-center justify-around pointer-events-none">
          <div className="flex items-center gap-3 sm:gap-4 w-full max-w-lg justify-center">
            <div
              className={`w-14 h-14 shrink-0 rounded-2xl bg-white border-3 border-[#1E293B] flex flex-col items-center justify-center shadow-md transition-transform duration-100 ${
                beatTick % 2 === 0 ? 'scale-105' : 'scale-95'
              }`}
            >
              <span className="text-2xl leading-none">👨‍🍳</span>
              <span className="text-[9px] font-black text-[#92400E]">
                {relBar === 0 ? 'きいてね!' : 'マネして!'}
              </span>
            </div>

            {/* 8分音符タイムライン (0, 0.5, 1, 1.5, 2, 2.5, 3) */}
            <div className="flex items-center gap-1.5 bg-[#78350F]/95 px-3 py-2 rounded-2xl border-2 border-[#FEF08A]">
              {[0, 0.5, 1, 1.5, 2, 2.5, 3].map((slotBeat) => {
                const matchedIdx = targets.findIndex(
                  (t) => Math.abs(t.launchBeat - slotBeat) < 0.05
                );
                const t = matchedIdx >= 0 ? targets[matchedIdx] : undefined;
                const isHalf = slotBeat % 1 === 0.5;
                if (!t) {
                  return (
                    <span
                      key={slotBeat}
                      className={`rounded-full bg-[#451A03]/70 ${
                        isHalf ? 'w-2 h-2' : 'w-3 h-3 opacity-45'
                      }`}
                    />
                  );
                }
                const isHit = t.status === 'perfect' || t.status === 'good';
                const isMiss = t.status === 'miss';
                const demoLit = relBar === 0 && exactBeat >= t.launchBeat - 0.05;
                return (
                  <div
                    key={t.id}
                    className={`w-8 h-8 rounded-full border-2 border-white flex items-center justify-center text-xs font-black transition-transform duration-100 ${
                      isHit
                        ? 'bg-[#22C55E] text-white scale-110'
                        : isMiss
                          ? 'bg-[#EF4444] text-white'
                          : demoLit
                            ? 'bg-[#FACC15] text-[#1E293B] scale-110'
                            : 'bg-[#92400E] text-[#FEF08A]'
                    }`}
                  >
                    {isHit ? '✓' : isMiss ? '×' : matchedIdx + 1}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="px-4 py-1.5 rounded-2xl bg-[#FFFDF7] border-3 border-[#1E293B] shadow-[0_3px_0_#1E293B] text-center">
            <span className="text-[10px] font-black text-[#EA580C] mr-1.5">
              {primaryTarget.cueLabel || primaryTarget.sub}
            </span>
            <span className="text-base sm:text-lg font-black text-[#1E293B]">
              {primaryTarget.emoji} {primaryTarget.main}（{primaryTarget.kana}）
            </span>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 3. 九州・沖縄：シーサーかけ声マネっこ！（同じリズムでコール＆エコー！） */}
      {/* ===================================================================== */}
      {phase === 'play' && theme === 'coconut' && primaryTarget && (
        <div className="absolute inset-x-4 top-10 bottom-9 z-20 flex flex-col items-center justify-around pointer-events-none">
          <div className="flex items-center gap-3 sm:gap-4">
            <div
              className="w-15 h-15 sm:w-18 sm:h-18 shrink-0 rounded-2xl bg-[#FEF08A] border-3 border-[#1E293B] flex flex-col items-center justify-center shadow-lg transition-transform duration-100"
              style={{
                transform: anyHit
                  ? 'translateY(-8px) scale(1.12)'
                  : anyMiss
                    ? 'rotate(-14deg) scale(0.92)'
                    : shisaPoseStep % 2 === 0
                      ? 'rotate(-8deg) scale(1.04)'
                      : 'rotate(8deg) scale(1.06)',
              }}
            >
              <span className="text-3xl leading-none">
                {anyHit ? '🌺' : anyMiss ? '💦' : '🦁'}
              </span>
              <span className="text-[9px] font-black text-[#B45309] leading-none mt-1">
                {relBar === 0 ? shisaWord || 'きいて!' : 'マネして!'}
              </span>
            </div>

            {/* かけ声マネっこタイムライン：お手本を聴いて同じリズムでタップ！ */}
            <div className="flex flex-col items-center gap-1">
              <div className="flex items-center gap-1.5 bg-[#0F172A]/85 px-3 py-2 rounded-2xl border-2 border-[#FEF08A]">
                {shisaCues.map((cue, idx) => {
                  const echoTarget = targets[idx];
                  const isHit =
                    echoTarget &&
                    (echoTarget.status === 'perfect' || echoTarget.status === 'good');
                  const isMiss = echoTarget && echoTarget.status === 'miss';
                  const spoken = relBar === 0 && exactBeat >= cue.beat - 0.05;
                  return (
                    <div
                      key={`${cue.beat}_${idx}`}
                      className={`px-2.5 py-1.5 rounded-xl border-2 text-xs sm:text-sm font-black transition-transform duration-100 ${
                        isHit
                          ? 'bg-[#22C55E] border-white text-white scale-110'
                          : isMiss
                            ? 'bg-[#EF4444] border-white text-white'
                            : spoken
                              ? 'bg-[#FACC15] border-white text-[#1E293B] scale-110'
                              : relBar === 1
                                ? 'bg-[#EA580C] border-[#FEF08A] text-white'
                                : 'bg-slate-700 border-slate-500 text-slate-300'
                      }`}
                    >
                      {isHit ? `✓ ${cue.syllable}` : isMiss ? `× ${cue.syllable}` : cue.syllable}
                    </div>
                  );
                })}
              </div>

              {isHaiNow && !anyHit && !anyMiss && (
                <div
                  key={`hai-shisa-${haiFlashNonce}`}
                  className="px-3 py-0.5 rounded-lg bg-[#EF4444] border border-white text-[#FEF08A] text-xs font-black hai-pop"
                >
                  はいっ！おなじリズムでマネして！
                </div>
              )}
            </div>
          </div>

          <div className="px-4 py-1.5 rounded-2xl bg-[#FFFDF7] border-3 border-[#1E293B] shadow-[0_3px_0_#1E293B] text-center">
            <span className="text-[10px] font-black text-[#EA580C] mr-1.5">
              {primaryTarget.cueLabel || primaryTarget.sub}
            </span>
            <span className="text-base sm:text-lg font-black text-[#1E293B]">
              {primaryTarget.emoji} {primaryTarget.main}（{primaryTarget.kana}）
            </span>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 4. 北海道・東北：スターマイン花火スカイリング */}
      {/* ===================================================================== */}
      {phase === 'play' && theme === 'fireworks' && (
        <>
          <div
            className="absolute z-10 pointer-events-none flex items-center justify-center gap-6"
            style={{ left: '50%', top: '34%', transform: 'translate(-50%, -50%)' }}
          >
            {targets.some((t) => t.variant === 'firework_rapid') ? (
              targets.map((t, i) => (
                <div
                  key={t.id}
                  className={`w-16 h-16 rounded-full border-3 border-dashed flex items-center justify-center text-2xl ${
                    t.status === 'perfect' || t.status === 'good'
                      ? 'border-[#4ADE80] bg-[#FACC15]/35 scale-115'
                      : t.status === 'miss'
                        ? 'border-[#EF4444] bg-[#EF4444]/20'
                        : 'border-white/75 bg-white/10'
                  }`}
                >
                  {t.status === 'perfect' || t.status === 'good' ? '🎇' : i + 1}
                </div>
              ))
            ) : (
              <div
                className={`w-24 h-24 rounded-full border-4 border-dashed flex items-center justify-center ${
                  anyHit
                    ? 'border-[#4ADE80] bg-[#FACC15]/35 scale-120'
                    : anyMiss
                      ? 'border-[#EF4444] bg-[#EF4444]/25'
                      : 'border-white/75 bg-white/10'
                }`}
              >
                <span className="text-3xl">{anyHit ? '🎇' : '✨'}</span>
              </div>
            )}
          </div>

          {isHaiNow && !anyHit && !anyMiss && (
            <div
              key={`hai-fw-${haiFlashNonce}`}
              className="absolute top-11 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1 rounded-xl bg-[#EF4444] border-2 border-white text-[#FEF08A] text-base font-black shadow-lg hai-pop pointer-events-none"
            >
              はいっ！
            </div>
          )}
        </>
      )}

      {/* ===================================================================== */}
      {/* 5. 関東（野球）＆ 中国（3レーン川ながれ仕分け）ゲート */}
      {/* ===================================================================== */}
      {(theme === 'baseball' || theme === 'peach') && (
        <>
          {theme === 'baseball' && (
            <div
              className="absolute z-10 flex flex-col items-center pointer-events-none"
              style={{
                left: '15%',
                top: '60%',
                transform: `translate(-50%, -50%) scale(${beatTick % 2 === 0 ? 1.06 : 0.96})`,
              }}
            >
              <div className="w-11 h-11 rounded-2xl bg-white/90 border-2 border-[#1E293B] flex items-center justify-center text-2xl shadow-md">
                🧢
              </div>
            </div>
          )}

          <div
            className="absolute z-10 pointer-events-none flex items-center justify-center"
            style={{
              left: theme === 'baseball' ? '66%' : '69%',
              top: theme === 'baseball' ? '62%' : '60%',
              transform: 'translate(-50%, -50%)',
            }}
          >
            <div
              className={`${
                theme === 'baseball'
                  ? 'w-24 h-24 sm:w-28 sm:h-28 rounded-full'
                  : 'w-20 h-36 rounded-3xl'
              } border-4 border-dashed flex items-center justify-center transition-transform duration-100 ${
                anyHit
                  ? 'border-[#4ADE80] bg-[#22C55E]/25 scale-105'
                  : anyMiss
                    ? 'border-[#EF4444] bg-[#EF4444]/20 scale-95'
                    : isHaiNow
                      ? 'border-[#FACC15] bg-[#FACC15]/30 scale-105'
                      : 'border-white/80 bg-white/10'
              }`}
            >
              <span className="text-3xl opacity-75">
                {theme === 'baseball' ? '🏏' : '⚔️'}
              </span>
            </div>

            {isHaiNow && !anyHit && !anyMiss && phase === 'play' && (
              <div
                key={`hai-${haiFlashNonce}`}
                className="absolute -top-8 left-1/2 -translate-x-1/2 px-3 py-1 rounded-xl bg-[#EF4444] border-2 border-white text-[#FEF08A] text-base sm:text-lg font-black shadow-lg whitespace-nowrap hai-pop"
              >
                はいっ！
              </div>
            )}
          </div>
        </>
      )}

      {/* ===================================================================== */}
      {/* 5B. 中部：新幹線トンネル予測オーバーレイ（列車 z-20 の手前に山トンネル z-30！） */}
      {/* ===================================================================== */}
      {phase === 'play' && theme === 'shinkansen' && primaryTarget && (
        <>
          {/* 列車がトンネルに隠れてもお題の県名がいつでも見える駅案内板 */}
          <div className="absolute top-10 left-1/2 -translate-x-1/2 z-40 px-4 py-1 rounded-2xl bg-[#FFFDF7] border-3 border-[#1E293B] shadow-[0_3px_0_#1E293B] text-center pointer-events-none flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 max-w-[92%]">
            {targets.length > 1 ? (
              targets.map((t) => (
                <span key={t.id} className="text-xs sm:text-sm font-black text-[#1E293B]">
                  <span className="text-[#0284C7] mr-1">{t.owner}P:</span>
                  {t.emoji} {t.main}（{t.kana}）
                </span>
              ))
            ) : (
              <>
                <span className="text-[10px] font-black text-[#0284C7]">
                  {primaryTarget.cueLabel || primaryTarget.sub}
                </span>
                <span className="text-sm sm:text-base font-black text-[#1E293B]">
                  {primaryTarget.emoji} {primaryTarget.main}（{primaryTarget.kana}）
                </span>
              </>
            )}
          </div>

          {/* 駅到着ターゲットマーカー（右端 85%） */}
          <div
            className="absolute z-15 pointer-events-none flex flex-col items-center"
            style={{ left: '85%', top: '71%', transform: 'translate(-50%, -50%)' }}
          >
            <div
              className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-4 border-dashed flex flex-col items-center justify-center ${
                anyHit
                  ? 'border-[#4ADE80] bg-[#22C55E]/30 scale-110'
                  : anyMiss
                    ? 'border-[#EF4444] bg-[#EF4444]/25'
                    : 'border-[#FACC15] bg-[#0F172A]/35'
              }`}
            >
              <span className="text-xl leading-none">🚉</span>
              <span className="text-[9px] font-black text-white leading-none mt-0.5">駅</span>
            </div>
          </div>

          {/* トンネル遮蔽カバー（列車 z-20 を物理的に覆い隠す！お手本時は半透明！） */}
          {primaryTarget.variant === 'train_tunnel' && primaryTarget.tunnelVisibleRatio !== undefined && (
            <div
              className={`absolute bottom-8 top-[46%] z-30 rounded-t-3xl border-3 border-[#1E293B] flex flex-col items-center justify-center pointer-events-none shadow-lg ${
                primaryTarget.isDemoGhost
                  ? 'bg-[#1E293B]/35 border-dashed text-[#FEF08A]'
                  : 'bg-gradient-to-b from-[#334155] via-[#1E293B] to-[#0F172A] text-[#FEF08A]'
              }`}
              style={{
                left: `${(8 + 77 * primaryTarget.tunnelVisibleRatio).toFixed(1)}%`,
                right: '19%',
              }}
            >
              <div className="text-xs sm:text-sm font-black px-2 text-center leading-tight">
                {primaryTarget.isDemoGhost ? '👀 お手本(透けてるよ!)' : '🚇 トンネル！'}
              </div>
              <div className="text-[10px] font-bold text-slate-300 mt-0.5">
                {primaryTarget.isDemoGhost ? 'スピードを覚えよう' : 'スピードを数えて…'}
              </div>
            </div>
          )}
        </>
      )}

      {/* ===================================================================== */}
      {/* 6. 60fps rAF 移動ノード（野球・3レーン川桃・新幹線トンネル・花火） */}
      {/* ===================================================================== */}
      {phase === 'play' &&
        (theme === 'baseball' || theme === 'peach' || theme === 'fireworks' || theme === 'shinkansen') &&
        targets.map((t) => {
          const isHit = t.status === 'perfect' || t.status === 'good';
          const isMiss = t.status === 'miss';

          const hideCompletedFirstPeach =
            t.variant === 'big_peach_1' &&
            isHit &&
            targets.some((other) => other.variant === 'big_peach_2' && other.status === 'flying');
          if (hideCompletedFirstPeach) return null;

          const isDodgedFake = t.isFake && isHit;
          // 結果確定時はトンネルの手前(z-40)に結果を表示、走行中はトンネルの奥(z-20)を通過！
          const nodeZClass = theme === 'shinkansen' ? (isHit || isMiss ? 'z-40' : 'z-20') : 'z-30';

          return (
            <React.Fragment key={t.id}>
              <div
                ref={(el) => {
                  if (el) targetRefs.current.set(t.id, el);
                  else targetRefs.current.delete(t.id);
                }}
                className={`absolute top-0 left-0 ${nodeZClass} pointer-events-none flex flex-col items-center`}
                style={{ opacity: 0, willChange: 'transform, opacity' }}
              >
                {isHit ? (
                  <div
                    className={`px-3 py-1.5 rounded-2xl border-2 border-[#1E293B] text-white text-center shadow-lg hai-pop ${
                      isDodgedFake ? 'bg-[#0EA5E9]/90 scale-90' : 'bg-[#22C55E]'
                    }`}
                  >
                    <div className="text-sm sm:text-base font-black leading-none">
                      {t.isFake
                        ? 'スルーOK!'
                        : t.variant === 'firework_ignite'
                          ? '点火OK!'
                          : t.variant === 'big_peach_1'
                            ? 'パキッ！①'
                            : cfg.hitText}
                    </div>
                    {!isDodgedFake && (
                      <div className="text-[11px] font-black text-[#FEF08A] mt-0.5">
                        {`${t.emoji} ${t.main}！`}
                      </div>
                    )}
                  </div>
                ) : isMiss ? (
                  <div className="px-3 py-1.5 rounded-2xl bg-[#334155] border-2 border-[#EF4444] text-white text-center shadow-lg">
                    <div className="text-sm sm:text-base font-black text-[#FCA5A5] leading-none">
                      {t.isFake ? 'どんぶり罠!' : cfg.missText}
                    </div>
                    <div className="text-[11px] font-bold text-slate-200 mt-0.5">
                      {t.emoji} {t.main}
                    </div>
                  </div>
                ) : theme === 'shinkansen' ? (
                  <div className="flex items-center gap-1 px-2.5 py-1 rounded-r-full rounded-l-xl bg-white border-3 border-[#1E293B] shadow-md">
                    <span className="h-2.5 w-8 rounded-full bg-[#0284C7]" />
                    <span className="text-xl leading-none">🚅</span>
                  </div>
                ) : theme === 'peach' ? (
                  <div
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-2xl border-3 border-[#1E293B] shadow-md ${
                      t.isFake ? 'bg-[#FEE2E2]' : 'bg-[#FFFDF7]'
                    }`}
                  >
                    <span className="text-2xl leading-none">
                      {t.isFake ? '🥣' : t.variant === 'big_peach_2' ? '👶🍑' : '🍑'}
                    </span>
                    <div className="leading-tight text-left">
                      <div
                        className={`text-[9px] font-black leading-none ${
                          t.isFake ? 'text-[#DC2626]' : 'text-[#EA580C]'
                        }`}
                      >
                        {t.isFake ? 'ハズレ！押すな' : t.cueLabel || t.sub}
                      </div>
                      <div className="text-sm font-black text-[#1E293B] leading-none mt-0.5">
                        {t.isFake ? 'どんぶり' : `${t.emoji} ${t.main}`}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white border-3 border-[#1E293B] flex items-center justify-center text-2xl sm:text-3xl shadow-md -mb-2 z-10">
                      {theme === 'fireworks'
                        ? t.variant === 'firework_ignite'
                          ? '🔥'
                          : '🎆'
                        : '⚾'}
                    </div>
                    <div
                      className={`px-3 py-1.5 rounded-2xl border-3 border-[#1E293B] shadow-[0_3px_0_#1E293B] text-center min-w-[116px] max-w-[198px] ${
                        roundType === 'sync'
                          ? t.owner === 1
                            ? 'bg-[#E0F2FE]'
                            : 'bg-[#FFE4E6]'
                          : 'bg-[#FFFDF7]'
                      }`}
                    >
                      <div className="text-[10px] font-black text-[#EA580C] leading-none truncate">
                        {t.cueLabel ? `${t.cueLabel} · ` : roundType === 'sync' ? `${t.owner}P：` : ''}
                        {t.sub}
                      </div>
                      <div className="text-base sm:text-lg font-black text-[#1E293B] leading-tight truncate mt-0.5">
                        {t.emoji} {t.main}
                      </div>
                      <div className="text-[10px] font-bold text-slate-600 leading-none truncate">
                        {t.kana}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}

      {/* イントロ・フィーバー */}
      {phase === 'intro' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
          <div className="px-5 py-2.5 rounded-2xl bg-[#0F172A]/85 border-2 border-[#FACC15] text-center shadow-lg">
            <div className="text-base sm:text-xl font-black text-[#FEF08A]">
              ♪ もうすぐスタート！
            </div>
            <div className="text-xs font-bold text-white mt-0.5">
              {cfg.label} のルールでリズムにのろう！
            </div>
          </div>
        </div>
      )}

      {phase === 'fever' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
          <div className="px-6 py-3 rounded-2xl bg-[#EA580C]/95 border-3 border-[#FEF08A] text-center shadow-xl hai-pop">
            <div className="text-xl sm:text-2xl font-black text-[#FEF08A]">
              フィーバー連打タイム！
            </div>
            <div className="text-xs sm:text-sm font-black text-white tabular-nums mt-0.5">
              下の地図をどこでも連打！（いま {feverTaps} かい）
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
