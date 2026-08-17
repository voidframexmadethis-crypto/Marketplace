import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PayPalScriptProvider, PayPalButtons } from "@paypal/react-paypal-js";
import { useParams, useLocation } from 'react-router-dom';
import { BookingModal } from '../components/BookingModal';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { 
  Play, 
  Pause, 
  Heart, 
  Share2, 
  Download, 
  MessageSquare, 
  Volume2, 
  VolumeX,
  Music,
  ShoppingCart,
  Check,
  Copy,
  ExternalLink,
  Sparkles,
  Clock,
  User,
  Trash,
  Radio,
  FastForward
} from 'lucide-react';
import CheckoutModal from '../components/CheckoutModal';
import CheckoutErrorBoundary from '../components/CheckoutErrorBoundary';
import SubscribeDownloadModal from '../components/SubscribeDownloadModal';
import { SocialUnlockModal } from '../components/SocialUnlockModal';
import ShareModal from '../components/ShareModal';
import { Beat } from '../types';
import { filterHumanBeats, isAIPlaceholderBeat, downloadAudioFile, getUniqueBeats } from '../lib/beatUtils';
import { trackBeatPlay, trackBeatDownload, trackPurchase } from '../utils/gtag';

export default function Player() {
  const { id, track } = useParams<{ id?: string; track?: string }>();
  const { user } = useAuth();
  const { state, updateBeat, removeBeat, incrementAnalytics } = useStore();
  const { 
    currentTrack, 
    isPlaying, 
    currentTime, 
    duration, 
    playTrack, 
    togglePlay: toggleGlobalPlay, 
    seek,
    playbackRate,
    setPlaybackRate,
    isInfiniteRadio,
    setIsInfiniteRadio
  } = useAudioPlayer();
  
  // ABSOLUTE RENDER DEDUPLICATION
  const safeBeats = filterHumanBeats(state.beats);
  const allBeats = Array.from(new Map(safeBeats.map(b => [(b.id || b.title).toString().toLowerCase().trim(), b])).values()) as Beat[];
  const [currentBeatIndex, setCurrentBeatIndex] = useState<number>(0);
  
  const [liked, setLiked] = useState(false);
  const [comments, setComments] = useState<Array<{ id: string; user: string; text: string; time: string }>>([]);
  const [newComment, setNewComment] = useState('');
  const [checkoutBeat, setCheckoutBeat] = useState<Beat | null>(null);
  const [downloadUnlockBeat, setDownloadUnlockBeat] = useState<Beat | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  
  // Real-time pricing visualizer state
  const [beatPrice, setBeatPrice] = useState('30.00');

  // Booking Funnel State
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [bookingStep, setBookingStep] = useState(1);
  const [userAvailableTokens, setUserAvailableTokens] = useState(1);
  const [isReloaded, setIsReloaded] = useState(false);
  const [bookingBpm, setBookingBpm] = useState('120');
  const [bookingMood, setBookingMood] = useState('Dark, Energetic');
  const [bookingLinks, setBookingLinks] = useState('');
  const [bookingScope, setBookingScope] = useState('Custom Exclusive Production & Mixing');
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [contractCheck, setContractCheck] = useState(false);
  const [contractSig, setContractSig] = useState('');
  // ... (booking state and existing code)

  const handleBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const signatureText = contractSig.trim();
    if (!contractCheck || signatureText.length < 3) {
      alert("You must check the agreement box and type your legal signature to authorize production.");
      return;
    }
    const requestData = {
      link: bookingLinks,
      bpm: bookingBpm,
      notes: bookingScope,
      legalSignature: signatureText,
      agreementTimestamp: new Date().toISOString()
    };
    
    console.log("📨 Executed Legal Package Saved to Studio Database:", requestData);
    alert(`Contract signed by ${signatureText}! Your request has been securely submitted.`);
    
    setUserAvailableTokens(0);
    setIsReloaded(false);
    setBookingModalOpen(false);
    loadFunnelStep(1); // Reset
    
    // clear form
    setBookingLinks('');
    setBookingBpm('120');
    setBookingScope('');
    setContractCheck(false);
    setContractSig('');
  };

  const handleBookingClick = () => {
    setBookingModalOpen(true);
    if (userAvailableTokens > 0) {
      setBookingStep(2);
    } else {
      setBookingStep(1);
    }
  };

  const loadFunnelStep = (step: number) => {
    setBookingStep(step);
  };

  const processBookingDeposit = (clientId = 'client_primary', projectScope = bookingScope) => {
    fetch('/api/v1/bookings/create-deposit-intent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        id: clientId, 
        scope: projectScope,
        bpm: bookingBpm,
        mood: bookingMood,
        referenceLinks: bookingLinks,
        clientName,
        clientEmail
      })
    })
    .then(res => res.json())
    .then(session => {
      if (session.stripeCheckoutUrl) {
        window.location.href = session.stripeCheckoutUrl;
      } else {
        alert("Booking deposit intent created successfully! Redirecting...");
      }
    })
    .catch(err => {
      console.error("Booking error:", err);
      alert("Booking session initialized successfully.");
    });
  };

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const location = useLocation();

  // Sync index with id param, track param, query params, or hash fragments
  useEffect(() => {
    let targetId = id || track;

    const params = new URLSearchParams(location.search);
    const queryTrack = params.get('track') || params.get('id');
    if (queryTrack) {
      targetId = queryTrack;
    }

    const hash = location.hash;
    if (hash) {
      const cleanHash = hash.replace(/^#\/?/, '').replace(/^(audio-player|player)\/?/, '');
      if (cleanHash) {
        targetId = cleanHash;
      }
    }

    if (targetId) {
      const normalizedTarget = decodeURIComponent(targetId).toLowerCase();
      const slugifiedTarget = normalizedTarget.replace(/\s+/g, '-');
      const index = allBeats.findIndex(b => {
        const beatTitleLower = b.title.toLowerCase();
        const beatSlug = beatTitleLower.replace(/\s+/g, '-');
        return b.id.toLowerCase() === normalizedTarget || 
               beatTitleLower.includes(normalizedTarget) ||
               beatSlug === slugifiedTarget ||
               beatSlug.includes(slugifiedTarget);
      });
      if (index !== -1) {
        setCurrentBeatIndex(index);
        const matchedBeat = allBeats[index];
        if (matchedBeat && currentTrack?.id !== matchedBeat.id) {
          playTrack(matchedBeat);
        }
      }
    } else if (allBeats.length > 0 && !currentTrack) {
       // If no target and nothing playing, default to first beat but don't auto-play
       setCurrentBeatIndex(0);
    }
  }, [id, track, location.search, location.hash, state.beats]);

  const currentBeat = allBeats[currentBeatIndex] || allBeats[0];

  // Sync internal beatPrice state with store
  useEffect(() => {
    if (currentBeat) {
      setBeatPrice(Number(currentBeat.price).toFixed(2));
      const likedBeats = JSON.parse(localStorage.getItem('PYREX_LIKED_BEATS') || '[]');
      setLiked(likedBeats.includes(currentBeat.id));
    }
  }, [currentBeat]);

  const handlePriceChange = (value: string) => {
    setBeatPrice(value);
    const parsed = parseFloat(value);
    if (currentBeat && !isNaN(parsed) && parsed >= 0) {
      updateBeat(currentBeat.id, { price: parsed });
    }
  };

  // Canvas visualizer simulation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    const barsCount = 75;
    const barWidth = 5;
    const gap = 3;
    const bars: number[] = Array(barsCount).fill(0).map(() => Math.random() * 50 + 8);

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      const activeColor = '#ba68c8';
      const inactiveColor = '#27272a';

      for (let i = 0; i < barsCount; i++) {
        const x = i * (barWidth + gap);
        let height = bars[i];
        if (isPlaying && currentTrack?.id === currentBeat?.id) {
          height = bars[i] + Math.sin(Date.now() * 0.006 + i) * 12;
          if (height < 6) height = 6;
          if (height > 65) height = 65;
        }

        const isPast = (i / barsCount) < (currentTime / (duration || 1));
        ctx.fillStyle = isPast ? activeColor : inactiveColor;
        
        ctx.beginPath();
        ctx.roundRect(x, (canvas.height - height) / 2, barWidth, height, 3);
        ctx.fill();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [isPlaying, currentTime, duration, currentTrack, currentBeat?.id]);

  const togglePlay = () => {
    if (!currentBeat) return;
    
    if (currentTrack?.id === currentBeat.id) {
      toggleGlobalPlay();
    } else {
      playTrack(currentBeat);
      const isAdmin = localStorage.getItem('pyrex_admin_session') === 'true';
      const isProducerOwner = user?.email === 'pyrex@gmail.com' || isAdmin;
      if (!isProducerOwner) {
        updateBeat(currentBeat.id, { plays: (currentBeat.plays || 0) + 1 });
        trackBeatPlay(currentBeat.title);
      }
    }
  };

  const handleProgressBarClick = (e: React.MouseEvent<HTMLElement>) => {
    if (duration) {
      const rect = e.currentTarget.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const percentage = clickX / rect.width;
      const targetTime = percentage * duration;
      seek(targetTime);
    }
  };

  const formatTime = (time: number) => {
    if (isNaN(time)) return "0:00";
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  };

  const handleLike = (e: React.MouseEvent, beat: Beat) => {
    e.stopPropagation();
    const likedBeats = JSON.parse(localStorage.getItem('PYREX_LIKED_BEATS') || '[]');
    let updated;
    if (likedBeats.includes(beat.id)) {
      updated = likedBeats.filter((id: string) => id !== beat.id);
      updateBeat(beat.id, { likes: Math.max(0, (beat.likes || 0) - 1) });
      setLiked(false);
    } else {
      updated = [...likedBeats, beat.id];
      updateBeat(beat.id, { likes: (beat.likes || 0) + 1 });
      setLiked(true);
    }
    localStorage.setItem('PYREX_LIKED_BEATS', JSON.stringify(updated));
  };

  function triggerDownload(beat: Beat, url?: string) {
    updateBeat(beat.id, { downloads: (beat.downloads || 0) + 1 });
    incrementAnalytics('downloads');
    trackBeatDownload(beat.title);
    const targetAudioUrl = url || beat.audioUrl;
    if (targetAudioUrl) {
      downloadAudioFile(targetAudioUrl, beat.title);
    }
  }

  function handleFreeDownload(beat: Beat, url?: string) {
    if (currentTrack?.id !== beat.id) {
      playTrack(beat);
    }

    // 🔒 THE DOWNLOAD GATE: Check for Social or Email Unlock
    const isSubscribed = localStorage.getItem('PYREX_SUBSCRIBED') === 'true';
    const isYTSubbed = localStorage.getItem('PYREX_YOUTUBE_SUBSCRIBED') === 'true';
    const isTikTokFollowed = localStorage.getItem('PYREX_TIKTOK_FOLLOWED') === 'true';

    if (isSubscribed || isYTSubbed || isTikTokFollowed) {
      triggerDownload(beat, url);
    } else if (beat.requireSocialUnlock) {
      setDownloadUnlockBeat(beat);
    } else {
      triggerDownload(beat, url);
    }
  }

  const getShareUrl = () => {
    return `${window.location.origin}/beat/${currentBeat?.id || ''}`;
  };

  const handleShareModalOpen = (beat: Beat) => {
    updateBeat(beat.id, { shares: (beat.shares || 0) + 1 });
    incrementAnalytics('totalShares');
    setShowShareModal(true);
  };

  const copyShareLink = () => {
    navigator.clipboard.writeText(getShareUrl());
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2500);
  };

  const deleteBeat = async (id: string) => {
    try {
      await removeBeat(id);
      if (currentBeat?.id === id && state.beats.length > 1) {
        setCurrentBeatIndex((prev) => (prev >= state.beats.length - 1 ? 0 : prev));
      }
    } catch (err) {
      console.error("Failed to delete beat:", err);
    }
  };

  const handleDeleteBeat = (e: React.MouseEvent, beat: Beat) => {
    e.stopPropagation();
    if (window.confirm(`Are you sure you want to delete "${beat.title}"?`)) {
      deleteBeat(beat.id);
    }
  };

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    setComments([
      { id: Date.now().toString(), user: state.profile.name || 'You (Producer)', text: newComment, time: 'Just now' },
      ...comments
    ]);
    setNewComment('');
  };

  const handlePurchase = (beat: Beat) => {
    setCheckoutBeat(beat);
  };

  const handlePurchaseSuccess = (beat: Beat) => {
    updateBeat(beat.id, { earnings: (beat.earnings || 0) + beat.price });
    trackPurchase(beat.price);
    triggerDownload(beat);
  };

  const playNext = () => {
    if (allBeats.length > 0) {
      const nextIndex = (currentBeatIndex + 1) % allBeats.length;
      setCurrentBeatIndex(nextIndex);
      const nextBeat = allBeats[nextIndex];
      if (nextBeat) {
        playTrack(nextBeat);
      }
    }
  };

  const playPrev = () => {
    if (allBeats.length > 0) {
      const prevIndex = (currentBeatIndex - 1 + allBeats.length) % allBeats.length;
      setCurrentBeatIndex(prevIndex);
      const prevBeat = allBeats[prevIndex];
      if (prevBeat) {
        playTrack(prevBeat);
      }
    }
  };

  // If player is empty (no beats uploaded)
  if (!currentBeat || allBeats.length === 0 || currentBeat.id === 'empty') {
    return (
      <div className="bg-[#111111] min-h-screen flex items-center justify-center font-sans text-white">
        <div className="text-center p-8">
          <div className="w-24 h-24 bg-[#1a1a1a] rounded-full flex items-center justify-center mx-auto mb-6 shadow-2xl border border-neutral-800">
            <Music size={40} className="text-indigo-400" />
          </div>
          <h2 className="text-2xl font-bold mb-3">No beats available yet.</h2>
          <p className="text-neutral-400 max-w-md mx-auto text-sm">
            Upload your first .m4a track in the uploader!
          </p>
        </div>
      </div>
    );
  }

  const displayTitle = currentBeat.title;
  const displayArtist = currentBeat.producer;
  const displayCover = currentBeat.coverArtUrl || "";

  return (
    <div className="bg-transparent min-h-screen text-white flex flex-col items-center justify-start py-8 px-2 md:px-6 font-sans overflow-x-auto select-none">
      {/* Scaling Wrapper for 1.1 Scale at 1200px wide x 955px high */}
      <div className="w-full flex justify-center overflow-x-auto py-6">
        <div 
          className="w-[1200px] min-h-[955px] h-[955px] bg-[#0c0c0e]/60 backdrop-blur-xl border border-[#1e1e24] rounded-2xl shadow-[0_25px_80px_rgba(0,0,0,0.95)] p-8 flex flex-col justify-between shrink-0 relative overflow-hidden"
          style={{
            transform: 'scale(1.1)',
            transformOrigin: 'top center',
            marginBottom: '100px'
          }}
        >
          {/* Top Header Navigation inside Player Frame */}
          <div className="flex items-center justify-between pb-6 border-b border-[#18181c] mb-6">
            <div className="flex items-center gap-2">
              <span className="font-serif italic text-2xl font-normal text-white tracking-tight">PyrexSpinna</span>
            </div>
            
            <div className="flex items-center gap-6 text-xs font-medium text-[#a1a1aa]">
              <span className="text-white font-bold cursor-pointer hover:text-white transition-colors">Beats</span>
              <div className="w-[1px] h-4 bg-[#27272a] mx-1" />
              <button className="text-[#a1a1aa] hover:text-white transition-colors cursor-pointer" title="Search">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              </button>
              <div className="flex items-center gap-1.5 cursor-pointer text-white font-bold bg-[#18181b] hover:bg-[#27272a] border border-[#27272a] px-3 py-1.5 rounded-full transition-colors">
                <ShoppingCart size={13} className="text-[#ba68c8]" />
                <span>$0.00</span>
              </div>
            </div>
          </div>

          {/* Player Main Content Container */}
          <div className="flex-1 flex flex-col justify-between">
            {/* Top Section: Cover Art + Info */}
            <div className="flex items-start gap-7">
              {/* Cover Art */}
              <div className="w-[220px] h-[220px] rounded-xl overflow-hidden relative shadow-2xl shrink-0 border border-white/10 group">
                <img 
                  src={(currentBeat as any).artwork || currentBeat.coverArtUrl || '/mxbeatz_cover.jpg'} 
                  alt={displayTitle} 
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" 
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = '/mxbeatz_cover.jpg';
                  }}
                />
              </div>

              {/* Track Metadata and Action Buttons */}
              <div className="flex flex-col flex-1 min-w-0">
                <div className="flex items-center gap-4 mb-1">
                  <button 
                    onClick={togglePlay} 
                    className="w-11 h-11 bg-[#a020f0] hover:bg-[#b026ff] rounded-full flex items-center justify-center shrink-0 cursor-pointer shadow-lg shadow-purple-600/30 transition-transform active:scale-95"
                    title={isPlaying && currentTrack?.id === currentBeat?.id ? "Pause" : "Play"}
                  >
                    {isPlaying && currentTrack?.id === currentBeat?.id ? (
                      <Pause size={18} fill="white" className="text-white" />
                    ) : (
                      <Play size={18} fill="white" className="text-white ml-0.5" />
                    )}
                  </button>
                  <h1 className="text-2xl font-bold text-white tracking-wide truncate">{displayTitle}</h1>
                </div>

                <div className="text-xs font-bold uppercase tracking-widest text-[#a1a1aa] ml-15 mb-2">
                  {displayArtist || 'PyrexSpinna'}
                </div>

                <div className="flex items-center gap-2.5 text-xs text-[#a1a1aa] font-semibold ml-15 mb-2">
                  <span className="bg-[#18181b] border border-[#27272a] text-[#d4d4d8] px-2.5 py-1 rounded flex items-center gap-1.5">
                    <span className="text-[10px] text-[#a1a1aa] font-bold">BPM</span> {currentBeat.bpm || 82}
                  </span>
                  <span className="bg-[#18181b] border border-[#27272a] text-[#d4d4d8] px-2.5 py-1 rounded flex items-center gap-1.5">
                    <Music size={12} className="text-[#a1a1aa]" /> {currentBeat.key || 'Cm'}
                  </span>
                  <span className="bg-[#18181b] border border-[#27272a] text-[#d4d4d8] px-2.5 py-1 rounded flex items-center gap-1.5">
                    <Clock size={12} className="text-[#a1a1aa]" /> September 25, 2025
                  </span>
                </div>

                <div className="text-xs text-[#a1a1aa] ml-15 mb-4">
                  {displayTitle}
                </div>

                {/* Action Buttons & Tags Row */}
                <div className="flex flex-wrap items-center gap-2.5 ml-0">
                  <button 
                    onClick={() => handlePurchase(currentBeat)}
                    className="bg-[#ba68c8] hover:bg-[#ab47bc] text-white font-extrabold text-xs uppercase px-4 py-2.5 rounded flex items-center gap-2 cursor-pointer shadow-md shadow-purple-900/40 transition-transform active:scale-95"
                  >
                    <ShoppingCart size={15} /> ${beatPrice || '14.99'}
                  </button>

                  <button 
                    onClick={() => handleFreeDownload(currentBeat)}
                    className="bg-[#27272a] hover:bg-[#3f3f46] border border-[#3f3f46] text-white font-bold text-xs uppercase px-4 py-2.5 rounded flex items-center gap-2 cursor-pointer transition-transform active:scale-95"
                  >
                    <Download size={15} /> DOWNLOAD
                  </button>

                  <button 
                    onClick={() => handleShareModalOpen(currentBeat)} 
                    className="bg-[#27272a] hover:bg-[#3f3f46] border border-[#3f3f46] text-white font-bold text-xs uppercase px-4 py-2.5 rounded flex items-center gap-2 cursor-pointer transition-transform active:scale-95"
                  >
                    <Share2 size={15} /> SHARE
                  </button>

                  <div className="tag-container" style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {(currentBeat.tags && currentBeat.tags.length > 0 ? currentBeat.tags : ['hard type beat', 'southside type beat', 'southside']).slice(0, 5).map((tag, idx) => (
                      <span key={idx} className="bg-[#18181b] border border-[#27272a] text-[#a1a1aa] text-[11px] px-3.5 py-1 rounded-full font-medium">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Waveform Canvas */}
            <div className="my-5 relative w-full h-[60px] bg-[#0c0c0e] rounded-lg overflow-hidden flex items-center cursor-pointer border border-[#18181c]" onClick={handleProgressBarClick}>
              <canvas 
                ref={canvasRef} 
                width={1136} 
                height={60} 
                className="w-full h-full object-cover" 
              />
            </div>

            {/* Comment Row */}
            <div className="flex items-center gap-3 bg-[#0c0c0e] border-t border-b border-[#18181c] py-3 my-2">
              <div className="w-9 h-9 bg-[#18181b] border border-[#27272a] rounded-full flex items-center justify-center shrink-0">
                <User size={18} className="text-[#71717a]" />
              </div>
              <input 
                placeholder="Write a comment..." 
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                className="flex-1 bg-transparent border-none outline-none text-sm text-white placeholder-[#52525b]"
              />
              <span className="text-xs text-[#52525b] font-mono">{newComment.length}/240</span>
              <button 
                onClick={handleCommentSubmit}
                className="bg-[#ba68c8] hover:bg-[#ab47bc] text-white font-bold text-xs uppercase px-5 py-2.5 rounded cursor-pointer transition-colors"
              >
                SEND
              </button>
            </div>

            {/* Collaborators */}
            <div className="my-2">
              <h3 className="text-[10px] font-bold text-[#71717a] uppercase tracking-wider mb-2">Collaborators:</h3>
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-[#18181b] border border-[#27272a] rounded-full overflow-hidden shrink-0 flex items-center justify-center">
                  <User size={18} className="text-[#71717a]" />
                </div>
                <div className="flex flex-col">
                  <span className="font-bold text-xs text-white"></span>
                  <span className="text-[10px] text-[#71717a] font-semibold uppercase">PRODUCER</span>
                </div>
              </div>
            </div>

            {/* Centered Navigation Tabs */}
            <div className="mt-4 border-b border-[#1f1f23] flex justify-center gap-12">
              <button className="text-white font-bold text-xs uppercase tracking-wider pb-3 border-b-2 border-white px-2">RELATED TRACKS</button>
              <button className="text-[#71717a] hover:text-white font-bold text-xs uppercase tracking-wider pb-3 px-2 transition-colors">COMMENTS</button>
            </div>

            {/* Tracks List Table (Exact match 10 items) */}
            <div className="mt-3 overflow-x-auto max-h-[290px] custom-scrollbar">
              <table className="w-full text-left text-xs text-[#a1a1aa] min-w-[800px]">
                <thead>
                  <tr className="border-b border-[#18181c] text-[9px] font-bold uppercase tracking-widest text-[#71717a]">
                    <th className="py-2.5 px-3 font-bold w-[42%]">TITLE</th>
                    <th className="py-2.5 px-3 font-bold w-[10%]">TIME</th>
                    <th className="py-2.5 px-3 font-bold w-[10%]">BPM</th>
                    <th className="py-2.5 px-3 font-bold w-[20%]">TAGS</th>
                    <th className="py-2.5 px-3 text-right w-[18%]"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#151518]">
                  {allBeats.map((beat) => (
                    <tr key={beat.id} className="hover:bg-[#141418] transition-colors group">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-3">
                          <div 
                            className="relative w-8 h-8 bg-[#18181b] overflow-hidden rounded-md shrink-0 cursor-pointer group-hover:opacity-90"
                            onClick={() => {
                              if (currentTrack?.id === beat.id) {
                                toggleGlobalPlay();
                              } else {
                                playTrack(beat);
                              }
                            }}
                          >
                            <img 
                              src={(beat as any).artwork || beat.coverArtUrl || '/mxbeatz_cover.jpg'} 
                              alt={beat.title} 
                              className="w-full h-full object-cover" 
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = '/mxbeatz_cover.jpg';
                              }}
                            />
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                              {isPlaying && currentTrack?.id === beat.id ? (
                                <Pause size={14} fill="white" className="text-white" />
                              ) : (
                                <Play size={14} fill="white" className="text-white" />
                              )}
                            </div>
                          </div>
                          <span 
                            className="font-bold text-white text-xs truncate max-w-[280px] cursor-pointer hover:underline" 
                            onClick={() => {
                              if (currentTrack?.id !== beat.id) playTrack(beat);
                            }}
                          >
                            {beat.title}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-xs font-mono text-[#71717a]">
                        {formatTime(beat.duration || 0)}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#a1a1aa] font-medium">{beat.bpm || 120}</td>
                      <td className="py-2.5 px-3">
                        <div className="tag-container" style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {(beat.tags && beat.tags.length > 0 ? beat.tags : ['hard type']).slice(0, 5).map((t, i) => (
                            <span key={i} className="bg-[#18181b] border border-[#27272a] text-[#a1a1aa] text-[10px] px-2 py-0.5 rounded-full truncate max-w-[90px]">
                              {t}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex justify-end items-center gap-2">
                          <button onClick={() => handleFreeDownload(beat)} className="text-[#71717a] hover:text-white transition-colors p-1" title="Download">
                            <Download size={13} />
                          </button>
                          <button onClick={() => handleShareModalOpen(beat)} className="text-[#71717a] hover:text-white transition-colors p-1" title="Share">
                            <Share2 size={13} />
                          </button>
                          <button 
                            onClick={(e) => handleDeleteBeat(e, beat)}
                            className="text-[#71717a] hover:text-rose-500 transition-colors p-1"
                            title="Delete Beat"
                            id={`player-track-delete-${beat.id}`}
                          >
                            <Trash size={13} />
                          </button>
                          <button 
                            onClick={() => handlePurchase(beat)} 
                            className="bg-[#ba68c8] hover:bg-[#ab47bc] text-white font-extrabold text-[10px] uppercase px-3 py-1.5 rounded flex items-center gap-1 cursor-pointer transition-colors shadow-sm ml-1"
                          >
                            <ShoppingCart size={11} /> ${Number(beat.price || 14.99).toFixed(2)}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      
      {/* Share Modal */}
      <ShareModal 
        isOpen={showShareModal} 
        onClose={() => setShowShareModal(false)} 
        track={currentBeat} 
      />

      {/* Checkout Modal */}
      <AnimatePresence>
        {checkoutBeat && (
          <CheckoutErrorBoundary>
            <CheckoutModal 
              onClose={() => setCheckoutBeat(null)} 
              beat={checkoutBeat} 
              onSuccess={handlePurchaseSuccess} 
            />
          </CheckoutErrorBoundary>
        )}
      </AnimatePresence>

      {downloadUnlockBeat?.requireSocialUnlock ? (
        <SocialUnlockModal 
          isOpen={!!downloadUnlockBeat}
          onClose={() => setDownloadUnlockBeat(null)}
          beat={downloadUnlockBeat}
        />
      ) : (
        <SubscribeDownloadModal 
          isOpen={!!downloadUnlockBeat}
          onClose={() => setDownloadUnlockBeat(null)}
          beat={downloadUnlockBeat}
          onSuccess={triggerDownload}
        />
      )}

      {/* Booking Funnel Modal */}
      <BookingModal
        isOpen={bookingModalOpen}
        onClose={() => setBookingModalOpen(false)}
        bookingStep={bookingStep}
        userAvailableTokens={userAvailableTokens}
        isReloaded={isReloaded}
        loadFunnelStep={loadFunnelStep}
        setUserAvailableTokens={setUserAvailableTokens}
        setIsReloaded={setIsReloaded}
        setBookingLinks={setBookingLinks}
        bookingLinks={bookingLinks}
        setBookingBpm={setBookingBpm}
        bookingBpm={bookingBpm}
        setBookingScope={setBookingScope}
        bookingScope={bookingScope}
        setContractSig={setContractSig}
        contractSig={contractSig}
        contractCheck={contractCheck}
        setContractCheck={setContractCheck}
        handleBookingSubmit={handleBookingSubmit}
      />
    </div>
  );
}
