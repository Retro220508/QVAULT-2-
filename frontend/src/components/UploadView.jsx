'use client';
import React, { useState } from 'react';
import { generateKyberKeys, encryptFile } from '../utils/cryptoUtils';
import { uploadPayloadToIPFS } from '../utils/ipfsService';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const generateToken = () => {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const STEPS = [
    { id: 'keys',    label: 'Generating quantum keys' },
    { id: 'encrypt', label: 'Encrypting file locally' },
    { id: 'ipfs',    label: 'Uploading to IPFS' },
    { id: 'done',    label: 'Q-Link ready' },
];

// ─── Component ────────────────────────────────────────────────────────────────

export default function UploadView() {
    const [file, setFile]             = useState(null);
    const [maxViews, setMaxViews]     = useState(3);
    const [expHours, setExpHours]     = useState(24);
    const [step, setStep]             = useState(-1);   // -1 = idle
    const [error, setError]           = useState('');
    const [qLink, setQLink]           = useState('');
    const [copied, setCopied]         = useState(false);
    const [dragOver, setDragOver]     = useState(false);

    const handleDrop = (e) => {
        e.preventDefault(); setDragOver(false);
        const f = e.dataTransfer.files[0];
        if (f) { setFile(f); setError(''); setQLink(''); }
    };

    const handleGenerateLink = async () => {
        if (!file) return setError('Please select a file first.');
        setError(''); setQLink(''); setStep(0);

        try {
            const { pk, skBase64 } = await generateKyberKeys();
            setStep(1);
            const { encryptedBlob, ct, iv } = await encryptFile(file, pk);
            setStep(2);
            const cid = await uploadPayloadToIPFS(encryptedBlob, { ct, iv, mimeType: file.type });
            setStep(3);

            // Smart contract (only if configured)
            const CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS;
            if (CONTRACT_ADDRESS) {
                if (!window.ethereum) throw new Error('MetaMask required for on-chain access control.');
                const { ethers } = await import('ethers');
                const provider = new ethers.BrowserProvider(window.ethereum);
                await provider.send('eth_requestAccounts', []);
                const signer = await provider.getSigner();
                const { default: ABI } = await import('../abis/QvaultAccess.json');
                const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
                const expirationTs = Math.floor(Date.now() / 1000) + expHours * 3600;
                const tx = await contract.createDocumentAccess(cid, Number(maxViews), expirationTs);
                await tx.wait();
            }

            const token = generateToken();
            localStorage.setItem(`qvault-sk-${token}`, skBase64);
            setQLink(`${window.location.origin}/view/${cid}#${token}`);

        } catch (err) {
            console.error(err);
            setError(err.message || 'Something went wrong.');
            setStep(-1);
        }
    };

    const handleCopy = () => {
        navigator.clipboard.writeText(qLink).then(() => {
            setCopied(true); setTimeout(() => setCopied(false), 2500);
        });
    };

    const formatSize = (bytes) => {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
    };

    const isRunning = step >= 0 && step < 3;

    return (
        <div className="min-h-screen bg-[#030712] text-white flex flex-col items-center justify-center p-4 relative overflow-hidden">

            {/* Ambient background glows */}
            <div className="pointer-events-none fixed inset-0 overflow-hidden">
                <div className="absolute -top-40 -left-40 w-96 h-96 bg-cyan-500/10 rounded-full blur-[120px]" />
                <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-blue-600/10 rounded-full blur-[120px]" />
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-indigo-500/5 rounded-full blur-[160px]" />
            </div>

            {/* Grid overlay */}
            <div className="pointer-events-none fixed inset-0"
                style={{ backgroundImage: 'linear-gradient(rgba(6,182,212,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(6,182,212,0.03) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />

            <div className="relative z-10 w-full max-w-lg">

                {/* Header */}
                <div className="text-center mb-8">
                    <div className="inline-flex items-center gap-2 bg-cyan-500/10 border border-cyan-500/20 rounded-full px-4 py-1.5 text-xs text-cyan-400 font-mono mb-4">
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                        POST-QUANTUM SECURED
                    </div>
                    <h1 className="text-4xl font-bold tracking-tight">
                        <span className="bg-gradient-to-r from-cyan-400 via-blue-400 to-indigo-400 bg-clip-text text-transparent">
                            Qvault
                        </span>
                    </h1>
                    <p className="text-gray-500 text-sm mt-2">ML-KEM-768 · AES-256-GCM · IPFS</p>
                </div>

                {/* Card */}
                <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-6 shadow-2xl shadow-black/50">

                    {/* Drop zone */}
                    <div
                        className={`relative border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all duration-300 mb-5
                            ${dragOver ? 'border-cyan-400 bg-cyan-500/10 scale-[1.01]' : file ? 'border-green-500/50 bg-green-500/5' : 'border-white/10 hover:border-cyan-500/40 hover:bg-white/[0.02]'}`}
                        onDrop={handleDrop}
                        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                        onDragLeave={() => setDragOver(false)}
                        onClick={() => document.getElementById('fileInput').click()}
                    >
                        <input id="fileInput" type="file" className="hidden"
                            onChange={(e) => { if (e.target.files[0]) { setFile(e.target.files[0]); setError(''); setQLink(''); setStep(-1); } }} />

                        {file ? (
                            <div className="space-y-1">
                                <div className="text-3xl mb-2">
                                    {file.type.startsWith('image/') ? '🖼️' : file.type === 'application/pdf' ? '📄' : '📁'}
                                </div>
                                <p className="text-green-400 font-medium text-sm truncate max-w-xs mx-auto">{file.name}</p>
                                <p className="text-gray-500 text-xs">{formatSize(file.size)} · {file.type || 'unknown type'}</p>
                                <p className="text-gray-600 text-xs mt-2">Click to change file</p>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <div className="text-4xl mb-3">🔒</div>
                                <p className="text-gray-300 text-sm font-medium">Drop your file here</p>
                                <p className="text-gray-600 text-xs">or click to browse · any file type</p>
                            </div>
                        )}
                    </div>

                    {/* Settings */}
                    <div className="grid grid-cols-2 gap-3 mb-5">
                        <div>
                            <label className="block text-xs text-gray-500 mb-1.5 font-medium uppercase tracking-wider">Max Views</label>
                            <input type="number" min="1" value={maxViews}
                                onChange={(e) => setMaxViews(e.target.value)}
                                className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-cyan-500/60 focus:bg-white/[0.06] transition placeholder-gray-600" />
                        </div>
                        <div>
                            <label className="block text-xs text-gray-500 mb-1.5 font-medium uppercase tracking-wider">Expires (hrs)</label>
                            <input type="number" min="1" value={expHours}
                                onChange={(e) => setExpHours(e.target.value)}
                                className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-cyan-500/60 focus:bg-white/[0.06] transition placeholder-gray-600" />
                        </div>
                    </div>

                    {/* Progress steps */}
                    {step >= 0 && (
                        <div className="mb-5 space-y-2">
                            {STEPS.map((s, i) => (
                                <div key={s.id} className={`flex items-center gap-3 text-sm transition-all duration-300
                                    ${i < step ? 'text-green-400' : i === step ? 'text-cyan-400' : 'text-gray-600'}`}>
                                    <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 text-xs
                                        ${i < step ? 'bg-green-500/20 border border-green-500/50' :
                                          i === step ? 'bg-cyan-500/20 border border-cyan-500/50' :
                                          'bg-white/5 border border-white/10'}`}>
                                        {i < step ? '✓' : i === step ? (
                                            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse block" />
                                        ) : '·'}
                                    </div>
                                    <span className={i === step ? 'animate-pulse' : ''}>{s.label}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Error */}
                    {error && (
                        <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-xs">
                            ❌ {error}
                        </div>
                    )}

                    {/* Generate button */}
                    <button onClick={handleGenerateLink} disabled={isRunning}
                        className={`w-full py-3 rounded-xl font-semibold text-sm transition-all duration-300
                            ${isRunning
                                ? 'bg-white/5 border border-white/10 text-gray-500 cursor-not-allowed'
                                : 'bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white shadow-[0_0_20px_rgba(6,182,212,0.3)] hover:shadow-[0_0_30px_rgba(6,182,212,0.5)] hover:scale-[1.01] active:scale-[0.99]'}`}
                    >
                        {isRunning ? 'Processing…' : step === 3 ? '🔄 Generate New Q-Link' : '⚡ Generate Q-Link'}
                    </button>

                    {/* Q-Link result */}
                    {qLink && (
                        <div className="mt-4 p-4 bg-green-500/5 border border-green-500/20 rounded-xl space-y-3">
                            <div className="flex items-start gap-2">
                                <span className="text-green-400 mt-0.5">✅</span>
                                <div className="min-w-0 flex-1">
                                    <p className="text-xs text-green-400 font-semibold mb-1">Q-Link Ready</p>
                                    <p className="text-[11px] text-gray-400 font-mono break-all leading-relaxed">{qLink}</p>
                                </div>
                            </div>
                            <button onClick={handleCopy}
                                className={`w-full py-2 rounded-lg text-sm font-medium transition-all duration-300
                                    ${copied ? 'bg-green-500/20 border border-green-500/40 text-green-400' : 'bg-white/5 border border-white/10 text-gray-300 hover:bg-white/10 hover:text-white'}`}>
                                {copied ? '✅ Copied to clipboard!' : '📋 Copy Q-Link'}
                            </button>
                            <p className="text-[11px] text-amber-500/80 text-center leading-snug">
                                ⚠️ Open in the same browser · Key auto-deletes after first view
                            </p>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <p className="text-center text-gray-700 text-xs mt-6">
                    Zero-knowledge · End-to-end encrypted · Decentralized storage
                </p>
            </div>
        </div>
    );
}
