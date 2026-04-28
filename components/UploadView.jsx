'use client';
import React, { useState } from 'react';
import { ethers } from 'ethers';
import { generateKyberKeys, encryptFile } from '../../utils/cryptoUtils';
import { uploadPayloadToIPFS } from '../../utils/ipfsService';

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Generates a cryptographically-random URL-safe token (16 bytes → 22 chars).
 * This is stored as the URL fragment instead of the full 2400-byte Kyber SK.
 */
const generateToken = () => {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
};

// ─── Component ────────────────────────────────────────────────────────────────

export default function UploadView() {
    const [file, setFile]               = useState(null);
    const [maxViews, setMaxViews]       = useState(3);
    const [expirationHours, setExpHours]= useState(24);
    const [status, setStatus]           = useState('');
    const [qLink, setQLink]             = useState('');
    const [copied, setCopied]           = useState(false);

    const handleFileDrop = (e) => {
        e.preventDefault();
        const dropped = e.dataTransfer.files[0];
        if (dropped) setFile(dropped);
    };

    const handleGenerateLink = async () => {
        if (!file) return setStatus('Please select a file first.');
        if (typeof window === 'undefined' || !window.ethereum)
            return setStatus('MetaMask is not installed.');

        try {
            // 1. Generate Kyber keypair locally
            setStatus('Generating post-quantum keys…');
            const { pk, skBase64 } = await generateKyberKeys();

            // 2. Encrypt file client-side
            setStatus('Encrypting file locally…');
            const { encryptedBlob, ct, iv } = await encryptFile(file, pk);

            // 3. Upload encrypted payload to IPFS via Pinata
            setStatus('Uploading to IPFS via Pinata…');
            const cid = await uploadPayloadToIPFS(encryptedBlob, {
                ct, iv, mimeType: file.type
            });

            // 4. Smart contract interaction (optional — comment out if contract not deployed)
            setStatus('Awaiting wallet approval…');
            const provider = new ethers.BrowserProvider(window.ethereum);
            await provider.send("eth_requestAccounts", []);
            const signer = await provider.getSigner();

            const CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS;
            if (CONTRACT_ADDRESS) {
                const { default: QvaultAccessABI } = await import('../../abis/QvaultAccess.json');
                const contract = new ethers.Contract(CONTRACT_ADDRESS, QvaultAccessABI, signer);
                const expirationTs = Math.floor(Date.now() / 1000) + (expirationHours * 3600);
                setStatus('Waiting for blockchain confirmation…');
                const tx = await contract.createDocumentAccess(cid, Number(maxViews), expirationTs);
                await tx.wait();
            }

            // 5. Generate short URL token — SK is stored in sessionStorage, NOT in the URL
            const token = generateToken();
            sessionStorage.setItem(`qvault-sk-${token}`, skBase64);

            // Link format: /view/[CID]#[token]
            const link = `${window.location.origin}/view/${cid}#${token}`;
            setQLink(link);
            setStatus('✅ Q-Link generated successfully!');

        } catch (err) {
            console.error(err);
            setStatus(`❌ Error: ${err.message || 'Something went wrong.'}`);
        }
    };

    const handleCopy = () => {
        navigator.clipboard.writeText(qLink).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    };

    return (
        <div className="min-h-screen bg-gray-900 text-white flex flex-col items-center justify-center p-6">
            <div className="max-w-md w-full bg-gray-800 rounded-xl shadow-2xl p-8 border border-cyan-500/30">
                <h1 className="text-3xl font-bold mb-6 text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-500">
                    Qvault Uploader
                </h1>

                {/* Drop zone */}
                <div
                    className="border-2 border-dashed border-cyan-500/50 rounded-lg p-10 text-center mb-6 cursor-pointer hover:bg-gray-700/50 transition"
                    onDrop={handleFileDrop}
                    onDragOver={(e) => e.preventDefault()}
                    onClick={() => document.getElementById('fileInput').click()}
                >
                    {file
                        ? <p className="text-green-400">📄 {file.name}</p>
                        : <p className="text-gray-400">Drag & drop a file, or click to select</p>
                    }
                    <input
                        id="fileInput"
                        type="file"
                        className="hidden"
                        onChange={(e) => setFile(e.target.files[0])}
                    />
                </div>

                {/* Settings */}
                <div className="space-y-4 mb-6">
                    <div>
                        <label className="block text-sm text-gray-400 mb-1">Max Views</label>
                        <input
                            type="number" min="1"
                            value={maxViews}
                            onChange={(e) => setMaxViews(e.target.value)}
                            className="w-full bg-gray-900 border border-gray-600 rounded p-2 text-white outline-none focus:border-cyan-500"
                        />
                    </div>
                    <div>
                        <label className="block text-sm text-gray-400 mb-1">Expiration (hours)</label>
                        <input
                            type="number" min="1"
                            value={expirationHours}
                            onChange={(e) => setExpHours(e.target.value)}
                            className="w-full bg-gray-900 border border-gray-600 rounded p-2 text-white outline-none focus:border-cyan-500"
                        />
                    </div>
                </div>

                <button
                    onClick={handleGenerateLink}
                    className="w-full bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 font-semibold py-3 rounded-lg shadow-[0_0_15px_rgba(6,182,212,0.5)] transition-all"
                >
                    Generate Q-Link
                </button>

                {status && (
                    <p className="mt-4 text-sm text-center text-gray-300">{status}</p>
                )}

                {qLink && (
                    <div className="mt-4 p-3 bg-gray-900 rounded border border-green-500/50 space-y-2">
                        <p className="text-xs text-green-400 font-mono break-all">{qLink}</p>
                        <button
                            onClick={handleCopy}
                            className="w-full text-sm bg-green-700 hover:bg-green-600 py-1.5 rounded transition"
                        >
                            {copied ? '✅ Copied!' : '📋 Copy Q-Link'}
                        </button>
                        <p className="text-xs text-yellow-400 text-center">
                            ⚠️ Share this link in the same browser — the secret key is stored locally.
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
}
