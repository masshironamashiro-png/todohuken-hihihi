import React from 'react';
import { OKINAWA_INSET_BOX, PREFECTURES, REGIONS } from '../data/prefectures';
import { RegionId } from '../types/game';

export interface TileFlash {
  tileId: string;
  kind: 'perfect' | 'good' | 'miss';
  nonce: number;
}

interface JapanMapBoardProps {
  selectedRegionId: RegionId;
  zoomRegionId: Exclude<RegionId, 'all_japan'> | null;
  guideTileId: string | null;
  syncGuides?: { tileId: string; owner: 1 | 2 }[];
  flashMap: Record<string, TileFlash['kind']>;
  isPractice: boolean;
  isFever: boolean;
  beatPulseKey: number;
  warpLabel?: string | null;
  holdingTileId?: string | null;
  onTileTap: (tileId: string, kind: 'region' | 'pref', clientX: number, clientY: number) => void;
  onTileRelease?: (tileId: string, kind: 'region' | 'pref', clientX: number, clientY: number) => void;
}

const ALL_JAPAN_REGION_META: {
  id: Exclude<RegionId, 'all_japan'>;
  label: string;
  lx: number;
  ly: number;
  color: string;
}[] = [
  { id: 'hokkaido_tohoku', label: '北海道・東北', lx: 765, ly: 268, color: '#7DD3FC' },
  { id: 'kanto', label: '関東', lx: 696, ly: 536, color: '#FDBA74' },
  { id: 'chubu', label: '中部', lx: 612, ly: 518, color: '#86EFAC' },
  { id: 'kinki', label: '近畿', lx: 532, ly: 590, color: '#D8B4FE' },
  { id: 'chugoku', label: '中国', lx: 432, ly: 576, color: '#F9A8D4' },
  { id: 'shikoku', label: '四国', lx: 454, ly: 630, color: '#FDE047' },
  { id: 'kyushu_okinawa', label: '九州・沖縄', lx: 318, ly: 678, color: '#67E8F9' },
];

export const JapanMapBoard: React.FC<JapanMapBoardProps> = ({
  selectedRegionId,
  zoomRegionId,
  guideTileId,
  syncGuides = [],
  flashMap,
  isPractice,
  isFever,
  beatPulseKey,
  warpLabel,
  holdingTileId,
  onTileTap,
  onTileRelease,
}) => {
  const isAllJapanRegionStep = selectedRegionId === 'all_japan' && !zoomRegionId;
  const activeRegionId =
    selectedRegionId === 'all_japan' ? zoomRegionId || 'all_japan' : selectedRegionId;
  const activeRegion = REGIONS.find((r) => r.id === activeRegionId) || REGIONS[0];

  const vbWidth = Number(activeRegion.viewBox.split(' ')[2]);
  const baseFontSize = vbWidth > 320 ? 14 : vbWidth > 180 ? 9.2 : 6.4;

  const showOkinawaInset =
    isAllJapanRegionStep || activeRegionId === 'kyushu_okinawa' || activeRegionId === 'all_japan';

  const getGuideClass = (tileId: string): string => {
    const syncEntry = syncGuides.find((s) => s.tileId === tileId);
    if (syncEntry) {
      return syncEntry.owner === 1 ? 'is-p1-guide' : 'is-p2-guide';
    }
    if (guideTileId === tileId) return 'is-guide';
    return '';
  };

  const getFlashClass = (tileId: string): string => {
    if (holdingTileId === tileId) return 'is-guide';
    const f = flashMap[tileId];
    if (!f) return '';
    return f === 'perfect' ? 'is-hit-perfect' : f === 'good' ? 'is-hit-good' : 'is-hit-miss';
  };

  const targetPrefs = PREFECTURES.filter((p) => p.region === activeRegionId);

  return (
    <div
      className={`relative w-full h-full flex items-center justify-center rounded-2xl border-2 border-[#1E293B]/20 overflow-hidden transition-colors duration-300 ${
        isFever
          ? 'bg-gradient-to-br from-[#FEF08A] via-[#FDE68A] to-[#BAE6FD]'
          : 'bg-[#D6F0FF]'
      }`}
    >
      {/* 全国リミックス用ワープバナー */}
      {warpLabel && (
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1 rounded-full bg-[#1E293B] text-[#FEF08A] text-xs font-black border-2 border-white shadow-md whitespace-nowrap pointer-events-none">
          {warpLabel}
        </div>
      )}

      <div key={beatPulseKey} className="w-full h-full flex items-center justify-center map-beat-pulse">
        <svg
          viewBox={activeRegion.viewBox}
          className="w-full h-full max-h-[540px] select-none touch-manipulation"
          aria-label="日本の都道府県地図"
        >
          {/* 沖縄インセット枠（九州の左下に配置） */}
          {showOkinawaInset && (
            <g
              pointerEvents={isAllJapanRegionStep ? 'auto' : 'none'}
              onPointerDown={(e) => {
                if (!isAllJapanRegionStep) return;
                e.preventDefault();
                onTileTap('kyushu_okinawa', 'region', e.clientX, e.clientY);
              }}
              className={isAllJapanRegionStep ? 'cursor-pointer' : ''}
            >
              <rect
                x={OKINAWA_INSET_BOX.x}
                y={OKINAWA_INSET_BOX.y}
                width={OKINAWA_INSET_BOX.w}
                height={OKINAWA_INSET_BOX.h}
                rx={10}
                fill="#E0F7FA"
                fillOpacity="0.65"
                stroke="#0284C7"
                strokeWidth={isAllJapanRegionStep ? 2.4 : 1.5}
                strokeDasharray="4 3"
              />
              <text
                x={OKINAWA_INSET_BOX.x + 8}
                y={OKINAWA_INSET_BOX.y + 11}
                fontSize={isAllJapanRegionStep ? 10 : 6.2}
                fontWeight="900"
                fill="#0369A1"
                pointerEvents="none"
              >
                沖縄（おきなわ）
              </text>
            </g>
          )}

          {isAllJapanRegionStep ? (
            <>
              {/* 第1段階：地方ごとの都道府県シルエットをグループ化して正確にタップ判定 */}
              {ALL_JAPAN_REGION_META.map((rb) => {
                const cls = `pref-group ${getGuideClass(rb.id)} ${getFlashClass(rb.id)}`;
                const regPrefs = PREFECTURES.filter((p) => p.region === rb.id);
                return (
                  <g
                    key={rb.id}
                    className={cls}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onTileTap(rb.id, 'region', e.clientX, e.clientY);
                    }}
                  >
                    {regPrefs.map((p) => (
                      <path
                        key={p.id}
                        d={p.path}
                        fill={isFever ? '#FEF08A' : rb.color}
                        className="pref-shape"
                      />
                    ))}
                  </g>
                );
              })}

              {/* 地方名ラベル（常に最前面で読みやすく・タップ邪魔しない） */}
              {ALL_JAPAN_REGION_META.map((rb) => (
                <g key={`lbl_${rb.id}`} pointerEvents="none">
                  <rect
                    x={rb.lx - rb.label.length * 10 - 10}
                    y={rb.ly - 14}
                    width={rb.label.length * 20 + 20}
                    height={26}
                    rx={8}
                    fill="#FFFFFF"
                    fillOpacity={0.9}
                    stroke="#1E293B"
                    strokeWidth={2}
                  />
                  <text
                    x={rb.lx}
                    y={rb.ly}
                    fontSize={16}
                    fontWeight="900"
                    fill="#1E293B"
                    textAnchor="middle"
                    dominantBaseline="central"
                  >
                    {rb.label}
                  </text>
                </g>
              ))}
            </>
          ) : (
            <>
              {/* 隣接地方の都道府県を薄く表示して位置関係を保ち続ける */}
              {PREFECTURES.filter((p) => p.region !== activeRegionId).map((p) => (
                <path
                  key={p.id}
                  d={p.path}
                  fill="#F1F5F9"
                  stroke="#94A3B8"
                  strokeWidth={0.9}
                  opacity={0.78}
                  pointerEvents="none"
                />
              ))}

              {/* 補助ヒットサークルを背面に配置（埼玉や東京など隣接県の本体ポリゴンを絶対に隠さない） */}
              {targetPrefs
                .filter((p) => p.hitRadius)
                .map((p) => (
                  <circle
                    key={`hit_${p.id}`}
                    cx={p.lx}
                    cy={p.ly}
                    r={p.hitRadius}
                    className="pref-hit-helper cursor-pointer"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onTileTap(p.id, 'pref', e.clientX, e.clientY);
                    }}
                    onPointerUp={(e) => {
                      if (!onTileRelease) return;
                      e.preventDefault();
                      onTileRelease(p.id, 'pref', e.clientX, e.clientY);
                    }}
                  />
                ))}

              {/* ターゲット地方の都道府県（本体ポリゴンが最前面で正確に反応） */}
              {targetPrefs.map((p) => {
                const cls = `pref-group ${getGuideClass(p.id)} ${getFlashClass(p.id)}`;
                const syncEntry = syncGuides.find((s) => s.tileId === p.id);
                return (
                  <g
                    key={p.id}
                    className={cls}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onTileTap(p.id, 'pref', e.clientX, e.clientY);
                    }}
                    onPointerUp={(e) => {
                      if (!onTileRelease) return;
                      e.preventDefault();
                      onTileRelease(p.id, 'pref', e.clientX, e.clientY);
                    }}
                  >
                    <path
                      d={p.path}
                      fill={isFever ? '#FEF08A' : p.color}
                      className="pref-shape"
                    />
                    <text
                      x={p.lx}
                      y={p.ly}
                      className="pref-label"
                      fontSize={baseFontSize}
                      opacity={isPractice ? 0.98 : 0.85}
                    >
                      {p.name}
                    </text>
                    {syncEntry && (
                      <text
                        x={p.lx}
                        y={p.ly - baseFontSize * 1.15}
                        fontSize={baseFontSize * 0.95}
                        fontWeight="900"
                        textAnchor="middle"
                        fill={syncEntry.owner === 1 ? '#0369A1' : '#BE123C'}
                        stroke="#FFFFFF"
                        strokeWidth="1.8"
                        paintOrder="stroke"
                        pointerEvents="none"
                      >
                        {syncEntry.owner === 1 ? '1P' : '2P'}
                      </text>
                    )}
                  </g>
                );
              })}
            </>
          )}
        </svg>
      </div>
    </div>
  );
};
