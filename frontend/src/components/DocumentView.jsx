'use client';
/**
 * DocumentView.jsx — used if you import this component directly.
 * The actual routed page is at: src/app/view/[cid]/page.js
 * 
 * This component expects to be used inside a route where `cid` is available
 * via useParams() or passed as a prop.
 */
import React, { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import { decryptFile } from '../utils/cryptoUtils';
import { fetchPayloadFromIPFS } from '../utils/ipfsService';

const CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS;

export default function DocumentView({ cid: cidProp }) {
    // Support being used as a standalone component with a cid prop
    const [cid, setCid] = useState(cidProp || null);
    const [status, setStatus]            = useState('Initializing…');
    const [isBurned, setIsBurned]        = useState(false);
    const [decryptedFileUrl, setFileUrl] = useState(null);
    const [fileType, setFileType]        = useState('');

    useEffect(() => {
        // If no cid prop, try to parse from window.location (e.g. /view/[cid])
        if (!cid && typeof window !== 'undefined') {
            const parts = window.location.pathname.split('/');
            const idx = parts.indexOf('view');
            if (idx !== -1 && parts[idx + 1]) setCid(parts[idx + 1]);
        }
    }, []);

    useEffect(() => {
        if (!cid) return;

        const requestAccess = async () => {
            try {
                // 1. Recover SK from sessionStorage via short URL token
                const token = window.location.hash.substring(1);
                if (!token) throw new Error('Invalid Q-Link: missing access token.');

                const skBase64 = sessionStorage.getItem(`qvault-sk-${token}`);
                if (!skBase64) throw new Error(
                    'Decryption key not found in this browser session. ' +
                    'Open the Q-Link in the same browser where it was generated.'
                );

                // 2. Smart contract gate
                if (CONTRACT_ADDRESS && window.ethereum) {
                    setStatus('Requesting smart contract access…');
                    const provider = new ethers.BrowserProvider(window.ethereum);
                    await provider.send('eth_requestAccounts', []);
                    const signer = await provider.getSigner();

                    const { default: QvaultAccessABI } = await import('../abis/QvaultAccess.json');
                    const contract = new ethers.Contract(CONTRACT_ADDRESS, QvaultAccessABI, signer);

                    try {
                        setStatus('Waiting for block confirmation…');
                        const tx = await contract.requestAccess(cid);
                        await tx.wait();
                    } catch {
                        setIsBurned(true);
                        setStatus('Access Denied.');
                        return;
                    }
                }

                // 3. Fetch payload from IPFS
                setStatus('Fetching payload from IPFS…');
                const payload = await fetchPayloadFromIPFS(cid);

                // 4. Decrypt
                setStatus('Decrypting via post-quantum KEM…');
                const decryptedBlob = await decryptFile(
                    payload.data, payload.ct, payload.iv, skBase64
                );

                // 5. Render
                const objectUrl = URL.createObjectURL(
                    new Blob([decryptedBlob], { type: payload.mimeType })
                );
                setFileUrl(objectUrl);
                setFileType(payload.mimeType);
                setStatus('✅ Access granted.');

            } catch (err) {
                console.error(err);
                setStatus(`❌ ${err.message}`);
                if (err.message.includes('burned') || err.message.includes('limit')) {
                    setIsBurned(true);
                }
            }
        };

        requestAccess();
    }, [cid]);

    return (
        <div className="min-h-screen bg-gray-950 text-white flex flex-col items-center justify-center p-6">
            <div className={`max-w-3xl w-full rounded-2xl shadow-2xl p-8 border ${
                isBurned ? 'border-red-500/50 bg-red-900/10' : 'border-cyan-500/20 bg-gray-900'
            }`}>
                <div className="text-center mb-8">
                    <h1 className="text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-500">
                        Qvault Viewer
                    </h1>
                </div>

                {isBurned ? (
                    <div className="text-center py-12">
                        <h2 className="text-4xl font-extrabold text-red-500 mb-4">🔥 Access Burned</h2>
                        <p className="text-gray-400">View limit reached or access revoked.</p>
                    </div>
                ) : !decryptedFileUrl ? (
                    <div className="text-center py-12">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-500 mx-auto mb-4" />
                        <p className="text-cyan-400 animate-pulse">{status}</p>
                    </div>
                ) : (
                    <div className="mt-6">
                        {fileType.startsWith('image/') ? (
                            <img src={decryptedFileUrl} alt="Decrypted" className="w-full rounded shadow-lg" />
                        ) : fileType === 'application/pdf' ? (
                            <iframe src={decryptedFileUrl} className="w-full h-[600px] rounded shadow-lg border border-gray-700" title="PDF" />
                        ) : (
                            <div className="text-center p-6 bg-gray-800 rounded">
                                <p className="mb-4 text-green-400">File decrypted successfully.</p>
                                <a href={decryptedFileUrl} download="qvault_document"
                                   className="bg-cyan-600 hover:bg-cyan-500 text-white px-6 py-2 rounded transition">
                                    Download File
                                </a>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
