'use client';
import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { decryptFile } from '../../../utils/cryptoUtils';
import { fetchPayloadFromIPFS } from '../../../utils/ipfsService';

const CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS;

const STEPS = [
    { id: 'contract', label: 'Verifying on-chain access' },
    { id: 'ipfs',     label: 'Fetching encrypted payload' },
    { id: 'decrypt',  label: 'Decrypting via ML-KEM-768' },
];

export default function DocumentView() {
    const params = useParams();
    const cid = params?.cid;

    const [step, setStep]              = useState(-1);
    const [error, setError]            = useState('');
    const [isBurned, setIsBurned]      = useState(false);
    const [decryptedFileUrl, setFileUrl] = useState(null);
    const [fileType, setFileType]      = useState('');

    useEffect(() => {
        if (!cid) return;

        const requestAccess = async () => {
            try {
                // 1. Read token from URL hash → look up SK in localStorage
                const token = window.location.hash.substring(1);
                if (!token) throw new Error('Invalid Q-Link: missing access token.');

                const skBase64 = localStorage.getItem(`qvault-sk-${token}`);
                if (!skBase64) throw new Error(
                    'Decryption key not found. Open this link in the same browser where the Q-Link was generated.'
                );

                // 2. Smart contract gate (skip if not configured)
                if (CONTRACT_ADDRESS && window.ethereum) {
                    setStep(0);
                    const { ethers } = await import('ethers');
                    const provider = new ethers.BrowserProvider(window.ethereum);
                    await provider.send('eth_requestAccounts', []);
                    const signer = await provider.getSigner();
                    const { default: ABI } = await import('../../../abis/QvaultAccess.json');
                    const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
                    try {
                        const tx = await contract.requestAccess(cid);
                        await tx.wait();
                    } catch {
                        setIsBurned(true);
                        setError('Access denied — view limit reached or link expired.');
                        return;
                    }
                }

                // 3. Fetch encrypted payload from IPFS
                setStep(1);
                const payload = await fetchPayloadFromIPFS(cid);

                // 4. Decrypt
                setStep(2);
                const decryptedBlob = await decryptFile(
                    payload.data, payload.ct, payload.iv, skBase64
                );

                // 5. Create object URL for rendering
                const objectUrl = URL.createObjectURL(
                    new Blob([decryptedBlob], { type: payload.mimeType })
                );
                setFileUrl(objectUrl);
                setFileType(payload.mimeType);
                setStep(3); // done

                // Clean up key — can only decrypt once
                localStorage.removeItem(`qvault-sk-${token}`);

            } catch (err) {
                console.error(err);
                setError(err.message);
                setStep(-1);
                if (err.message?.includes('burned') || err.message?.includes('limit')) {
                    setIsBurned(true);
                }
            }
        };

        requestAccess();
    }, [cid]);

    const shortCid = cid ? `${cid.slice(0, 8)}…${cid.slice(-6)}` : '';

    return (
        <div className="min-h-screen bg-[#030712] text-white flex flex-col items-center justify-center p-4 relative overflow-hidden">

            {/* Ambient glows */}
            <div className="pointer-events-none fixed inset-0 overflow-hidden">
                <div className={`absolute -top-40 -right-40 w-96 h-96 rounded-full blur-[120px] transition-colors duration-1000
                    ${isBurned ? 'bg-red-500/10' : 'bg-cyan-500/10'}`} />
                <div className={`absolute -bottom-40 -left-40 w-96 h-96 rounded-full blur-[120px] transition-colors duration-1000
                    ${isBurned ? 'bg-red-600/10' : 'bg-blue-600/10'}`} />
            </div>

            {/* Grid */}
            <div className="pointer-events-none fixed inset-0"
                style={{ backgroundImage: 'linear-gradient(rgba(6,182,212,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(6,182,212,0.03) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />

            <div className="relative z-10 w-full max-w-4xl">

                {/* Header */}
                <div className="text-center mb-6">
                    <div className={`inline-flex items-center gap-2 border rounded-full px-4 py-1.5 text-xs font-mono mb-4 transition-colors duration-500
                        ${isBurned ? 'bg-red-500/10 border-red-500/20 text-red-400' : decryptedFileUrl ? 'bg-green-500/10 border-green-500/20 text-green-400' : 'bg-cyan-500/10 border-cyan-500/20 text-cyan-400'}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${isBurned ? 'bg-red-400' : decryptedFileUrl ? 'bg-green-400' : 'bg-cyan-400 animate-pulse'}`} />
                        {isBurned ? 'ACCESS DENIED' : decryptedFileUrl ? 'DECRYPTED' : 'DECRYPTING…'}
                    </div>
                    <h1 className="text-3xl font-bold">
                        <span className={`bg-gradient-to-r bg-clip-text text-transparent transition-all duration-500
                            ${isBurned ? 'from-red-400 to-orange-400' : 'from-cyan-400 via-blue-400 to-indigo-400'}`}>
                            Qvault Viewer
                        </span>
                    </h1>
                    {cid && (
                        <p className="text-gray-600 text-xs mt-2 font-mono">CID: {shortCid}</p>
                    )}
                </div>

                {/* Main card */}
                <div className={`bg-white/[0.03] backdrop-blur-xl border rounded-2xl shadow-2xl shadow-black/50 overflow-hidden transition-colors duration-500
                    ${isBurned ? 'border-red-500/20' : 'border-white/10'}`}>

                    {/* ── BURNED STATE ── */}
                    {isBurned && (
                        <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
                            <div className="text-6xl mb-6">🔥</div>
                            <h2 className="text-2xl font-bold text-red-400 mb-3">Link Burned</h2>
                            <p className="text-gray-400 text-sm max-w-sm leading-relaxed">
                                {error || 'The view limit for this document has been reached or the owner has revoked access.'}
                            </p>
                        </div>
                    )}

                    {/* ── LOADING / PROGRESS STATE ── */}
                    {!isBurned && !decryptedFileUrl && (
                        <div className="flex flex-col items-center justify-center py-16 px-6">
                            {/* Spinner */}
                            <div className="relative mb-8">
                                <div className="w-16 h-16 rounded-full border-2 border-white/5" />
                                {!error && <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-cyan-400 animate-spin" />}
                                <div className="absolute inset-0 flex items-center justify-center text-xl">
                                    {error ? '⚠️' : '🔐'}
                                </div>
                            </div>

                            {/* Steps */}
                            <div className="w-full max-w-xs space-y-3 mb-6">
                                {STEPS.map((s, i) => (
                                    <div key={s.id} className={`flex items-center gap-3 text-sm transition-all duration-300
                                        ${i < step ? 'text-green-400' : i === step ? 'text-cyan-400' : 'text-gray-600'}`}>
                                        <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold
                                            ${i < step ? 'bg-green-500/20 border border-green-500/40' :
                                              i === step ? 'bg-cyan-500/20 border border-cyan-500/40' :
                                              'bg-white/5 border border-white/10'}`}>
                                            {i < step ? '✓' : i === step ? (
                                                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse block" />
                                            ) : <span className="text-gray-700">{i + 1}</span>}
                                        </div>
                                        <span className={i === step ? 'animate-pulse' : ''}>{s.label}</span>
                                    </div>
                                ))}
                            </div>

                            {/* Error */}
                            {error && (
                                <div className="w-full max-w-sm p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm text-center leading-relaxed">
                                    {error}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ── SUCCESS: FILE VIEW ── */}
                    {decryptedFileUrl && (
                        <div>
                            {/* Success bar */}
                            <div className="flex items-center gap-3 px-5 py-3 bg-green-500/5 border-b border-green-500/10">
                                <span className="text-green-400 text-sm">✅ Decrypted successfully</span>
                                <span className="ml-auto text-xs text-gray-600 font-mono">{fileType}</span>
                            </div>

                            {/* Image viewer */}
                            {fileType.startsWith('image/') && (
                                <div className="p-6">
                                    <img src={decryptedFileUrl} alt="Decrypted"
                                        className="w-full rounded-xl shadow-lg border border-white/5 max-h-[70vh] object-contain mx-auto" />
                                </div>
                            )}

                            {/* PDF viewer — #toolbar=0 hides browser download/print buttons */}
                            {fileType === 'application/pdf' && (
                                <div className="relative">
                                    <iframe
                                        src={`${decryptedFileUrl}#toolbar=0&navpanes=0&scrollbar=1&view=FitH`}
                                        className="w-full border-0"
                                        style={{ height: '75vh' }}
                                        title="Decrypted Document"
                                    />
                                </div>
                            )}

                            {/* Other file types — download only */}
                            {!fileType.startsWith('image/') && fileType !== 'application/pdf' && (
                                <div className="flex flex-col items-center justify-center py-16 gap-4">
                                    <div className="text-5xl">📁</div>
                                    <p className="text-gray-400 text-sm">File decrypted successfully</p>
                                    <a href={decryptedFileUrl} download="qvault_document"
                                        className="inline-flex items-center gap-2 bg-cyan-500/10 border border-cyan-500/30 hover:bg-cyan-500/20 text-cyan-400 px-6 py-2.5 rounded-xl transition text-sm font-medium">
                                        ⬇️ Download File
                                    </a>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <p className="text-center text-gray-700 text-xs mt-6">
                    Zero-knowledge · ML-KEM-768 · AES-256-GCM · IPFS
                </p>
            </div>
        </div>
    );
}
