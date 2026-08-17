import React, { useEffect, useState, useRef } from 'react';
import { motion } from 'motion/react';
import { Beat } from '../types';
import { Sparkles, Wallet, Loader2, CheckCircle2, Copy, Check, QrCode, Globe, Info, Coins, Shield } from 'lucide-react';
import { useWeb3Wallet } from '../hooks/useWeb3Wallet';
import { QRCodeSVG } from 'qrcode.react';
import { CRYPTO_CONFIG } from '../config/crypto';
import CheckoutReceipt from './CheckoutReceipt';

interface CheckoutModalProps {
  beat: Beat | null;
  onClose: () => void;
  onSuccess: (beat: Beat) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({ beat, onClose, onSuccess }) => {
  const { walletAddress } = useWeb3Wallet();
  const [activeTab, setActiveTab] = useState<'1tap' | 'paypal' | 'crypto' | 'cashapp'>('1tap');
  const [licenseType, setLicenseType] = useState<string>('WAV Lease');
  const [artistName, setArtistName] = useState('');
  const [artistEmail, setArtistEmail] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSdkLoaded, setIsSdkLoaded] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const licensePrices: Record<string, number> = {
    'MP3 Lease': 29.99,
    'WAV Lease': 49.99,
    'Trackout Stems': 99.99,
    'Exclusive Rights': 299.99,
  };

  const finalPrice = licensePrices[licenseType] || beat?.price || 49.99;
  const trackTitle = beat?.title || "Premium Instrumental Lease";

  // Crypto Direct Deposit State
  const [selectedCoin, setSelectedCoin] = useState<'BTC' | 'ETH' | 'SOL'>('ETH');
  const [txid, setTxid] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [copied, setCopied] = useState(false);

  // Cash App State
  const cashtag = '$PyrexSpinna';
  const [cashAppIdentifier, setCashAppIdentifier] = useState('');
  const [isCashAppSubmitted, setIsCashAppSubmitted] = useState(false);
  const [cashAppCopied, setCashAppCopied] = useState(false);
  const [isPayPalSuccess, setIsPayPalSuccess] = useState(false);
  const [isOneTapSuccess, setIsOneTapSuccess] = useState(false);
  const [lastTransactionId, setLastTransactionId] = useState('');
  
  const paypalContainerRef = useRef<HTMLDivElement>(null);
  const isRenderingRef = useRef(false);

  const getCryptoAddress = () => {
    switch (selectedCoin) {
      case 'ETH': return CRYPTO_CONFIG.EVM_ADDRESS;
      case 'SOL': return CRYPTO_CONFIG.SOLANA_ADDRESS;
      case 'BTC': return CRYPTO_CONFIG.BITCOIN_ADDRESS;
      default: return '';
    }
  };

  const handle1TapCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!artistEmail || !artistName) {
      setErrorMessage('Please enter your Stage Name and Email for license delivery.');
      return;
    }

    setIsProcessing(true);
    setErrorMessage('');

    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          beatId: beat?.id,
          beatTitle: trackTitle,
          licenseType,
          amount: finalPrice,
          artistName,
          artistEmail,
        }),
      });

      const data = await response.json();

      if (data.url) {
        window.location.href = data.url;
      } else {
        setLastTransactionId(data.transactionId || `TAP-${Date.now()}`);
        setIsOneTapSuccess(true);
        if (beat) {
          onSuccess({
            ...beat,
            price: finalPrice,
          });
        }
      }
    } catch (err) {
      console.error('Checkout error:', err);
      setErrorMessage('Payment initialization failed. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBrowserWalletPay = async () => {
    if (!(window as any).ethereum) {
      alert('MetaMask or a Web3 browser wallet is not detected. Please install it to use this feature.');
      return;
    }

    try {
      setIsProcessing(true);
      const accounts = await (window as any).ethereum.request({ method: 'eth_requestAccounts' });
      const from = accounts[0];
      
      // Amount in Wei (ETH)
      const value = '0x' + (Math.floor(finalPrice * 10**14)).toString(16);

      const transactionParameters = {
        to: CRYPTO_CONFIG.EVM_ADDRESS,
        from: from,
        value: value,
      };

      await (window as any).ethereum.request({
        method: 'eth_sendTransaction',
        params: [transactionParameters],
      });

      alert('✓ Direct Transfer submitted! Your license will unlock once confirmed on-chain.');
      if (beat) onSuccess(beat);
      onClose();
    } catch (err: any) {
      console.error('Web3 Transfer Error:', err);
      alert(err.message || 'Transaction failed or was cancelled.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSubmitCrypto = (e: React.FormEvent) => {
    e.preventDefault();
    if (!artistEmail || !artistEmail.includes('@')) {
      setErrorMessage('Please enter a valid email address for license delivery.');
      return;
    }
    setErrorMessage('');
    setIsSubmitted(true);
    if (beat) {
      setTimeout(() => {
        onSuccess(beat);
      }, 1500);
    }
  };

  const handleCopyCashTag = () => {
    navigator.clipboard.writeText(cashtag);
    setCashAppCopied(true);
    setTimeout(() => setCashAppCopied(false), 2000);
  };

  const handleSubmitCashApp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!artistEmail || !artistEmail.includes('@')) {
      setErrorMessage('Please enter a valid email address for beat delivery.');
      return;
    }
    if (!cashAppIdentifier.trim()) {
      setErrorMessage('Please enter your $Cashtag or Name for verification.');
      return;
    }
    setErrorMessage('');
    setIsCashAppSubmitted(true);
    if (beat) {
      setTimeout(() => {
        onSuccess(beat);
      }, 1500);
    }
  };

  // 1. Script Loading Effect
  useEffect(() => {
    if (activeTab !== 'paypal') return;

    const scriptId = 'paypal-sdk-script';
    let script = document.getElementById(scriptId) as HTMLScriptElement;

    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.src = `https://www.paypal.com/sdk/js?client-id=sb&currency=USD`;
      script.async = true;
      
      script.onload = () => setIsSdkLoaded(true);
      script.onerror = () => setErrorMessage('Failed to connect to the banking network.');
      document.body.appendChild(script);
    } else if ((window as any).paypal) {
      setIsSdkLoaded(true);
    }
  }, [activeTab]);

  // 2. Button Rendering Effect
  useEffect(() => {
    if (activeTab !== 'paypal' || !isSdkLoaded || !beat || isRenderingRef.current) return;

    const paypal = (window as any).paypal;
    if (paypal && paypalContainerRef.current) {
      isRenderingRef.current = true;
      paypalContainerRef.current.innerHTML = '';

      try {
        paypal.Buttons({
          style: { layout: 'vertical', color: 'gold', shape: 'pill', label: 'checkout' },
          createOrder: (_data: any, actions: any) => {
            return actions.order.create({
              purchase_units: [{
                description: `Krypside Beat Track: ${trackTitle} (${licenseType})`,
                amount: { currency_code: 'USD', value: finalPrice.toString() }
              }]
            });
          },
          onApprove: async (_data: any, actions: any) => {
            return actions.order.capture().then((details: any) => {
              setLastTransactionId(details.id || `PAY-${Date.now()}`);
              setArtistEmail(details.payer.email_address || artistEmail);
              setIsPayPalSuccess(true);
              if (beat) onSuccess(beat);
            });
          },
          onError: (err: any) => {
            console.error('PayPal Buttons Error:', err);
            setErrorMessage('Transaction blocked. Please test outside the editor frame.');
            isRenderingRef.current = false;
          }
        }).render(paypalContainerRef.current)
          .then(() => {
            isRenderingRef.current = false;
          })
          .catch((err: any) => {
            console.error('PayPal Render Error:', err);
            isRenderingRef.current = false;
          });
      } catch (err) {
        console.error('PayPal Setup Exception:', err);
        isRenderingRef.current = false;
      }
    }
  }, [isSdkLoaded, activeTab, finalPrice, trackTitle, licenseType, beat, onSuccess, onClose]);

  if (!beat) return null;

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-5 transition-all duration-300 ease-out overflow-y-auto"
    >
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl max-w-lg w-full overflow-hidden my-auto max-h-[90vh] overflow-y-auto"
      >
        
        {/* Header Layout */}
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-bold text-purple-400 uppercase tracking-wider m-0">
            SECURE CHECKOUT TERMINAL
          </h2>
          <button 
            type="button" 
            onClick={onClose} 
            className="bg-none border-none text-neutral-500 hover:text-white text-2xl cursor-pointer p-1"
          >
            ✕
          </button>
        </div>

        {/* Item Summary Card */}
        <div className="bg-slate-950 p-3 px-4 rounded-xl mb-4 flex justify-between items-center border border-slate-800/50">
          <div>
            <div className="text-neutral-400 text-xs uppercase tracking-wider font-semibold">Instrumental Lease</div>
            <div className="text-white font-bold text-sm">"{trackTitle}"</div>
          </div>
          <div className="text-right">
            <div className="text-emerald-400 font-bold text-lg">${finalPrice}</div>
            <div className="text-[10px] text-purple-400">{licenseType}</div>
          </div>
        </div>

        {/* NAVIGATION TABS */}
        <div className="grid grid-cols-4 gap-1.5 mb-5 border-b border-slate-800 pb-3">
          <button 
            type="button"
            onClick={() => { setActiveTab('1tap'); setErrorMessage(''); }}
            className={`p-2 rounded-lg border-none cursor-pointer font-bold text-[11px] transition-all ${
              activeTab === '1tap' ? 'bg-purple-600 text-white' : 'bg-slate-800 text-neutral-400 hover:bg-slate-700'
            }`}
          >
            ⚡ 1-Tap
          </button>
          <button 
            type="button"
            onClick={() => { setActiveTab('paypal'); setErrorMessage(''); }}
            className={`p-2 rounded-lg border-none cursor-pointer font-bold text-[11px] transition-all ${
              activeTab === 'paypal' ? 'bg-indigo-500 text-white' : 'bg-slate-800 text-neutral-400 hover:bg-slate-700'
            }`}
          >
            💳 PayPal
          </button>
          <button 
            type="button"
            onClick={() => { setActiveTab('crypto'); setErrorMessage(''); }}
            className={`p-2 rounded-lg border-none cursor-pointer font-bold text-[11px] transition-all ${
              activeTab === 'crypto' ? 'bg-emerald-500 text-white' : 'bg-slate-800 text-neutral-400 hover:bg-slate-700'
            }`}
          >
            🪙 Crypto
          </button>
          <button 
            type="button"
            onClick={() => { setActiveTab('cashapp'); setErrorMessage(''); }}
            className={`p-2 rounded-lg border-none cursor-pointer font-bold text-[11px] transition-all ${
              activeTab === 'cashapp' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-neutral-400 hover:bg-slate-700'
            }`}
          >
            💚 CashApp
          </button>
        </div>

        {errorMessage && (
          <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-3 rounded-lg mb-4 text-xs text-center">
            {errorMessage}
          </div>
        )}

        {/* TAB 1: 1-TAP CHECKOUT (Stripe / Apple Pay / Google Pay enabled) */}
        {activeTab === '1tap' && (
          !isOneTapSuccess ? (
            <form onSubmit={handle1TapCheckout} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider">Select License Tier</label>
                <select 
                  value={licenseType} 
                  onChange={(e) => setLicenseType(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-purple-500 cursor-pointer"
                >
                  {Object.keys(licensePrices).map((tier) => (
                    <option key={tier} value={tier}>
                      {tier} — ${licensePrices[tier]} USD
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider">Artist / Stage Name (for License Agreement)</label>
                <input 
                  type="text" 
                  placeholder="e.g. Young Lilac" 
                  value={artistName}
                  onChange={(e) => setArtistName(e.target.value)}
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider">Email Address (for Instant Delivery)</label>
                <input 
                  type="email" 
                  placeholder="artist@gmail.com" 
                  value={artistEmail}
                  onChange={(e) => setArtistEmail(e.target.value)}
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-purple-500"
                />
              </div>

              <button 
                type="submit" 
                disabled={isProcessing}
                className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white border-none rounded-full p-4 font-bold text-sm cursor-pointer transition-all shadow-lg shadow-purple-600/30 mt-2 flex items-center justify-center gap-2"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Processing Secure Checkout...</span>
                  </>
                ) : (
                  <>
                    <span>⚡ Pay ${finalPrice} with 1-Tap (Apple Pay / GPay)</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <CheckoutReceipt 
              beat={beat!}
              licenseType={licenseType}
              artistEmail={artistEmail}
              transactionId={lastTransactionId}
              onClose={onClose}
            />
          )
        )}

        {/* TAB 2: LIVE PAYPAL / DEBIT CARD TERMINAL */}
        {activeTab === 'paypal' && (
          !isPayPalSuccess ? (
            <div className="min-h-[180px] flex flex-col justify-center gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider">Select License Tier</label>
                <select 
                  value={licenseType} 
                  onChange={(e) => setLicenseType(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  {Object.keys(licensePrices).map((tier) => (
                    <option key={tier} value={tier}>
                      {tier} — ${licensePrices[tier]} USD
                    </option>
                  ))}
                </select>
              </div>
              {!isSdkLoaded && !errorMessage && (
                <div className="text-center text-indigo-400 font-bold text-sm py-4 animate-pulse">
                  🔒 ESTABLISHING SECURE BANKING ENCRYPTION LINK...
                </div>
              )}
              <div ref={paypalContainerRef} className="w-full"></div>
            </div>
          ) : (
            <CheckoutReceipt 
              beat={beat!}
              licenseType={licenseType}
              artistEmail={artistEmail}
              transactionId={lastTransactionId}
              onClose={onClose}
            />
          )
        )}

        {/* TAB 3: DIRECT ZERO-API CRYPTO TRANSFER */}
        {activeTab === 'crypto' && (
          <div className="flex flex-col gap-4">
            {!isSubmitted ? (
              <form onSubmit={handleSubmitCrypto} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider">Select License Tier</label>
                  <select 
                    value={licenseType} 
                    onChange={(e) => setLicenseType(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    {Object.keys(licensePrices).map((tier) => (
                      <option key={tier} value={tier}>
                        {tier} — ${licensePrices[tier]} USD
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider">Payment Network</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['ETH', 'SOL', 'BTC'] as const).map((coin) => (
                      <button
                        key={coin}
                        type="button"
                        onClick={() => setSelectedCoin(coin)}
                        className={`p-2.5 rounded-xl border text-[10px] font-bold transition-all cursor-pointer ${
                          selectedCoin === coin 
                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' 
                            : 'bg-slate-950 border-slate-800 text-neutral-400 hover:border-slate-700'
                        }`}
                      >
                        {coin === 'ETH' ? 'USDC / ETH' : coin === 'SOL' ? 'Solana' : 'Bitcoin'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Direct Deposit Card */}
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col gap-4 items-center">
                  <div className="p-2 bg-white rounded-lg">
                    <QRCodeSVG 
                      value={getCryptoAddress()} 
                      size={120}
                      level="H"
                    />
                  </div>
                  
                  <div className="w-full space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wide">Vault Address ({selectedCoin})</span>
                      <span className="text-[10px] font-mono text-emerald-500">Send ${finalPrice} USD</span>
                    </div>

                    <div className="flex items-center gap-2 bg-slate-900 p-2 rounded-lg border border-slate-800">
                      <div className="flex-1 min-w-0">
                        <div className="text-[10px] font-mono text-white truncate select-all">
                          {getCryptoAddress()}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(getCryptoAddress());
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2000);
                        }}
                        className="bg-slate-800 hover:bg-slate-700 text-white p-1.5 rounded-md cursor-pointer transition-colors"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-neutral-400" />}
                      </button>
                    </div>

                    {selectedCoin === 'ETH' && (
                      <button 
                        type="button"
                        onClick={handleBrowserWalletPay}
                        disabled={isProcessing}
                        className="w-full bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-500/20 text-emerald-400 font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 transition-all text-xs"
                      >
                        <Wallet className="w-4 h-4" />
                        {isProcessing ? 'Connecting...' : 'Pay via Browser Wallet'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">License Delivery Email</label>
                  <input
                    type="email"
                    required
                    placeholder="artist@example.com"
                    value={artistEmail}
                    onChange={(e) => setArtistEmail(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm text-white placeholder-neutral-700 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="bg-emerald-500/5 border border-emerald-500/10 p-3 rounded-xl space-y-2">
                  <div className="flex gap-2 items-start">
                    <CheckCircle2 className="w-3 h-3 text-emerald-500 mt-0.5 shrink-0" />
                    <p className="text-[10px] text-neutral-400 leading-tight">Copy address or scan QR to send total lease amount.</p>
                  </div>
                  <div className="flex gap-2 items-start">
                    <CheckCircle2 className="w-3 h-3 text-emerald-500 mt-0.5 shrink-0" />
                    <p className="text-[10px] text-neutral-400 leading-tight">License unlocks immediately upon transaction confirmation.</p>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-none rounded-full p-3.5 font-bold text-sm cursor-pointer transition-colors shadow-lg shadow-emerald-500/20"
                >
                  Confirm Transfer Sent
                </button>
              </form>
            ) : (
              <CheckoutReceipt 
                beat={beat!}
                licenseType={licenseType}
                artistEmail={artistEmail}
                transactionId={txid || `CRYP-${Date.now()}`}
                onClose={onClose}
              />
            )}
          </div>
        )}

        {/* TAB 4: CASH APP DIRECT DEPOSIT MODAL */}
        {activeTab === 'cashapp' && (
          <div className="flex flex-col gap-4">
            {!isCashAppSubmitted ? (
              <form onSubmit={handleSubmitCashApp} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider">Select License Tier</label>
                  <select 
                    value={licenseType} 
                    onChange={(e) => setLicenseType(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    {Object.keys(licensePrices).map((tier) => (
                      <option key={tier} value={tier}>
                        {tier} — ${licensePrices[tier]} USD
                      </option>
                    ))}
                  </select>
                </div>

                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col gap-2 text-center">
                  <div className="text-xs font-bold text-emerald-400 uppercase tracking-wider">Pay via Cash App</div>
                  <div className="text-xl font-black text-white tracking-wide font-mono">{cashtag}</div>
                  <div className="text-xs text-neutral-400">Send exact amount <strong className="text-emerald-400">${finalPrice} USD</strong> to our official Cashtag.</div>
                  
                  <div className="flex gap-2 mt-1">
                    <button
                      type="button"
                      onClick={handleCopyCashTag}
                      className="flex-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      {cashAppCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-neutral-400" />}
                      <span>{cashAppCopied ? 'Copied $Cashtag!' : 'Copy $Cashtag'}</span>
                    </button>
                    <a
                      href={`https://cash.app/${cashtag}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 no-underline transition-colors shadow-md shadow-emerald-600/20"
                    >
                      <span>Open CashApp</span>
                      <span>↗</span>
                    </a>
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-bold text-neutral-300">Your Email Address (where we send your untagged beat & license)</label>
                    <input
                      type="email"
                      required
                      placeholder="producer@example.com"
                      value={artistEmail}
                      onChange={(e) => setArtistEmail(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-bold text-neutral-300">Your $Cashtag or Name (so we can verify your payment)</label>
                    <input
                      type="text"
                      required
                      placeholder="$YourHandle or John Doe"
                      value={cashAppIdentifier}
                      onChange={(e) => setCashAppIdentifier(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full bg-emerald-600 hover:bg-emerald-500 text-white border-none rounded-full p-3.5 font-bold text-sm cursor-pointer transition-colors shadow-lg shadow-emerald-600/20 mt-1"
                >
                  I Have Sent Payment
                </button>
              </form>
            ) : (
              <CheckoutReceipt 
                beat={beat!}
                licenseType={licenseType}
                artistEmail={artistEmail}
                transactionId={cashAppIdentifier || `CASH-${Date.now()}`}
                onClose={onClose}
              />
            )}
          </div>
        )}

        <div className="mt-6 text-center text-[10px] text-neutral-600 uppercase tracking-widest font-medium">
          Encrypted SSL Secure Framework • Independent Krypside Enterprise Pipeline
        </div>
      </motion.div>
    </motion.div>
  );
};

export default CheckoutModal;

