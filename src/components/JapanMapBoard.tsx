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
  onTileTap: (tileId: string, kind: 'region' | 'pref', clientX: number, clientY: number) => void;
}

const ALL_JAPAN_REGION_BOXES: {
  id: Exclude<RegionId, 'all_japan'>;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}[] = [
  { id: 'hokkaido_tohoku', label: '北海道・東北', x: 675, y: 100, w: 295, h: 395, color: '#7DD3FC' },
  { id: 'kanto', label: '関東', x: 632, y: 486, w: 102, h: 120, color: '#FDBA74' },
  { id: 'chubu', label: '中部', x: 540, y: 432, w: 145, h: 168, color: '#86EFAC' },
  { id: 'kinki', label: '近畿', x: 480, y: 540, w: 105, h: 110, color: '#D8B4FE' },
  { id: 'chugoku', label: '中国', x: 360, y: 532, w: 132, h: 92, color: '#F9A8D4' },
  { id: 'shikoku', label: '四国', x: 410, y: 600, w: 86, h: 66, color: '#FDE047' },
  { id: 'kyushu_okinawa', label: '九州・沖縄', x: 196, y: 606, w: 202, h: 162, color: '#67E8F9' },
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
  onTileTap,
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
    const f = flashMap[tileId];
    if (!f) return '';
    return f === 'perfect' ? 'is-hit-perfect' : f === 'good' ? 'is-hit-good' : 'is-hit-miss';
  };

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
            <g pointerEvents="none">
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
              >
                沖縄（おきなわ）
              </text>
            </g>
          )}

          {isAllJapanRegionStep ? (
            <>
              {/* 背景の日本地図 */}
              {PREFECTURES.map((p) => (
                <path
                  key={p.id}
                  d={p.path}
                  fill={p.color}
                  opacity={0.82}
                  stroke="#475569"
                  strokeWidth={0.95}
                  pointerEvents="none"
                />
              ))}

              {/* 第1段階：地方ボックス */}
              {ALL_JAPAN_REGION_BOXES.map((rb) => {
                const cls = `pref-group ${getGuideClass(rb.id)} ${getFlashClass(rb.id)}`;
                return (
                  <g
                    key={rb.id}
                    className={cls}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onTileTap(rb.id, 'region', e.clientX, e.clientY);
                    }}
                  >
                    <rect
                      x={rb.x}
                      y={rb.y}
                      width={rb.w}
                      height={rb.h}
                      rx={18}
                      fill={rb.color}
                      fillOpacity={0.28}
                      stroke="#1E293B"
                      strokeWidth={3}
                      className="pref-shape"
                    />
                    <text
                      x={rb.x + rb.w / 2}
                      y={rb.y + rb.h / 2}
                      className="pref-label"
                      fontSize={22}
                    >
                      {rb.label}
                    </text>
                  </g>
                );
              })}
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

              {/* ターゲット地方の都道府県（タップ可能） */}
              {PREFECTURES.filter((p) => p.region === activeRegionId).map((p) => {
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
                  >
                    <path
                      d={p.path}
                      fill={isFever ? '#FEF08A' : p.color}
                      className="pref-shape"
                    />
                    {p.hitRadius && (
                      <circle
                        cx={p.lx}
                        cy={p.ly}
                        r={p.hitRadius}
                        className="pref-hit-helper"
                      />
                    )}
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
