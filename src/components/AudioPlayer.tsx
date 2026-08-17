import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Play, Pause, Volume2, VolumeX, SkipBack, SkipForward, ShieldCheck } from 'lucide-react';
import { useAudioPlayer, sanitizePlaylist } from '../context/AudioPlayerContext';
import { useStore } from '../context/StoreContext';
import { formatArchiveUrl } from '../utils/formatArchiveUrl';
import { sanitizeTitle } from '../utils/sanitizeTitle';

export default function AudioPlayer() {
  const context = useAudioPlayer();
  const { currentTrack, isPlaying, volume, isMuted, playNext, playPrevious, togglePlay, setVolume, toggleMute, error, setIsPlaying } = context;
  const { isCryptoModalOpen } = useStore();
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const cleanupAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
      audioRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!currentTrack) {
      cleanupAudio();
      return;
    }

    cleanupAudio();
    const audio = new Audio();
    audio.crossOrigin = "anonymous";

    const setupAudio = async () => {
      try {
        let streamUrl = currentTrack.audioUrl;

        // Try proxy if Archive.org URL
        if (streamUrl.includes('archive.org')) {
          streamUrl = formatArchiveUrl(streamUrl);
        }

        audio.src = streamUrl;
        audio.volume = isMuted ? 0 : volume;

        audio.addEventListener('loadedmetadata', () => {
          setDuration(audio.duration);
          if (isPlaying) {
            const playPromise = audio.play();
            if (playPromise !== undefined) {
              playPromise.catch(e => {
                console.warn("Autoplay blocked:", e);
                setIsPlaying(false);
              });
            }
          }
        });

      } catch (e) {
        console.warn("Audio Setup Error:", e);
      }
    };

    setupAudio();

    audio.onended = playNext;
    
    audio.onerror = (e) => {
      console.warn("Audio Load Error:", e);
      cleanupAudio();
      setIsPlaying(false);
    };

    audioRef.current = audio;

    return cleanupAudio;
  }, [currentTrack]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  useEffect(() => {
    if (audioRef.current) {
      if (isPlaying) {
        const playPromise = audioRef.current.play();
        if (playPromise !== undefined) {
          playPromise.catch(e => {
            console.warn("Play error:", e);
            setIsPlaying(false);
          });
        }
      } else {
        audioRef.current.pause();
      }
    }
  }, [isPlaying]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isPlaying) {
      interval = setInterval(() => {
        if (audioRef.current) {
          setCurrentTime(audioRef.current.currentTime);
        }
      }, 100);
    }
    return () => clearInterval(interval);
  }, [isPlaying]);

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = val;
      setCurrentTime(val);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (isMuted && val > 0) toggleMute();
  };

  const formatTime = (time: number) => {
    if (!time || isNaN(time)) return '0:00';
    const m = Math.floor(time / 60);
    const s = Math.floor(time % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  if (!currentTrack) return null;

  return (
    <div 
      className="fixed bottom-0 left-0 w-full bg-[#0a0a0c]/95 border-t border-neutral-800 px-4 py-3 z-[999] shadow-2xl backdrop-blur-xl"
    >
      <div className="max-w-7xl mx-auto flex flex-col gap-2">
        {/* Progress Slider */}
        {error && (
          <div className="w-full text-center text-red-500 text-[10px] font-bold p-1 bg-red-950/20 border border-red-900 rounded mb-2">
            {error}
          </div>
        )}
        <div className="flex items-center gap-3 w-full group">
          <span className="text-[10px] font-mono text-neutral-500 w-8 text-right">{formatTime(currentTime)}</span>
          <input 
            type="range"
            min="0"
            max={duration || 100}
            step="0.1"
            value={currentTime}
            onChange={handleSeek}
            className="flex-1 h-1 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-indigo-500 hover:h-1.5 transition-all"
          />
          <span className="text-[10px] font-mono text-neutral-500 w-8">{formatTime(duration)}</span>
        </div>

        <div className="flex items-center justify-between gap-4">
          {/* Track Info */}
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-11 h-11 rounded bg-neutral-900 border border-neutral-800 overflow-hidden shrink-0 shadow-lg">
              <img 
                src={currentTrack.coverArtUrl || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=100'} 
                alt={currentTrack.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-white truncate">{sanitizeTitle(currentTrack.title)}</h4>
                {context.offlineReadyTracks.has(currentTrack.id) && (
                  <div className="flex items-center gap-1 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded text-[8px] font-bold text-emerald-500 uppercase tracking-wider">
                    <ShieldCheck size={10} />
                    Offline Ready
                  </div>
                )}
              </div>
              <p className="text-xs text-neutral-400 truncate flex items-center gap-2">
                <span className="text-indigo-400 font-semibold">Pyrex Spinna</span>
                <span className="text-neutral-700">•</span>
                <span className="font-mono">{currentTrack.bpm} BPM</span>
                <span className="text-neutral-700">|</span>
                <span className="font-mono uppercase text-indigo-300/70">{currentTrack.key}</span>
                {currentTrack.camelotCode && (
                  <>
                    <span className="text-neutral-700">|</span>
                    <span className="font-mono text-indigo-400 font-black">{currentTrack.camelotCode}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-6 flex-1 justify-center">
            <button 
              onClick={playPrevious}
              className="text-neutral-400 hover:text-white transition-colors hover:scale-110 active:scale-95"
            >
              <SkipBack size={24} />
            </button>
            <button 
              onClick={togglePlay}
              className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center hover:scale-110 active:scale-95 transition-all shadow-xl hover:shadow-indigo-500/20"
            >
              {isPlaying ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" className="ml-1" />}
            </button>
            <button 
              onClick={playNext}
              className="text-neutral-400 hover:text-white transition-colors hover:scale-110 active:scale-95"
            >
              <SkipForward size={24} />
            </button>
          </div>

          {/* Volume Slider */}
          <div className="hidden sm:flex items-center gap-3 flex-1 justify-end">
            <button 
              onClick={toggleMute} 
              className="text-neutral-400 hover:text-white transition-colors"
            >
              {isMuted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <input 
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={isMuted ? 0 : volume}
              onChange={handleVolumeChange}
              className="w-24 h-1 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-neutral-400 hover:accent-indigo-500 transition-colors"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
