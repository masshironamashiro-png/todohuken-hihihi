import React from 'react';
import { CharacterMood, PlayMode } from '../types/game';

interface BeatCharacterProps {
  beatTick: number;
  mood: CharacterMood;
  playMode: PlayMode;
  activeOwner: 1 | 2 | 'both';
  isFever: boolean;
}

const SingleMascot: React.FC<{
  player: 1 | 2;
  beatTick: number;
  mood: CharacterMood;
  isActiveTurn: boolean;
  isFever: boolean;
}> = ({ player, beatTick, mood, isActiveTurn, isFever }) => {
  const isP1 = player === 1;
  const bodyColor = isP1 ? '#38BDF8' : '#FB7185';
  const hatColor = isP1 ? '#0284C7' : '#E11D48';
  const cheekColor = isP1 ? '#FDE047' : '#FDBA74';

  const tiltDeg = beatTick % 2 === 0 ? -5 : 5;
  const bounceClass = beatTick > 0 ? 'beat-bounce' : '';

  const showHappy = isFever || mood.state === 'happy' || mood.state === 'fever';
  const showOops = mood.state === 'oops';

  return (
    <div
      className={`relative flex flex-col items-center transition-opacity duration-150 ${
        isActiveTurn ? 'opacity-100 scale-100' : 'opacity-55 scale-95'
      }`}
    >
      <div
        key={beatTick}
        className={bounceClass}
        style={{ transform: `rotate(${showOops ? -8 : tiltDeg}deg)` }}
      >
        <svg width="62" height="62" viewBox="0 0 64 64" aria-hidden="true">
          {/* Fever Aura */}
          {isFever && (
            <circle
              cx="32"
              cy="34"
              r="28"
              fill="none"
              stroke="#FACC15"
              strokeWidth="2.5"
              strokeDasharray="5 4"
            />
          )}

          {/* Arms + Taiko Drumsticks / Tambourine */}
          {showHappy ? (
            <>
              <path d="M12 36 Q4 20 14 14" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" fill="none" />
              <path d="M52 36 Q60 20 50 14" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" fill="none" />
              {/* Cheer sticks */}
              <line x1="14" y1="14" x2="8" y2="6" stroke="#FACC15" strokeWidth="3.2" strokeLinecap="round" />
              <line x1="50" y1="14" x2="56" y2="6" stroke="#FACC15" strokeWidth="3.2" strokeLinecap="round" />
            </>
          ) : showOops ? (
            <>
              <path d="M12 38 Q6 46 12 52" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" fill="none" />
              <path d="M52 38 Q58 46 52 52" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" fill="none" />
            </>
          ) : (
            <>
              <path d="M12 38 Q5 33 8 26" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" fill="none" />
              <path d="M52 38 Q59 33 56 26" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" fill="none" />
              <circle cx="7" cy="24" r="3" fill="#FDE047" stroke="#1E293B" strokeWidth="1.6" />
              <circle cx="57" cy="24" r="3" fill="#FDE047" stroke="#1E293B" strokeWidth="1.6" />
            </>
          )}

          {/* Body */}
          <rect x="14" y="20" width="36" height="34" rx="16" fill={bodyColor} stroke="#1E293B" strokeWidth="3" />

          {/* Cap / Beret */}
          {isP1 ? (
            <>
              <path d="M14 24 Q32 6 50 24 Z" fill={hatColor} stroke="#1E293B" strokeWidth="2.8" />
              <path d="M36 22 L54 24" stroke="#1E293B" strokeWidth="3.5" strokeLinecap="round" />
            </>
          ) : (
            <>
              <ellipse cx="32" cy="17" rx="17" ry="8" fill={hatColor} stroke="#1E293B" strokeWidth="2.8" />
              <circle cx="32" cy="10" r="3" fill="#FDE047" stroke="#1E293B" strokeWidth="2" />
            </>
          )}

          {/* Face */}
          <rect x="19" y="25" width="26" height="19" rx="9" fill="#FFFBEB" />

          {/* Cheeks */}
          <circle cx="23" cy="37" r="2.6" fill={cheekColor} opacity="0.85" />
          <circle cx="41" cy="37" r="2.6" fill={cheekColor} opacity="0.85" />

          {/* Eyes & Mouth */}
          {showOops ? (
            <>
              <path d="M23 31 L27 34 M27 31 L23 34" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M37 31 L41 34 M41 31 L37 34" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M27 40 Q32 36 37 40" stroke="#1E293B" strokeWidth="2.2" fill="none" strokeLinecap="round" />
              <path d="M51 22 Q55 28 51 31 Q47 28 51 22 Z" fill="#38BDF8" stroke="#1E293B" strokeWidth="1.4" />
            </>
          ) : showHappy ? (
            <>
              <path d="M23 33 Q25.5 29 28 33" stroke="#1E293B" strokeWidth="2.3" fill="none" strokeLinecap="round" />
              <path d="M36 33 Q38.5 29 41 33" stroke="#1E293B" strokeWidth="2.3" fill="none" strokeLinecap="round" />
              <path d="M27 37 Q32 43 37 37 Z" fill="#EF4444" stroke="#1E293B" strokeWidth="1.6" />
            </>
          ) : (
            <>
              <circle cx="25.5" cy="33" r="2.2" fill="#1E293B" />
              <circle cx="38.5" cy="33" r="2.2" fill="#1E293B" />
              <path d="M28 38 Q32 41 36 38" stroke="#1E293B" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            </>
          )}
        </svg>
      </div>
      <span
        className={`text-[10px] font-black px-1.5 py-0.5 rounded-md border border-[#1E293B] -mt-1 ${
          isP1 ? 'bg-[#E0F2FE] text-[#0369A1]' : 'bg-[#FFE4E6] text-[#BE123C]'
        }`}
      >
        {isP1 ? '1P タビまる' : '2P コッコ'}
      </span>
    </div>
  );
};

export const BeatCharacter: React.FC<BeatCharacterProps> = ({
  beatTick,
  mood,
  playMode,
  activeOwner,
  isFever,
}) => {
  const isCoop = playMode !== 'solo';

  return (
    <div className="flex items-center justify-center gap-3">
      <SingleMascot
        player={1}
        beatTick={beatTick}
        mood={mood}
        isActiveTurn={!isCoop || activeOwner === 1 || activeOwner === 'both'}
        isFever={isFever}
      />
      {isCoop && (
        <SingleMascot
          player={2}
          beatTick={beatTick + 1}
          mood={mood}
          isActiveTurn={activeOwner === 2 || activeOwner === 'both'}
          isFever={isFever}
        />
      )}
    </div>
  );
};
