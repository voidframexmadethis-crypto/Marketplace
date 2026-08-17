import React, { useState } from 'react';
import { Copy, Check, AlertTriangle } from 'lucide-react';

export default function CryptoPayment() {
  const [copied, setCopied] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [formData, setFormData] = useState({ orderId: '', txHash: '' });

  const walletAddress = 'YOUR_POLYGON_USDC_WALLET_ADDRESS_HERE';

  const copyAddress = () => {
    navigator.clipboard.writeText(walletAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    console.log("Submitted Payment:", formData);
    setSubmitted(true);
  };

  return (
    <div className="mt-8 p-6 bg-zinc-900 border border-zinc-700 font-mono text-blue-400">
      <h3 className="text-white font-bold mb-4 uppercase tracking-widest">Pay with Crypto (USDC)</h3>
      
      {/* Warning */}
      <div className="mb-6 p-4 bg-red-950/30 border border-red-800 text-red-300 text-xs flex gap-3">
        <AlertTriangle className="flex-shrink-0" size={16} />
        <p>⚠️ Send ONLY <strong>USDC (Polygon Network)</strong> to this address. Sending on the wrong network will result in permanent loss.</p>
      </div>

      <div className="flex flex-col items-center mb-6">
        <img 
          src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${walletAddress}`} 
          alt="Crypto QR Code" 
          className="w-32 h-32 bg-white p-2 mb-4" 
        />
        
        <div className="w-full max-w-sm flex gap-2">
          <input type="text" value={walletAddress} readOnly className="flex-grow bg-black p-2 text-xs text-blue-300 border border-blue-800" />
          <button onClick={copyAddress} className="bg-blue-600 text-white px-4 py-2 hover:bg-blue-500 transition-colors">
             {copied ? <Check size={16} /> : <Copy size={16} />}
          </button>
        </div>
      </div>

      {!submitted ? (
        <form onSubmit={handleSubmit} className="border-t border-zinc-700 pt-6">
          <h4 className="text-white font-bold mb-4 uppercase text-sm">Verify Payment</h4>
          <div className="mb-4">
            <label className="block text-[10px] uppercase mb-1">Order Number / Email</label>
            <input type="text" value={formData.orderId} onChange={e => setFormData({...formData, orderId: e.target.value})} className="w-full bg-black p-2 border border-zinc-700 text-xs" required />
          </div>
          <div className="mb-4">
            <label className="block text-[10px] uppercase mb-1">Transaction Hash (TxID)</label>
            <input type="text" value={formData.txHash} onChange={e => setFormData({...formData, txHash: e.target.value})} className="w-full bg-black p-2 border border-zinc-700 text-xs" required />
          </div>
          <button type="submit" className="w-full bg-green-900 text-green-200 py-3 font-bold uppercase hover:bg-green-800 transition-colors">Submit Details</button>
        </form>
      ) : (
        <div className="mt-6 p-4 bg-green-950/30 border border-green-800 text-green-300 text-center text-xs">
          ✅ Payment details received. Verification in progress.
        </div>
      )}
    </div>
  );
}
