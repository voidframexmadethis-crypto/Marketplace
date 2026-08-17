
export const GA_MEASUREMENT_ID = (import.meta as any).env?.VITE_GA_MEASUREMENT_ID;

const isAdmin = () => {
  return localStorage.getItem('pyrex_admin_session') === 'true' || 
         localStorage.getItem('isAdmin') === 'true';
};

export const initGA = () => {
  if (typeof window === 'undefined' || !GA_MEASUREMENT_ID || isAdmin()) return;

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
  document.head.appendChild(script);

  window.dataLayer = window.dataLayer || [];
  function gtag(...args: any[]) {
    window.dataLayer.push(arguments);
  }
  gtag('js', new Date());
  gtag('config', GA_MEASUREMENT_ID);
};

export const trackPageView = (path: string) => {
  if (typeof window === 'undefined' || !GA_MEASUREMENT_ID || isAdmin()) return;
  window.gtag?.('config', GA_MEASUREMENT_ID, { page_path: path });
};

export const trackBeatPlay = (beatTitle: string) => {
  if (typeof window === 'undefined' || !GA_MEASUREMENT_ID || isAdmin()) return;
  window.gtag?.('event', 'beat_play', {
    event_category: 'Engagement',
    event_label: beatTitle,
  });
};

export const trackBeatDownload = (beatTitle: string) => {
  if (typeof window === 'undefined' || !GA_MEASUREMENT_ID || isAdmin()) return;
  window.gtag?.('event', 'beat_download', {
    event_category: 'Conversion',
    event_label: beatTitle,
  });
};

export const trackPurchase = (amount: number, currency: string = 'USD') => {
  if (typeof window === 'undefined' || !GA_MEASUREMENT_ID || isAdmin()) return;
  window.gtag?.('event', 'purchase', {
    value: amount,
    currency: currency,
  });
};

declare global {
  interface Window {
    dataLayer: any[];
    gtag: (...args: any[]) => void;
  }
}
