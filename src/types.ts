export interface SocialLink {
  id: string;
  platform: string;
  url: string;
}

export interface MarketingConfig {
  autoPostVideo: boolean;
  autoPostMasterToggle?: boolean;
  youtubeVideoGen: boolean;
  tiktokVideoGen: boolean;
  tiktokShortFormSwitch?: boolean;
  youtubeTargetChannel: string;
  tiktokTargetChannel: string;
  youtubeCompanionUrl: string;
  soundcloudSyncLink: string;
  audiomackEmbedCode: string;
  tiktokTrendingAudioSync: string;
  dspDistributionOptIn: boolean;
  spotifyArtistLink: string;
  appleMusicArtistLink: string;
  upcCoreField: string;
  googleAnalyticsCode: string;
  metaPixelId: string;
  googleAdsTracker: string;
  pinterestTagId: string;
  tiktokPixelId: string;
  utmCampaignBuilder: string;
  smartLinkShortUrl: string;
  autoSocialCopy: string;
  directCheckoutShortcut: string;
  emailReceiptLayout: 'Standard' | 'Compact' | 'Custom';
  mailingListTrigger: boolean;
  socialShareArray: string;
  rssPodcastFeed: boolean;
  airbitFeaturedBid: string;
  localStorageBackupRegistry: boolean;
  tosComplianceMatrix: boolean;
}

export interface Profile {
  name: string;
  bio: string;
  avatarUrl: string;
  bannerUrl?: string;
  voiceTagUrl?: string;
  paypalEmail?: string;
  socialLinks: SocialLink[];
  marketingConfig?: MarketingConfig;
}

export interface YouTubeVideo {
  id: string;
  title: string;
  videoId: string;
}

export interface License {
  type: string;
  price: number;
  agreementUrl?: string;
}

export interface Tier {
  level: string;
  price: number;
}

export interface BulkDiscount {
  threshold: number;
  discountPercentage: number;
}

export interface SocialUnlock {
  id: string;
  requiredAction: 'SPOTIFY_FOLLOW' | 'YOUTUBE_SUBSCRIBE' | 'EMAIL_LIST';
  targetAccountId: string;
  freeDownloadFileType: 'MP3' | 'M4A';
}

export interface PublishingMetadata {
  ipiNumber: string;
  proName: 'ASCAP' | 'BMI' | 'PRS' | 'SESAC' | 'SOCAN' | 'None';
  writerSplit: number;
  publisherSplit: number;
  isRegistered: boolean;
  registrationId?: string;
  isrc?: string;
  iswc?: string;
}

export interface Beat {
  isPlaceholder?: boolean;
  id: string;
  title: string;
  producer: string;
  bpm: number;
  key: string;
  camelotCode?: string;
  mode?: string;
  price: number;
  priceMp3?: number;
  priceWav?: number;
  coverArtUrl: string;
  artworkUrl?: string;
  previewUrl?: string;
  directAudioUrl?: string; // External direct streaming URL (Internet Archive / S3)
  backupArtworkUrl?: string; // Fallback cloud graphic link
  r2ArtworkUrl?: string; // Ultra-fast CDN Fallback graphic link
  audioUrl: string; // The URL to play (tagged MP3)
  backupAudioUrl?: string; // Fallback cloud stream link
  archiveUrl?: string; // Permanent Internet Archive mirror link
  r2AudioUrl?: string; // Ultra-fast CDN Fallback stream link
  untaggedM4aUrl?: string; // High quality untagged M4A
  stemsZipUrl?: string; // ZIP file with stems
  watermarkedAudioUrl?: string; // Watermarked version for preview
  storageClusterNode?: string; // Infinite cluster mass storage shard partition
  visibility: 'Public' | 'Private' | 'Unlisted';
  trackType: 'Beat' | 'Chorus' | 'Song' | 'Top Line' | 'Vocals';
  flashSaleEnabled?: boolean;
  couponCode?: string;
  couponDiscountPercent?: number;
  couponExpirationMode?: string;
  couponExpirationDate?: string;
  couponExpirationHours?: number;
  originalPrice?: number;
  excludeFromBulkDiscounts?: boolean;
  licenses?: {
    mp3Lease: { enabled: boolean; price: number };
    wavLease: { enabled: boolean; price: number };
    premiumLease: { enabled: boolean; price: number };
    unlimitedLease: { enabled: boolean; price: number };
    exclusive: { enabled: boolean; price: number };
  };
  customLicenses?: License[];
  tieredPricing?: Tier[];
  bulkDiscount?: BulkDiscount;
  freeDownload?: { 
    enabled: boolean; 
    requirement: 'email' | 'social' | 'none';
    protection: 'tagged' | 'untagged';
    socialGate?: 'youtube' | 'soundcloud' | 'profile';
    redirectUrl?: string;
  };
  downloadMode?: string;
  isFreeDownload?: boolean;
  requireSocialUnlock?: boolean;
  youtubeChannelUrl?: string;
  tiktokProfileUrl?: string;
  taggedAudioUrl?: string;
  socialUnlocks?: SocialUnlock[];
  redirectUrl?: string;
  isExclusive?: boolean;
  contentIdEnabled?: boolean;
  likes?: number;
  dislikes?: number;
  plays?: number;
  shares?: number;
  purchases?: number;
  earnings?: number;
  downloads?: number;
  mood?: string[];
  moods?: string[];
  energyLevel?: 'Low' | 'Medium' | 'High';
  isAIFree?: boolean;
  isVerified?: boolean;
  tags?: string[];
  isLocal?: boolean;
  isHumanUploaded?: boolean;
  userId?: string;
  createdAt?: any;
  updatedAt?: any;
  releaseDate?: string;
  gear?: string;
  instruments?: string[];
  primaryGenre?: string;
  secondaryGenre?: string;
  isExplicit?: boolean;
  isInstrumental?: boolean;
  fileHash?: string;
  usedSamples?: boolean;
  sampleName?: string;
  sampleSource?: string;
  collaboratorsList?: { email: string; sharePercentage: number; publishingPercentage: number; role?: string }[];
  youtubeVideoUrl?: string;
  productionYear?: number;
  duration?: number; // Duration in seconds
  publishing?: PublishingMetadata;
  isrcCode?: string;
  iswcCode?: string;
  upcCode?: string;
  publisher?: string;
  composers?: string;
  proIpi?: string;
  copyrightLine?: string;
  licenseStatus?: 'active' | 'revoked' | 'flagged';
  streamingToken?: string;
  isPermanent?: boolean;
}

export type MarketingErrorCode = 
  | 'AD_BLOCKER_DETECTED' 
  | 'API_RATE_LIMIT_EXCEEDED' 
  | 'OAUTH_POPUP_BLOCKED' 
  | 'UNKNOWN_MARKETING_ERROR';

export interface MarketingErrorContext {
  componentName: string;
  context?: Record<string, any>;
  onEmailCaptureFallback?: () => void;
  onBypassSocialCheck?: () => void;
  onCheckoutFallback?: () => void;
}

export interface Analytics {
  siteVisits: number;
  uniqueVisitors: number;
  totalPlays: number;
  totalShares: number;
  downloads: number;
  totalEarnings?: number;
  platformFees?: number;
}

export interface Subscriber {
  email: string;
  subscribedAt: string;
}

export interface StoreState {
  profile: Profile;
  videos: YouTubeVideo[];
  beats: Beat[];
  archivedBeats: Beat[];
  subscribers?: Subscriber[];
  analytics: Analytics;
  isLoading: boolean;
  error?: { message: string; type: 'error' | 'warning' | 'info' } | null;
}

declare global {
  interface Window {
    puter?: any;
    saveBeat?: (file: File) => void;
    hardcodeBeatToBrowser?: (title: string, audioFile: File | Blob) => Promise<boolean>;
    getHardcodedBeats?: () => Promise<any[]>;
    resolvePyrexSpinnaAudioStream?: (trackObject: any) => string;
    PyrexSpinnaMasterAudio?: any;
    PyrexSpinnaPlayer?: {
      playBeat: (url: string) => void;
      pause: () => void;
      setVolume: (val: number) => void;
      seek?: (time: number) => void;
      play?: (target?: any) => void;
      getStats?: () => any;
    };
  }
}

