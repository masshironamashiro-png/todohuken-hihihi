import { useState } from 'react';
import { musicEngine } from './audio/MusicEngine';
import { GameResultSummary, PlayScreen } from './components/PlayScreen';
import { ResultScreen } from './components/ResultScreen';
import { SelectScreen } from './components/SelectScreen';
import { StickerAlbumModal } from './components/StickerAlbumModal';
import { PlayMode, RegionId, ScreenState, SpeedMode } from './types/game';

const STARS_SAVE_KEY = 'rhythm_japan_map_v6_stars';
const STICKERS_SAVE_KEY = 'rhythm_japan_map_v6_stickers';

function loadSavedStars(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(STARS_SAVE_KEY) || '{}');
  } catch {
    return {};
  }
}

function loadSavedStickers(): string[] {
  try {
    const arr = JSON.parse(localStorage.getItem(STICKERS_SAVE_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [screen, setScreen] = useState<ScreenState>('select');
  const [selectedRegionId, setSelectedRegionId] = useState<RegionId>('kanto');
  const [selectedStageId, setSelectedStageId] = useState<number>(1);
  const [playMode, setPlayMode] = useState<PlayMode>('solo');
  const [speedMode, setSpeedMode] = useState<SpeedMode>('normal');

  const [savedStars, setSavedStars] = useState<Record<string, number>>(loadSavedStars);
  const [unlockedStickers, setUnlockedStickers] = useState<string[]>(loadSavedStickers);
  const [lastResult, setLastResult] = useState<GameResultSummary | null>(null);
  const [albumOpen, setAlbumOpen] = useState(false);

  const [muted, setMuted] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [playRunKey, setPlayRunKey] = useState(0);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    musicEngine.setMuted(next);
  };

  const handleToggleVoice = () => {
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    musicEngine.setVoiceEnabled(next);
    if (next) musicEngine.playUiTap();
  };

  const handleStartStage = (regionId: RegionId, stageId: number) => {
    musicEngine.ensureContext();
    musicEngine.playUiTap();
    setSelectedRegionId(regionId);
    setSelectedStageId(stageId);
    setPlayRunKey((k) => k + 1);
    setScreen('play');
  };

  const handleFinishStage = (summary: GameResultSummary) => {
    setLastResult(summary);

    const starKey = `${summary.regionId}_${summary.stageId}`;
    setSavedStars((prev) => {
      const nextStars = Math.max(prev[starKey] || 0, summary.stars);
      const updated = { ...prev, [starKey]: nextStars };
      try {
        localStorage.setItem(STARS_SAVE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }
      return updated;
    });

    if (summary.clearedPrefIds.length > 0) {
      setUnlockedStickers((prev) => {
        const merged = Array.from(new Set([...prev, ...summary.clearedPrefIds]));
        try {
          localStorage.setItem(STICKERS_SAVE_KEY, JSON.stringify(merged));
        } catch {
          // Ignore storage errors
        }
        return merged;
      });
    }

    setScreen('result');
  };

  return (
    <div className="min-h-screen w-full">
      {screen === 'select' && (
        <SelectScreen
          selectedRegionId={selectedRegionId}
          playMode={playMode}
          speedMode={speedMode}
          savedStars={savedStars}
          unlockedStickersCount={unlockedStickers.length}
          muted={muted}
          voiceEnabled={voiceEnabled}
          onSelectRegion={(regId) => {
            musicEngine.ensureContext();
            musicEngine.playUiTap();
            setSelectedRegionId(regId);
          }}
          onSelectPlayMode={(mode) => {
            musicEngine.ensureContext();
            musicEngine.playUiTap();
            setPlayMode(mode);
          }}
          onSelectSpeedMode={(speed) => {
            musicEngine.ensureContext();
            musicEngine.playUiTap();
            setSpeedMode(speed);
          }}
          onStartStage={handleStartStage}
          onOpenAlbum={() => {
            musicEngine.ensureContext();
            musicEngine.playUiTap();
            setAlbumOpen(true);
          }}
          onToggleMute={handleToggleMute}
          onToggleVoice={handleToggleVoice}
        />
      )}

      {screen === 'play' && (
        <PlayScreen
          key={`${selectedRegionId}_${selectedStageId}_${playRunKey}`}
          regionId={selectedRegionId}
          stageId={selectedStageId}
          playMode={playMode}
          speedMode={speedMode}
          muted={muted}
          voiceEnabled={voiceEnabled}
          onToggleMute={handleToggleMute}
          onToggleVoice={handleToggleVoice}
          onQuit={() => setScreen('select')}
          onFinish={handleFinishStage}
        />
      )}

      {screen === 'result' && lastResult && (
        <ResultScreen
          summary={lastResult}
          onRetry={() => handleStartStage(lastResult.regionId, lastResult.stageId)}
          onNextStage={() => {
            const nextId = lastResult.stageId < 4 ? lastResult.stageId + 1 : 1;
            handleStartStage(lastResult.regionId, nextId);
          }}
          onBackHome={() => setScreen('select')}
        />
      )}

      {albumOpen && (
        <StickerAlbumModal
          unlockedStickers={unlockedStickers}
          onClose={() => {
            musicEngine.playUiTap();
            setAlbumOpen(false);
          }}
        />
      )}
    </div>
  );
}
