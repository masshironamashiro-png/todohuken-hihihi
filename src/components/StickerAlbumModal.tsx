import React from 'react';
import { X } from 'lucide-react';
import { PREFECTURES, REGIONS } from '../data/prefectures';

interface StickerAlbumModalProps {
  unlockedStickers: string[];
  onClose: () => void;
}

export const StickerAlbumModal: React.FC<StickerAlbumModalProps> = ({
  unlockedStickers,
  onClose,
}) => {
  const unlockedSet = new Set(unlockedStickers);
  const subRegions = REGIONS.filter((r) => r.id !== 'all_japan');

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="日本地図ご当地シール帳"
    >
      <div className="toy-card w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden bg-[#FFFDF7]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b-2 border-[#1E293B] bg-[#FEF08A]">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-[#1E293B]">
              ご当地シール帳（ちょう）
            </h2>
            <p className="text-xs font-bold text-[#475569] tabular-nums">
              あつめたシール：{unlockedStickers.length} / {PREFECTURES.length} まい
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="toy-btn px-3 py-2 rounded-xl bg-white text-[#1E293B] flex items-center gap-1 text-xs font-black whitespace-nowrap shrink-0"
          >
            <X className="w-4 h-4" />
            <span>とじる</span>
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-5">
          {subRegions.map((reg) => {
            const prefs = PREFECTURES.filter((p) => p.region === reg.id);
            const gotCount = prefs.filter((p) => unlockedSet.has(p.id)).length;
            return (
              <div key={reg.id} className="space-y-2">
                <div className="flex items-baseline justify-between border-b border-slate-200 pb-1">
                  <h3 className="text-sm font-black text-[#1E293B]">
                    {reg.emoji} {reg.name}
                    <span className="text-[11px] font-bold text-slate-500 ml-1.5">
                      （{reg.kana}）
                    </span>
                  </h3>
                  <span className="text-xs font-black text-slate-600 tabular-nums">
                    {gotCount} / {prefs.length}
                  </span>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                  {prefs.map((p) => {
                    const isUnlocked = unlockedSet.has(p.id);
                    return (
                      <div
                        key={p.id}
                        className={`rounded-xl border-2 p-2 text-center transition-colors ${
                          isUnlocked
                            ? 'bg-white border-[#1E293B] shadow-[0_2px_0_#1E293B]'
                            : 'bg-slate-100 border-dashed border-slate-300 opacity-70'
                        }`}
                      >
                        <div className="text-2xl leading-none py-1">
                          {isUnlocked ? p.emoji : '❓'}
                        </div>
                        <div className="text-xs font-black text-[#1E293B] truncate">
                          {p.name}
                        </div>
                        <div className="text-[10px] font-bold text-slate-500 truncate">
                          {isUnlocked ? p.specialty : p.kana}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
