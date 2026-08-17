import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Beat, Profile, StoreState, YouTubeVideo, Analytics } from '../types';
import { 
  collection, 
  onSnapshot, 
  query, 
  where, 
  doc, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  orderBy,
  serverTimestamp 
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { useAuth } from './AuthContext';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { filterHumanBeats, isAIPlaceholderBeat, saveCatalogToStore } from '../lib/beatUtils';
import { getHardcodedBeats, updateTrackInDB, loadStorefrontBeats, deleteTrackFromDB } from '../lib/localTrackMassStorage';
import { initGA, trackPageView } from '../utils/gtag';
import staticTracks from '../data/tracks.json';

interface StoreContextType {
  state: StoreState;
  updateProfile: (profile: Partial<Profile>) => Promise<void>;
  addVideo: (video: YouTubeVideo) => void;
  removeVideo: (id: string) => void;
  addBeat: (beat: Beat) => Promise<void>;
  removeBeat: (id: string) => Promise<void>;
  restoreBeat: (id: string) => Promise<void>;
  updateBeat: (id: string, updates: Partial<Beat>) => Promise<void>;
  addSubscriber: (email: string) => void;
  incrementAnalytics: (metric: keyof Analytics, amount?: number) => void;
  resetAnalytics: (metric: keyof Analytics) => void;
  isCryptoModalOpen: boolean;
  setIsCryptoModalOpen: (open: boolean) => void;
  error: { message: string; type: 'error' | 'warning' | 'info' } | null;
  clearError: () => void;
}

import { deduplicateTracks } from '../utils/deduplicate';

const dedupe = (items: Beat[]) => deduplicateTracks(items as any) as Beat[];

// Nuclear Deduplication Purge - Run on script load
try {
  const raw = localStorage.getItem('pyrex_beats');
  if (raw) {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const clean = deduplicateTracks(parsed);
      localStorage.setItem('pyrex_beats', JSON.stringify(clean));
    }
  }
} catch (e) {
  // Ignore
}

const defaultState: StoreState = {
  profile: {
    name: 'Pyrex Spinna',
    bio: 'Pro Audio Loops & Instrumental Beats',
    avatarUrl: '',
    socialLinks: [],
  },
  videos: [],
  beats: (staticTracks as unknown) as Beat[],
  archivedBeats: [],
  subscribers: [],
  analytics: {
    siteVisits: 0,
    uniqueVisitors: 0,
    totalPlays: 0,
    totalShares: 0,
    downloads: 0,
    totalEarnings: 0,
    platformFees: 0,
  } as any,
  isLoading: false,
};

const StoreContext = createContext<StoreContextType | undefined>(undefined);

export function StoreProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [state, setState] = useState<StoreState>(() => {
    try {
      const savedProfile = localStorage.getItem('pyrex_profile_backup');
      const savedArchived = localStorage.getItem('pyrex_archived_backup');
      const savedSubscribers = localStorage.getItem('pyrex_subscribers');
      
      return {
        profile: savedProfile ? JSON.parse(savedProfile) : defaultState.profile,
        videos: [],
        beats: (staticTracks as unknown) as Beat[], // Always start with static tracks
        archivedBeats: savedArchived ? JSON.parse(savedArchived) : [],
        subscribers: savedSubscribers ? JSON.parse(savedSubscribers) : [],
        analytics: defaultState.analytics,
        isLoading: true,
      };
    } catch (e) {
      return { ...defaultState, beats: (staticTracks as unknown) as Beat[], isLoading: true };
    }
  });

  const [isCryptoModalOpen, setIsCryptoModalOpen] = useState(false);
  const [error, setError] = useState<{ message: string; type: 'error' | 'warning' | 'info' } | null>(null);

  const clearError = () => setError(null);

  useEffect(() => {
    initGA();
  }, []);

  // Single-Source Hydration (Merge Static with Local)
  useEffect(() => {
    try {
      const savedBeats = localStorage.getItem('pyrex_beats');
      if (savedBeats) {
        const parsedBeats = JSON.parse(savedBeats);
        if (Array.isArray(parsedBeats)) {
          setState(prev => ({
            ...prev,
            beats: dedupe([...(staticTracks as unknown) as Beat[], ...parsedBeats]),
            isLoading: false
          }));
        }
      } else {
        setState(prev => ({ ...prev, beats: dedupe((staticTracks as unknown) as Beat[]), isLoading: false }));
      }
    } catch (e) {
      console.warn("Hydration failed:", e);
      setState(prev => ({ ...prev, isLoading: false }));
    }
  }, []);

  // Cross-Tab Storage Event Listener
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'pyrex_beats' && e.newValue) {
        try {
          const remoteBeats = JSON.parse(e.newValue);
          if (Array.isArray(remoteBeats)) {
            setState(prev => ({
              ...prev,
              beats: dedupe(remoteBeats)
            }));
          }
        } catch (err) {
          console.error("Cross-tab sync failed:", err);
        }
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const incrementAnalytics = (metric: keyof Analytics, amount: number = 1) => {
    const isAdmin = localStorage.getItem('pyrex_admin_session') === 'true';
    if (isAdmin) return;

    setState(prev => ({
      ...prev,
      analytics: {
        ...prev.analytics,
        [metric]: (prev.analytics[metric] || 0) + amount
      }
    }));
  };

  const resetAnalytics = (metric: keyof Analytics) => {
    setState(prev => ({
      ...prev,
      analytics: {
        ...prev.analytics,
        [metric]: 0
      }
    }));
  };

  // Save to localStorage whenever beats/archivedBeats/profile change
  useEffect(() => {
    try {
      const validBeats = filterHumanBeats(state.beats);
      saveCatalogToStore(validBeats);
      // STRICT FIX: Explicitly save to pyrex_beats for persistence
      localStorage.setItem('pyrex_beats', JSON.stringify(validBeats));
      localStorage.setItem('pyrex_archived_backup', JSON.stringify(state.archivedBeats));
      localStorage.setItem('pyrex_profile_backup', JSON.stringify(state.profile));
      localStorage.setItem('pyrex_subscribers', JSON.stringify(state.subscribers || []));
    } catch (e) {
      console.error("Failed to save local backup", e);
    }
  }, [state.beats, state.archivedBeats, state.profile]);

  // Load backend cloud database beats from /api/beats on mount
  useEffect(() => {
    const fetchCloudBeats = async () => {
      try {
        const res = await fetch('/api/beats');
        const data = await res.json();
        if (data && data.beats && Array.isArray(data.beats) && data.beats.length > 0) {
          const fetchedCloudBeats: Beat[] = data.beats.map((item: any) => ({
            id: item.id,
            title: item.title,
            producer: item.producer || 'Pyrex Spinna',
            bpm: Number(item.bpm) || 120,
            key: item.musicalKey || 'C Min',
            price: Number(item.priceMp3) || 29.99,
            coverArtUrl: item.coverArtUrl || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=500&auto=format&fit=crop&q=60',
            backupArtworkUrl: item.backupArtworkUrl,
            r2ArtworkUrl: item.r2ArtworkUrl,
            audioUrl: item.taggedMp3Url || item.audioUrl,
            backupAudioUrl: item.backupAudioUrl,
            r2AudioUrl: item.r2AudioUrl,
            watermarkedAudioUrl: item.watermarkedAudioUrl,
            storageClusterNode: item.storageClusterNode,
            visibility: 'Public',
            trackType: 'Beat',
            licenses: {
              mp3Lease: { enabled: true, price: Number(item.priceMp3) || 29.99 },
              wavLease: { enabled: true, price: Number(item.priceWav) || 49.99 },
              premiumLease: { enabled: true, price: Number(item.priceStems) || 99.99 },
              unlimitedLease: { enabled: true, price: 199.99 },
              exclusive: { enabled: true, price: Number(item.priceExclusive) || 999.99 },
            },
            isLocal: false,
            createdAt: item.createdAt || new Date().toISOString()
          }));

          setState(prev => {
            const combined = [...prev.beats, ...fetchedCloudBeats];
            return {
              ...prev,
              beats: dedupe(combined),
              isLoading: false
            };
          });
        } else {
          setState(prev => ({ ...prev, isLoading: false }));
        }
      } catch (err) {
        console.warn("Failed to load cloud database beats from backend:", err);
        setState(prev => ({ ...prev, isLoading: false }));
      }
    };

    fetchCloudBeats();
  }, []);

  // Load IndexedDB hardcoded beats on mount and listen to publish events
  useEffect(() => {
    const loadIndexedBeats = () => {
      loadStorefrontBeats().then(indexedBeats => {
        if (indexedBeats && indexedBeats.length > 0) {
          const fetchedIndexedBeats: Beat[] = indexedBeats.map((item: any) => ({
            id: `indexeddb-${item.id}`,
            title: item.title,
            producer: item.producer || 'Pyrex Spinna',
            bpm: Number(item.bpm) || 120,
            key: item.keySignature || 'C Min',
            price: 29.99,
            coverArtUrl: item.coverArtUrl || item.artworkUrl || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=500&auto=format&fit=crop&q=60',
            audioUrl: item.audioUrl,
            visibility: 'Public',
            trackType: 'Beat',
            licenses: {
              mp3Lease: { enabled: true, price: 29.99 },
              wavLease: { enabled: true, price: 49.99 },
              premiumLease: { enabled: true, price: 99.99 },
              unlimitedLease: { enabled: true, price: 199.99 },
              exclusive: { enabled: true, price: 499.99 },
            },
            isLocal: true,
            createdAt: item.publishedAt || item.uploadedAt || new Date().toISOString()
          }));

          setState(prev => {
            const combined = [...prev.beats, ...fetchedIndexedBeats];
            return {
              ...prev,
              beats: dedupe(combined),
              isLoading: false
            };
          });
        } else {
          setState(prev => ({ ...prev, isLoading: false }));
        }
      }).catch(err => {
        console.warn("Failed to load storefront beats in StoreContext:", err);
        setState(prev => ({ ...prev, isLoading: false }));
      });
    };

    loadIndexedBeats();

    const handleTrackPublished = () => {
      loadIndexedBeats();
    };

    document.addEventListener('KRYPSIDE_TRACK_PUBLISHED', handleTrackPublished);
    return () => {
      document.removeEventListener('KRYPSIDE_TRACK_PUBLISHED', handleTrackPublished);
    };
  }, []);

  // Sync Beats from Firestore
  useEffect(() => {
    // Public beats listener
    const publicQ = query(
      collection(db, 'beats'),
      where('visibility', '==', 'Public'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribePublic = onSnapshot(publicQ, (snapshot) => {
      const publicBeats: Beat[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        const b = { id: doc.id, ...data } as Beat;
        if (!isAIPlaceholderBeat(b)) {
          publicBeats.push(b);
        }
      });
      
      setState(prev => {
        const combined = [...prev.beats, ...publicBeats];
        const uniqueBeats = dedupe(combined);
        
        // Final sanity filter
        const seen = new Set<string>();
        const filtered = uniqueBeats.filter(b => {
          const key = `${(b.title || '').toLowerCase().trim()}_${(b.producer || '').toLowerCase().trim()}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });

        return {
          ...prev,
          beats: filtered
        };
      });
    }, (error: any) => {
      // Ignore standard gRPC idle disconnects and transient availability issues
      const isIdleDisconnect = error?.code === 'cancelled' || 
                               error?.code === 'unavailable' || 
                               (error?.message && (error.message.includes('CANCELLED') || error.message.includes('idle stream')));
      
      if (isIdleDisconnect) {
        return;
      }
      console.warn("Firestore public beats listener notice:", error);
    });

    // User-specific beats listener (for private/unlisted)
    let unsubscribeUser = () => {};
    if (user) {
      const userQ = query(
        collection(db, 'beats'),
        where('userId', '==', user.uid),
        where('visibility', 'in', ['Private', 'Unlisted'])
      );

      unsubscribeUser = onSnapshot(userQ, (snapshot) => {
        const privateBeats: Beat[] = [];
        snapshot.forEach((doc) => {
          privateBeats.push({ id: doc.id, ...doc.data() } as Beat);
        });

        setState(prev => ({
          ...prev,
          archivedBeats: privateBeats
        }));
      }, (error: any) => {
        // Ignore standard gRPC idle disconnects and transient availability issues
        const isIdleDisconnect = error?.code === 'cancelled' || 
                                 error?.code === 'unavailable' || 
                                 (error?.message && (error.message.includes('CANCELLED') || error.message.includes('idle stream')));
        
        if (isIdleDisconnect) {
          return;
        }
        console.warn("Firestore private beats listener notice:", error);
      });
    }

    return () => {
      unsubscribePublic();
      unsubscribeUser();
    };
  }, [user]);

  // Sync Profile from Firestore
  useEffect(() => {
    if (!user) return;

    const profileRef = doc(db, 'profiles', user.uid);
    const unsubscribe = onSnapshot(profileRef, (docSnap) => {
      if (docSnap.exists()) {
        setState(prev => ({
          ...prev,
          profile: { ...prev.profile, ...docSnap.data() } as Profile
        }));
      }
    }, (error: any) => {
      // Ignore standard gRPC idle disconnects and transient availability issues
      const isIdleDisconnect = error?.code === 'cancelled' || 
                               error?.code === 'unavailable' || 
                               (error?.message && (error.message.includes('CANCELLED') || error.message.includes('idle stream')));
      
      if (isIdleDisconnect) {
        return;
      }
      console.warn("Firestore profile listener notice:", error);
    });

    return () => unsubscribe();
  }, [user]);

  const updateProfile = async (profileUpdate: Partial<Profile>) => {
    setState(prev => ({
      ...prev,
      profile: { ...prev.profile, ...profileUpdate }
    }));
    if (!user) return;
    const profileRef = doc(db, 'profiles', user.uid);
    try {
      await updateDoc(profileRef, { 
        ...profileUpdate, 
        updatedAt: serverTimestamp() 
      } as any);
    } catch (error) {
      setError({ message: "Failed to sync profile changes. Your edits are saved locally.", type: 'warning' });
      handleFirestoreError(error, OperationType.WRITE, `profiles/${user.uid}`);
    }
  };

  const addVideo = (video: YouTubeVideo) => {
    setState((prev) => ({
      ...prev,
      videos: [...prev.videos, video],
    }));
  };

  const removeVideo = (id: string) => {
    setState((prev) => ({
      ...prev,
      videos: prev.videos.filter((v) => v.id !== id),
    }));
  };

  const sanitizeForFirestore = (obj: any): any => {
    if (obj === null || obj === undefined) return null;
    if (typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(sanitizeForFirestore);
    
    const clean: Record<string, any> = {};
    for (const [key, val] of Object.entries(obj)) {
      if (val !== undefined) {
        clean[key] = sanitizeForFirestore(val);
      }
    }
    return clean;
  };

  const addBeat = async (newBeat: Beat) => {
    try {
      setState(prev => {
        // Ensure newBeat has a unique ID if not present
        const beatToAdd = {
          ...newBeat,
          id: newBeat.id || `track-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`
        };
        
        const deduplicated = deduplicateTracks([...prev.beats, beatToAdd]);
        localStorage.setItem('pyrex_beats', JSON.stringify(deduplicated));
        return { ...prev, beats: deduplicated };
      });
    } catch (e) {
      setError({ message: "Failed to save track to local storage. Quota might be full.", type: 'error' });
      console.error("Local save error:", e);
    }
  };

  const removeBeat = async (id: string) => {
    if (id.startsWith('indexeddb-')) {
      const rawId = id.replace('indexeddb-', '');
      try {
        await deleteTrackFromDB(rawId);
      } catch (err) {
        console.warn("Failed to delete track from IndexedDB:", err);
      }
    }

    setState(prev => ({
      ...prev,
      beats: prev.beats.filter(b => b.id !== id),
      archivedBeats: prev.archivedBeats.filter(b => b.id !== id)
    }));

    if (user && !id.startsWith('local_') && !id.startsWith('default_') && !id.startsWith('indexeddb-')) {
      const beatRef = doc(db, 'beats', id);
      try {
        await deleteDoc(beatRef);
      } catch (error) {
        try {
          await updateDoc(beatRef, { 
            visibility: 'Private',
            updatedAt: serverTimestamp()
          });
        } catch (e) {
          handleFirestoreError(error, OperationType.UPDATE, `beats/${id}`);
        }
      }
    }
  };

  const restoreBeat = async (id: string) => {
    if (!user || id.startsWith('local_')) return;
    const beatRef = doc(db, 'beats', id);
    try {
      await updateDoc(beatRef, { 
        visibility: 'Public',
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `beats/${id}`);
    }
  };

  const updateBeat = async (id: string, updates: Partial<Beat>) => {
    if (id.startsWith('indexeddb-')) {
      const rawId = id.replace('indexeddb-', '');
      try {
        await updateTrackInDB(rawId, updates);
      } catch (err) {
        console.warn("Failed to update track in IndexedDB:", err);
      }
    }
    if (!user || id.startsWith('local_') || id.startsWith('indexeddb-')) {
      setState(prev => ({
        ...prev,
        beats: prev.beats.map(b => b.id === id ? { ...b, ...updates } : b),
        archivedBeats: prev.archivedBeats.map(b => b.id === id ? { ...b, ...updates } : b)
      }));
      return;
    }
    const beatRef = doc(db, 'beats', id);
    try {
      await updateDoc(beatRef, { 
        ...updates,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `beats/${id}`);
    }
  };

  const addSubscriber = (email: string) => {
    setState(prev => {
      const currentSubscribers = prev.subscribers || [];
      if (currentSubscribers.some(s => s.email === email)) return prev;
      
      const newSubscribers = [...currentSubscribers, { email, subscribedAt: new Date().toISOString() }];
      return { ...prev, subscribers: newSubscribers };
    });
  };

  return (
    <StoreContext.Provider
      value={{
        state,
        updateProfile,
        addVideo,
        removeVideo,
        addBeat,
        removeBeat,
        restoreBeat,
        updateBeat,
        addSubscriber,
        incrementAnalytics,
        resetAnalytics,
        isCryptoModalOpen,
        setIsCryptoModalOpen,
        error,
        clearError,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (context === undefined) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
}
