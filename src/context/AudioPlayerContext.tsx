import React, { createContext, useState, useRef, ReactNode, useContext, useEffect } from 'react';
import { Beat } from '../types';
import { db, auth } from '../lib/firebase';
import { doc, increment, updateDoc, getDoc } from 'firebase/firestore';
import { processTrackStreamMetric } from '../lib/milestoneTracker';
import { hardcodeBeatToBrowser, getHardcodedBeats } from '../lib/localTrackMassStorage';
import { getUniqueBeats } from '../lib/beatUtils';

interface AudioPlayerContextType {
  currentTrack: Beat | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  error: string | null;
  playlist: Beat[];
  queue: Beat[];
  playTrack: (track: Beat) => void;
  loadLocalFile: (file: File) => void;
  pauseTrack: () => void;
  togglePlay: () => void;
  seek: (time: number) => void;
  setVolume: (volume: number) => void;
  isInfiniteRadio: boolean;
  setIsInfiniteRadio: (active: boolean) => void;
  playbackRate: number;
  setPlaybackRate: (rate: number) => void;
  clearTrack: () => void;
  retryPlayback: () => void;
  setPlaylist: (tracks: Beat[]) => void;
  addToQueue: (track: Beat) => void;
  setCurrentTrack: (track: Beat | null) => void;
  setIsPlaying: (playing: boolean) => void;
  playNext: () => void;
  playPrevious: () => void;
  isMuted: boolean;
  toggleMute: () => void;
  offlineReadyTracks: Set<string>;
  checkOfflineStatus: (track: Beat) => Promise<boolean>;
}

export const AudioPlayerContext = createContext<AudioPlayerContextType | undefined>(undefined);

const getS3KeyFromUrl = (url: string | undefined | null): string => {
  if (!url) return '';
  if (url.startsWith('vault/')) return url;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('s3.amazonaws.com') || parsed.hostname.includes('amazonaws.com')) {
      const pathname = parsed.pathname;
      if (parsed.hostname.startsWith('s3.amazonaws.com') || parsed.hostname.startsWith('s3.')) {
        const parts = pathname.split('/').filter(Boolean);
        return parts.slice(1).join('/'); // skip bucket
      } else {
        return pathname.replace(/^\//, ''); // remove leading slash
      }
    } else if (url.includes('/vault/')) {
      const index = url.indexOf('/vault/');
      return url.substring(index + 1);
    }
  } catch (e) {
    // Fallback
  }
  return '';
};

export const sanitizePlaylist = (tracks: Beat[]): Beat[] => {
  const seen = new Set();
  return tracks.filter(track => {
    if (!track || !track.title) return false;
    const key = (track.id || track.title).toString().toLowerCase().trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export const AudioPlayerProvider = ({ children }: { children: ReactNode }) => {
  const [playlist, setPlaylistInternal] = useState<Beat[]>([]);
  const [queue, setQueueInternal] = useState<Beat[]>([]);

  const setPlaylist = (tracks: Beat[]) => {
    setPlaylistInternal(sanitizePlaylist(tracks));
  };

  const addToQueue = (track: Beat) => {
    setQueueInternal(prev => sanitizePlaylist([...prev, track]));
  };

  const [currentTrack, setCurrentTrack] = useState<Beat | null>(() => {
    try {
      const saved = localStorage.getItem('pyrex_current_track');
      if (saved) {
        const parsed = JSON.parse(saved);
        // Don't restore blob URLs as they are invalid after reload
        if (parsed.audioUrl && parsed.audioUrl.startsWith('blob:')) {
          parsed.audioUrl = '';
        }
        if (parsed.coverArtUrl && parsed.coverArtUrl.startsWith('blob:')) {
          parsed.coverArtUrl = '';
        }
        return parsed;
      }
    } catch (e) {
      console.warn("Failed to load saved track from localStorage:", e);
    }
    return null;
  });

  useEffect(() => {
    if (currentTrack) {
      localStorage.setItem('pyrex_current_track', JSON.stringify(currentTrack));
    }
  }, [currentTrack]);
  // Save beat into localStorage (glove box)
  const saveBeat = (file: File) => {
    const reader = new FileReader();
    reader.onload = function(e) {
      if (e.target?.result) {
        try {
          localStorage.setItem('myPermanentBeat', e.target.result as string);
          localStorage.setItem('myPermanentBeat_title', file.name);
          console.log("Beat locked in the glove box.");
        } catch (err) {
          console.warn("Storage quota limit notice for local beat storage:", err);
        }
      }
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    // Register global window helpers
    window.saveBeat = saveBeat;
    window.hardcodeBeatToBrowser = hardcodeBeatToBrowser;
    window.getHardcodedBeats = getHardcodedBeats;

    // Check IndexedDB for permanent hardcoded beats
    getHardcodedBeats().then(indexedBeats => {
      if (indexedBeats && indexedBeats.length > 0) {
        console.log("Retrieved hardcoded beats from browser IndexedDB mass storage:", indexedBeats.length);
        
        setCurrentTrack(prev => {
          if (!prev || prev.id === 'myPermanentBeatTrack') {
            const latestBeat = indexedBeats[indexedBeats.length - 1];
            return {
              id: latestBeat.id,
              title: latestBeat.title,
              producer: latestBeat.producer || 'Pyrex Spinna',
              bpm: 120,
              key: 'N/A',
              price: 0,
              coverArtUrl: '',
              audioUrl: latestBeat.audioUrl,
              visibility: 'Private',
              trackType: 'Beat',
              licenses: {
                mp3Lease: { enabled: false, price: 0 },
                wavLease: { enabled: false, price: 0 },
                premiumLease: { enabled: false, price: 0 },
                unlimitedLease: { enabled: false, price: 0 },
                exclusive: { enabled: false, price: 0 },
              },
              isLocal: true
            };
          }
          if (!prev.audioUrl) {
            // Find the matching beat by ID to restore its audio URL
            // In StoreContext, indexedBeats are prefixed with "indexeddb-", so we check both
            const matchingBeat = indexedBeats.find(b => b.id === prev.id || `indexeddb-${b.id}` === prev.id) || indexedBeats[indexedBeats.length - 1];
            return {
              ...prev,
              audioUrl: matchingBeat.audioUrl,
              coverArtUrl: matchingBeat.artworkUrl || prev.coverArtUrl || ''
            };
          }
          return prev;
        });
      }
    }).catch(err => {
      console.warn("Failed to load IndexedDB hardcoded beats:", err);
    });

    // Check storage for saved permanent beat (glove box)
    const savedBeat = localStorage.getItem('myPermanentBeat');
    if (savedBeat) {
      console.log("Beat retrieved from storage.");
      const title = localStorage.getItem('myPermanentBeat_title') || 'Permanent Glovebox Beat';
      
      setCurrentTrack(prev => {
        if (!prev) {
          return {
            id: 'myPermanentBeatTrack',
            title,
            producer: 'Glovebox Storage',
            bpm: 120,
            key: 'N/A',
            price: 0,
            coverArtUrl: '',
            audioUrl: savedBeat,
            visibility: 'Private',
            trackType: 'Beat',
            licenses: {
              mp3Lease: { enabled: false, price: 0 },
              wavLease: { enabled: false, price: 0 },
              premiumLease: { enabled: false, price: 0 },
              unlimitedLease: { enabled: false, price: 0 },
              exclusive: { enabled: false, price: 0 },
            },
            isLocal: true
          };
        }
        if (!prev.audioUrl && prev.id !== 'myPermanentBeatTrack') {
           return {
             ...prev,
             audioUrl: savedBeat
           };
        }
        return prev;
      });
    }
  }, []);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.85);
  const [playbackRate, setPlaybackRateState] = useState(1.0);
  const [isInfiniteRadio, setIsInfiniteRadio] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offlineReadyTracks, setOfflineReadyTracks] = useState<Set<string>>(new Set());

  // 🛡️ RESILIENCE: Offline Cache Status Checker
  const checkOfflineStatus = async (track: Beat): Promise<boolean> => {
    if (!track.audioUrl) return false;
    if (track.isLocal || track.audioUrl.startsWith('blob:')) return true;
    
    try {
      const cache = await caches.open('pyrex-spinna-audio-cache');
      const match = await cache.match(track.audioUrl);
      const isReady = !!match;
      if (isReady && track.id) {
        setOfflineReadyTracks(prev => {
          if (prev.has(track.id)) return prev;
          const next = new Set(prev);
          next.add(track.id);
          return next;
        });
      }
      return isReady;
    } catch (e) {
      return false;
    }
  };

  useEffect(() => {
    if (currentTrack) {
      checkOfflineStatus(currentTrack);
    }
  }, [currentTrack]);

  const retryPlayback = () => {
    setError(null);
    setIsPlaying(true);
  };

  const playTrack = (track: Beat) => {
    setError(null);

    if (currentTrack?.id === track.id) {
      if (isPlaying) {
        setIsPlaying(false);
      } else {
        setIsPlaying(true);
      }
      return;
    } else {
      setCurrentTrack(track);
      setIsPlaying(true);

      // Trigger tracking and milestone pipeline asynchronously
      (async () => {
        try {
          if (track.id && !track.id.startsWith('local_') && !track.id.startsWith('default_')) {
            fetch('/api/streams/increment', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: track.id })
            }).catch(() => {});

            const user = auth.currentUser;
            const isProducerOwner = user?.email === 'pyrex@gmail.com';

            if (isProducerOwner) {
              console.log("Producer preview detected. Play count skipped.");
            } else {
              const beatRef = doc(db, 'beats', track.id);
              await updateDoc(beatRef, { plays: increment(1) });
              const snap = await getDoc(beatRef);
              if (snap.exists()) {
                const currentPlays = snap.data().plays || 0;
                await processTrackStreamMetric(track.id, currentPlays);
              }
            }
          }
        } catch (error) {
          console.warn("Milestone tracking error:", error);
        }
      })();
    }
  };

  const loadLocalFile = (file: File) => {
    setError(null);

    try {
      if (!file.type.startsWith('audio/')) {
        setError("Invalid Audio File");
        return;
      }

      const objectURL = URL.createObjectURL(file);
      const localTrack: Beat = {
        id: `local-${Date.now()}`,
        title: file.name,
        producer: 'Local Upload',
        bpm: 120,
        key: 'N/A',
        price: 0,
        coverArtUrl: '',
        audioUrl: objectURL,
        visibility: 'Private',
        trackType: 'Beat',
        licenses: {
          mp3Lease: { enabled: false, price: 0 },
          wavLease: { enabled: false, price: 0 },
          premiumLease: { enabled: false, price: 0 },
          unlimitedLease: { enabled: false, price: 0 },
          exclusive: { enabled: false, price: 0 },
        },
        isLocal: true
      };
      
      setCurrentTrack(localTrack);
      setIsPlaying(true);
    } catch (err) {
      console.error("Local file load error:", err);
      setError("Read Error");
    }
  };

  const pauseTrack = () => {
    setIsPlaying(false);
  };

  const togglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
    } else if (currentTrack) {
      setError(null);
      setIsPlaying(true);
    }
  };

  const seek = (time: number) => {
    setCurrentTime(time);
  };

  const setVolume = (vol: number) => {
    setVolumeState(vol);
  };

  const setPlaybackRate = (rate: number) => {
    setPlaybackRateState(rate);
  };

  const clearTrack = () => {
    setCurrentTrack(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    localStorage.removeItem('pyrex_current_track');
  };

  const playNext = () => {
    if (playlist.length === 0) return;
    const currentIndex = playlist.findIndex(t => t.id === currentTrack?.id);
    const nextIndex = (currentIndex + 1) % playlist.length;
    playTrack(playlist[nextIndex]);
  };

  const playPrevious = () => {
    if (playlist.length === 0) return;
    const currentIndex = playlist.findIndex(t => t.id === currentTrack?.id);
    const prevIndex = (currentIndex - 1 + playlist.length) % playlist.length;
    playTrack(playlist[prevIndex]);
  };

  const toggleMute = () => {
    setIsMuted(prev => !prev);
  };

  return (
    <AudioPlayerContext.Provider value={{ 
      currentTrack, 
      isPlaying, 
      currentTime, 
      duration, 
      volume,
      error,
      playlist,
      queue,
      playTrack, 
      loadLocalFile,
      pauseTrack, 
      togglePlay,
      seek,
      setVolume,
      isInfiniteRadio,
      setIsInfiniteRadio,
      playbackRate,
      setPlaybackRate,
      clearTrack,
      retryPlayback,
      setPlaylist,
      addToQueue,
      setCurrentTrack,
      setIsPlaying,
      playNext,
      playPrevious,
      isMuted,
      toggleMute,
      offlineReadyTracks,
      checkOfflineStatus
    }}>
      {children}
    </AudioPlayerContext.Provider>
  );
};

export const useAudioPlayer = () => {
  const context = useContext(AudioPlayerContext);
  if (context === undefined) {
    throw new Error('useAudioPlayer must be used within an AudioPlayerProvider');
  }
  return context;
};
