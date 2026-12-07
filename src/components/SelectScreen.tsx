import React, { useEffect, useState } from 'react';
import { BookOpen, Mic, MicOff, Music, Play, Square, User, Users, Volume2, VolumeX } from 'lucide-react';
import { musicEngine } from '../audio/MusicEngine';
import { REGIONS, STAGES } from '../data/prefectures';
import { SONGS } from '../data/songs';
import { PlayMode, RegionId, SpeedMode } from '../types/game';

interface SelectScreenProps {
  selectedRegionId: RegionId;
  playMode: PlayMode;
  speedMode: SpeedMode;
  savedStars: Record<string, number>;
  unlockedStickersCount: number;
  muted: boolean;
  voiceEnabled: boolean;
  onSelectRegion: (regionId: RegionId) => void;
  onSelectPlayMode: (mode: PlayMode) => void;
  onSelectSpeedMode: (speed: SpeedMode) => void;
  onStartStage: (regionId: RegionId, stageId: number) => void;
  onOpenAlbum: () => void;
  onToggleMute: () => void;
  onToggleVoice: () => void;
}

const PLAY_MODE_OPTIONS: {
  id: PlayMode;
  label: string;
  sub: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'solo',
    label: '1人でプレイ',
    sub: 'リズムにのって日本地図マスター！',
    icon: <User className="w-4 h-4" />,
  },
  {
    id: 'coop_relay',
    label: '2人でバトン交代',
    sub: '1Pと2Pが交互にタッチして協力！',
    icon: <Users className="w-4 h-4" />,
  },
  {
    id: 'coop_sync',
    label: '2人でシンクロ協力',
    sub: 'ふたり同時タッチで2倍スコア！',
    icon: <Users className="w-4 h-4" />,
  },
];

const SPEED_OPTIONS: { id: SpeedMode; label: string }[] = [
  { id: 'slow', label: '🐢 ゆっくり' },
  { id: 'normal', label: '🏃 ふつう' },
  { id: 'fast', label: '⚡ はやい' },
];

export const SelectScreen: React.FC<SelectScreenProps> = ({
  selectedRegionId,
  playMode,
  speedMode,
  savedStars,
  unlockedStickersCount,
  muted,
  voiceEnabled,
  onSelectRegion,
  onSelectPlayMode,
  onSelectSpeedMode,
  onStartStage,
  onOpenAlbum,
  onToggleMute,
  onToggleVoice,
}) => {
  const [previewPlaying, setPreviewPlaying] = useState(false);

  const totalStars = Object.values(savedStars).reduce((a, b) => a + (Number(b) || 0), 0);
  const currentRegion = REGIONS.find((r) => r.id === selectedRegionId) || REGIONS[1];
  const currentSong = SONGS[currentRegion.id];

  const speedMult = speedMode === 'slow' ? 0.85 : speedMode === 'fast' ? 1.14 : 1;

  useEffect(() => {
    return () => {
      musicEngine.stop();
    };
  }, []);

  const handleTogglePreview = () => {
    if (previewPlaying) {
      musicEngine.stop();
      setPreviewPlaying(false);
    } else {
      musicEngine.ensureContext();
      musicEngine.startPreview(currentSong, 3);
      setPreviewPlaying(true);
    }
  };

  const handlePickRegion = (regId: RegionId) => {
    if (previewPlaying) {
      musicEngine.stop();
      setPreviewPlaying(false);
    }
    onSelectRegion(regId);
  };

  const handleStart = (regId: RegionId, stageId: number) => {
    if (previewPlaying) {
      musicEngine.stop();
      setPreviewPlaying(false);
    }
    onStartStage(regId, stageId);
  };

  return (
    <div className="min-h-screen w-full max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col gap-4">
      {/* ヒーローヘッダー */}
      <header className="toy-card p-4 sm:p-5 bg-gradient-to-r from-[#FF8A65] via-[#FFD54F] to-[#4FC3F7]">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <p className="text-xs font-black text-[#1E293B] tracking-wide">
              名曲アレンジ × リズム天国風のりのり日本地図！
            </p>
            <h1 className="text-2xl sm:text-3xl font-black text-[#1E293B] leading-tight mt-0.5 [text-wrap:balance]">
              リズムで日本地図！都道府県ビート
            </h1>
            <p className="text-xs sm:text-sm font-bold text-[#1E293B]/90 mt-1">
              おてほんをきいて → 「はいっ！」のまをとって → みんなでタッチ！
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAlbum}
              className="toy-btn px-3.5 py-2 rounded-xl bg-white text-[#1E293B] text-xs font-black flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-4 h-4 text-[#EA580C]" />
              <span className="tabular-nums">シール帳 {unlockedStickersCount}/47</span>
            </button>

            <button
              type="button"
              onClick={onToggleVoice}
              className={`toy-btn px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1 whitespace-nowrap shrink-0 ${
                voiceEnabled ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-slate-100 text-slate-600'
              }`}
              title="県名のよみあげボイス"
            >
              {voiceEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              <span>こえ {voiceEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              className={`toy-btn px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1 whitespace-nowrap shrink-0 ${
                !muted ? 'bg-white text-[#1E293B]' : 'bg-rose-100 text-rose-700'
              }`}
              title="おんがく・効果音"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span>{muted ? 'ミュート' : 'おと ON'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* あそびかた＆スピード設定 */}
      <section className="toy-card p-3.5 sm:p-4 bg-white space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-black text-[#1E293B]">
            あそびかた（1人でも ともだちと2人でも！）
          </h2>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border-2 border-[#1E293B]">
              {SPEED_OPTIONS.map((sp) => {
                const active = speedMode === sp.id;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => onSelectSpeedMode(sp.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#FEF08A] text-[#1E293B] border border-[#1E293B]'
                        : 'text-slate-600 hover:text-[#1E293B]'
                    }`}
                  >
                    {sp.label}
                  </button>
                );
              })}
            </div>
            <span className="text-xs font-black text-[#B45309] tabular-nums">
              星 {totalStars} / 96
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {PLAY_MODE_OPTIONS.map((opt) => {
            const active = playMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectPlayMode(opt.id)}
                className={`toy-btn px-3.5 py-2.5 rounded-2xl text-left flex items-center gap-2.5 ${
                  active
                    ? 'bg-[#FEF08A] ring-2 ring-[#EA580C]'
                    : 'bg-slate-50 hover:bg-slate-100'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl border-2 border-[#1E293B] flex items-center justify-center shrink-0 ${
                    active ? 'bg-[#FB923C] text-white' : 'bg-white text-[#1E293B]'
                  }`}
                >
                  {opt.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-black text-[#1E293B] truncate">{opt.label}</div>
                  <div className="text-[11px] font-bold text-slate-600 truncate">{opt.sub}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* メイン2カラム（スマホは縦積み・タブレット/PCは左右並び） */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch flex-1">
        {/* 左：地方えらび */}
        <section className="toy-card p-4 lg:col-span-6 flex flex-col justify-between bg-white">
          <div>
            <h2 className="text-base font-black text-[#1E293B] mb-1">
              1. エリア（地方）を えらぼう
            </h2>
            <p className="text-xs font-bold text-slate-500 mb-3">
              8エリア＋全国すべて、ぜんぶちがう名曲アレンジだよ！
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 flex-1">
            {REGIONS.map((reg) => {
              const isSelected = reg.id === selectedRegionId;
              let regStars = 0;
              STAGES.forEach((st) => {
                regStars += savedStars[`${reg.id}_${st.id}`] || 0;
              });
              const song = SONGS[reg.id];

              return (
                <button
                  key={reg.id}
                  type="button"
                  onClick={() => handlePickRegion(reg.id)}
                  style={{ backgroundColor: reg.color }}
                  className={`toy-btn p-3 rounded-2xl text-left flex flex-col justify-between min-h-[82px] ${
                    isSelected ? 'ring-3 ring-[#EA580C] scale-[1.01]' : 'opacity-90 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="text-xl leading-none">{reg.emoji}</span>
                    <span className="text-[11px] font-black text-[#1E293B] tabular-nums">
                      ★ {regStars}/12
                    </span>
                  </div>
                  <div className="mt-1.5">
                    <div className="text-xs sm:text-sm font-black text-[#1E293B] leading-tight">
                      {reg.name}
                    </div>
                    <div className="text-[10px] font-bold text-[#334155] truncate mt-0.5">
                      ♪ {song.motifLabel}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 右：えらんだ地方の楽曲＆ステージ1〜4 */}
        <section className="toy-card p-4 lg:col-span-6 flex flex-col bg-[#FFFDF7]">
          <div className="pb-3 mb-3 border-b-2 border-slate-200 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-slate-500 truncate">
                {currentRegion.kana} · {currentSong.motifLabel}
              </p>
              <h2 className="text-lg sm:text-xl font-black text-[#1E293B] truncate">
                {currentRegion.emoji} {currentRegion.name}
              </h2>
              <p className="text-xs font-black text-[#EA580C] mt-0.5 truncate">
                ♪ {currentSong.title}
                <span className="text-slate-500 font-bold ml-1.5">（{currentSong.subtitle}）</span>
              </p>
            </div>

            <button
              type="button"
              onClick={handleTogglePreview}
              className={`toy-btn px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                previewPlaying
                  ? 'bg-[#FB7185] text-white'
                  : 'bg-[#E0F2FE] text-[#0369A1]'
              }`}
            >
              {previewPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Music className="w-3.5 h-3.5" />}
              <span>{previewPlaying ? 'ていし' : 'きいてみる'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 flex-1">
            {STAGES.map((st) => {
              const starCount = savedStars[`${currentRegion.id}_${st.id}`] || 0;
              const bpm = Math.round((currentSong.baseBpm + st.bpmOffset) * speedMult);
              const starsStr = '★'.repeat(starCount) + '☆'.repeat(3 - starCount);

              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleStart(currentRegion.id, st.id)}
                  className="toy-btn w-full px-4 py-3 rounded-2xl bg-white hover:bg-[#FEF9C3] text-left flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-sm sm:text-base font-black text-[#1E293B]">
                        {st.title}
                      </span>
                      <span className="text-[11px] font-bold text-[#0284C7]">
                        {st.arrangeLabel}
                      </span>
                      <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                        BPM {bpm}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-600 mt-0.5 truncate">
                      {st.desc}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className="text-base font-black text-[#F59E0B] tracking-tight tabular-nums"
                      aria-label={`ほし ${starCount}こ`}
                    >
                      {starsStr}
                    </span>
                    <span className="px-3 py-1.5 rounded-xl bg-[#22C55E] border-2 border-[#1E293B] text-[#1E293B] text-xs font-black flex items-center gap-1 whitespace-nowrap">
                      <Play className="w-3.5 h-3.5 fill-current" />
                      あそぶ
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
