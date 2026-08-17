import React, { useState } from 'react';
import { X, Copy, Check, Shield, Wallet, Zap, Coins, Globe, Info } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { CRYPTO_CONFIG } from '../config/crypto';

interface CryptoCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  beatTitle: string;
  amount: number;
  licenseType: string;
}

type CryptoTab = 'evm' | 'solana' | 'bitcoin';

export default function CryptoCheckoutModal({ isOpen, onClose, beatTitle, amount, licenseType }: CryptoCheckoutModalProps) {
  const [activeTab, setActiveTab] = useState<CryptoTab>('evm');
  const [copied, setCopied] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  if (!isOpen) return null;

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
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
      
      // Amount in Wei (ETH) - simple estimation for demonstration
      // In production, you'd fetch current ETH price or use USDC
      const value = '0x' + (Math.floor(amount * 10**14)).toString(16); // Very rough ETH conversion

      const transactionParameters = {
        to: CRYPTO_CONFIG.EVM_ADDRESS,
        from: from,
        value: value,
      };

      await (window as any).ethereum.request({
        method: 'eth_sendTransaction',
        params: [transactionParameters],
      });

      alert('Transaction submitted! Your download link will unlock once confirmed on-chain.');
      onClose();
    } catch (err: any) {
      console.error('Web3 Transfer Error:', err);
      alert(err.message || 'Transaction failed or was cancelled.');
    } finally {
      setIsProcessing(false);
    }
  };

  const getAddress = () => {
    switch (activeTab) {
      case 'evm': return CRYPTO_CONFIG.EVM_ADDRESS;
      case 'solana': return CRYPTO_CONFIG.SOLANA_ADDRESS;
      case 'bitcoin': return CRYPTO_CONFIG.BITCOIN_ADDRESS;
      default: return '';
    }
  };

  const getNetworkName = () => {
    switch (activeTab) {
      case 'evm': return 'Ethereum / Polygon / Arbitrum';
      case 'solana': return 'Solana Network';
      case 'bitcoin': return 'Bitcoin Network';
      default: return '';
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
        {/* Header */}
        <div className="p-6 border-b border-neutral-800 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-500/10 rounded-xl flex items-center justify-center">
              <Coins className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white leading-none">Crypto Checkout</h2>
              <p className="text-xs text-neutral-500 mt-1">Direct Zero-API Wallet Transfer</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-neutral-800 rounded-lg text-neutral-400 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-neutral-800">
          <button 
            onClick={() => setActiveTab('evm')}
            className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider transition-all border-b-2 ${activeTab === 'evm' ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5' : 'border-transparent text-neutral-500 hover:text-neutral-300'}`}
          >
            USDC / ETH
          </button>
          <button 
            onClick={() => setActiveTab('solana')}
            className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider transition-all border-b-2 ${activeTab === 'solana' ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5' : 'border-transparent text-neutral-500 hover:text-neutral-300'}`}
          >
            Solana
          </button>
          <button 
            onClick={() => setActiveTab('bitcoin')}
            className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider transition-all border-b-2 ${activeTab === 'bitcoin' ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5' : 'border-transparent text-neutral-500 hover:text-neutral-300'}`}
          >
            Bitcoin
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          <div className="bg-neutral-950 rounded-xl p-4 border border-neutral-800 mb-6">
            <div className="flex justify-between items-center mb-1">
              <span className="text-[10px] font-bold text-neutral-500 uppercase">Item</span>
              <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest">Awaiting Transfer</span>
            </div>
            <div className="text-sm font-bold text-white mb-2">{beatTitle} ({licenseType})</div>
            <div className="flex justify-between items-center pt-2 border-t border-neutral-900">
              <span className="text-xs text-neutral-400">Amount Due</span>
              <span className="text-lg font-bold text-emerald-400">${amount.toFixed(2)} USD</span>
            </div>
          </div>

          {/* QR & Address Section */}
          <div className="flex flex-col items-center gap-6">
            <div className="p-3 bg-white rounded-xl shadow-lg shadow-white/5">
              <QRCodeSVG 
                value={getAddress()} 
                size={160}
                level="H"
                includeMargin={false}
              />
            </div>

            <div className="w-full space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-neutral-500 uppercase mb-2 text-center">
                  Destination {getNetworkName()} Address
                </label>
                <div className="flex gap-2">
                  <div className="flex-1 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-xs font-mono text-neutral-300 truncate flex items-center">
                    {getAddress()}
                  </div>
                  <button 
                    onClick={() => handleCopy(getAddress())}
                    className="p-2 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-emerald-400 transition-all active:scale-95"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {activeTab === 'evm' && (
                <button 
                  onClick={handleBrowserWalletPay}
                  disabled={isProcessing}
                  className="w-full bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-500/20 text-emerald-400 font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                >
                  <Wallet className="w-4 h-4" />
                  {isProcessing ? 'Connecting Wallet...' : 'Pay via Browser Wallet'}
                </button>
              )}
            </div>
          </div>

          {/* Instructions */}
          <div className="mt-8 space-y-3">
            <div className="flex gap-3 text-left">
              <div className="w-5 h-5 rounded-full bg-neutral-800 flex items-center justify-center text-[10px] font-bold text-neutral-400 flex-shrink-0">1</div>
              <p className="text-xs text-neutral-400">Copy address or scan QR code using your wallet app.</p>
            </div>
            <div className="flex gap-3 text-left">
              <div className="w-5 h-5 rounded-full bg-neutral-800 flex items-center justify-center text-[10px] font-bold text-neutral-400 flex-shrink-0">2</div>
              <p className="text-xs text-neutral-400">Send the exact total lease amount in the chosen currency.</p>
            </div>
            <div className="flex gap-3 text-left">
              <div className="w-5 h-5 rounded-full bg-neutral-800 flex items-center justify-center text-[10px] font-bold text-neutral-400 flex-shrink-0">3</div>
              <p className="text-xs text-neutral-400">Download link unlocks automatically once transaction is confirmed on-chain.</p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-neutral-950/50 border-t border-neutral-800 flex items-center justify-center gap-2">
          <Shield className="w-3 h-3 text-neutral-600" />
          <span className="text-[10px] text-neutral-600 font-bold uppercase tracking-wider">Secured Direct Transfer Protocol</span>
        </div>
      </div>
    </div>
  );
}
