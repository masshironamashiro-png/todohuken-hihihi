import React from 'react';
import { Home, Play, RotateCcw } from 'lucide-react';
import { REGIONS, STAGES } from '../data/prefectures';
import { GameResultSummary } from './PlayScreen';

interface ResultScreenProps {
  summary: GameResultSummary;
  onRetry: () => void;
  onNextStage: () => void;
  onBackHome: () => void;
}

export const ResultScreen: React.FC<ResultScreenProps> = ({
  summary,
  onRetry,
  onNextStage,
  onBackHome,
}) => {
  const region = REGIONS.find((r) => r.id === summary.regionId) || REGIONS[0];
  const stage = STAGES.find((s) => s.id === summary.stageId) || STAGES[0];
  const starsText = '★'.repeat(summary.stars) + '☆'.repeat(3 - summary.stars);

  const headline =
    summary.stars === 3
      ? 'かんぺき！日本地図リズムマスター！'
      : summary.stars === 2
        ? 'すごい！ノリノリでクリア！'
        : 'ナイスチャレンジ！もう一回あそぼう！';

  return (
    <div className="min-h-screen w-full max-w-2xl mx-auto px-4 py-8 flex items-center justify-center">
      <div className="toy-card w-full p-6 sm:p-8 bg-white text-center space-y-5">
        <div className="space-y-1">
          <p className="text-xs font-black text-[#EA580C]">
            {region.emoji} {region.name} · {stage.title}
          </p>
          <h1 className="text-2xl sm:text-3xl font-black text-[#1E293B] [text-wrap:balance]">
            {headline}
          </h1>
        </div>

        <div
          className="text-5xl tracking-widest text-[#F59E0B] py-1"
          aria-label={`ほし ${summary.stars}こ`}
        >
          {starsText}
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border-2 border-[#1E293B] bg-[#FEF9C3] p-3">
            <div className="text-[11px] font-bold text-slate-600">スコア</div>
            <div className="text-xl sm:text-2xl font-black text-[#EA580C] tabular-nums">
              {summary.score}
            </div>
          </div>
          <div className="rounded-2xl border-2 border-[#1E293B] bg-[#DCFCE7] p-3">
            <div className="text-[11px] font-bold text-slate-600">せいかいりつ</div>
            <div className="text-xl sm:text-2xl font-black text-[#15803D] tabular-nums">
              {summary.accuracy}%
            </div>
          </div>
          <div className="rounded-2xl border-2 border-[#1E293B] bg-[#E0F2FE] p-3">
            <div className="text-[11px] font-bold text-slate-600">さいだいコンボ</div>
            <div className="text-xl sm:text-2xl font-black text-[#0369A1] tabular-nums">
              {summary.maxCombo}
            </div>
          </div>
        </div>

        {summary.clearedPrefIds.length > 0 && (
          <div className="rounded-2xl border-2 border-[#1E293B] bg-[#FFFBEB] px-4 py-3 text-xs font-black text-[#92400E]">
            ご当地シール帳に {summary.clearedPrefIds.length} けんのシールが登録されたよ！
          </div>
        )}

        {summary.missedPrefs.length > 0 && (
          <div className="rounded-2xl border-2 border-[#1E293B] bg-[#FFF1F2] p-4 text-left space-y-1.5">
            <div className="text-xs font-black text-[#BE123C]">
              おさらいメモ（つぎは ここはバッチリ！）
            </div>
            <ul className="space-y-1 text-xs font-bold text-[#1E293B]">
              {summary.missedPrefs.map((p) => (
                <li key={p.id}>
                  {p.emoji} {p.name}（{p.kana}） · 県庁：{p.capital}（{p.capitalKana}） · {p.specialty}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={onRetry}
            className="toy-btn py-3.5 px-4 rounded-2xl bg-[#FDE047] text-sm font-black text-[#1E293B] flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            <span>もういちど あそぶ</span>
          </button>
          <button
            type="button"
            onClick={onNextStage}
            className="toy-btn py-3.5 px-4 rounded-2xl bg-[#4ADE80] text-sm font-black text-[#1E293B] flex items-center justify-center gap-1.5"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>つぎの ステージへ</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onBackHome}
          className="toy-btn w-full py-3 rounded-2xl bg-slate-100 text-xs font-black text-[#334155] flex items-center justify-center gap-1.5"
        >
          <Home className="w-4 h-4" />
          <span>エリア・ステージえらびにもどる</span>
        </button>
      </div>
    </div>
  );
};
