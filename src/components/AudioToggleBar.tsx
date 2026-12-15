import React, { useEffect, useState } from 'react';
import { Music, Volume2, VolumeX } from 'lucide-react';
import {
  isBgmEnabled,
  isSfxEnabled,
  playTapSound,
  subscribeAudioSettings,
  toggleBgm,
  toggleSfx,
} from '../utils/soundFx.ts';

interface AudioToggleBarProps {
  compact?: boolean;
}

export const AudioToggleBar: React.FC<AudioToggleBarProps> = ({ compact = false }) => {
  const [bgmOn, setBgmOn] = useState(isBgmEnabled());
  const [sfxOn, setSfxOn] = useState(isSfxEnabled());

  useEffect(() => {
    return subscribeAudioSettings(() => {
      setBgmOn(isBgmEnabled());
      setSfxOn(isSfxEnabled());
    });
  }, []);

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        onClick={() => {
          const next = toggleBgm();
          if (next) playTapSound();
        }}
        title={bgmOn ? 'Matikan Musik Latar' : 'Nyalakan Musik Latar'}
        aria-label={bgmOn ? 'Matikan Musik Latar' : 'Nyalakan Musik Latar'}
        className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border-2 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
          bgmOn
            ? 'bg-[#FBBF24] border-[#2B1810] text-[#2B1810] shadow-[0_2px_0_#A56704]'
            : 'bg-[#3A2213] border-[#6F4528] text-[#F4E4C9]/75'
        }`}
      >
        <Music className={`w-3.5 h-3.5 ${bgmOn ? 'animate-pulse' : ''}`} />
        {!compact && <span className="hidden sm:inline">{bgmOn ? 'Musik ON' : 'Musik OFF'}</span>}
      </button>

      <button
        type="button"
        onClick={() => toggleSfx()}
        title={sfxOn ? 'Matikan Efek Suara' : 'Nyalakan Efek Suara'}
        aria-label={sfxOn ? 'Matikan Efek Suara' : 'Nyalakan Efek Suara'}
        className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border-2 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
          sfxOn
            ? 'bg-[#2EBD6B] border-[#136B37] text-[#FFFDF8] shadow-[0_2px_0_#136B37]'
            : 'bg-[#3A2213] border-[#6F4528] text-[#F4E4C9]/75'
        }`}
      >
        {sfxOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
        {!compact && <span className="hidden sm:inline">{sfxOn ? 'Suara ON' : 'Suara OFF'}</span>}
      </button>
    </div>
  );
};
