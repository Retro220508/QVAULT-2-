// Note: Set NEXT_PUBLIC_PINATA_JWT in your environment variables
const PINATA_JWT = process.env.NEXT_PUBLIC_PINATA_JWT;

/**
 * Safe Base64 encoder that works on large ArrayBuffers without
 * hitting the call-stack limit that btoa(String.fromCharCode(...array)) causes.
 */
const arrayBufferToBase64 = (buffer) => {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 8192; // Process in 8 KB chunks to avoid stack overflow
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
};

/**
 * Uploads the encrypted payload and metadata to IPFS via Pinata.
 * Bundles everything into a single JSON so it's retrievable with a single CID.
 */
export const uploadPayloadToIPFS = async (encryptedBlob, metadata) => {
    if (!PINATA_JWT) throw new Error("Pinata JWT not configured.");

    // Convert encrypted blob to Base64 string for JSON payload packaging
    const buffer = await encryptedBlob.arrayBuffer();
    const base64Data = arrayBufferToBase64(buffer);
    
    const payload = {
        data: base64Data,       // The AES-encrypted file data
        ct: metadata.ct,        // Kyber Ciphertext
        iv: metadata.iv,        // AES Initialization Vector
        mimeType: metadata.mimeType // Original MIME type for rendering later
    };

    const response = await fetch("https://api.pinata.cloud/pinning/pinJSONToIPFS", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${PINATA_JWT}`,
        },
        body: JSON.stringify({
            pinataContent: payload,
            pinataMetadata: { name: `Qvault-Doc-${Date.now()}` }
        }),
    });

    const resData = await response.json();
    
    if (!response.ok) {
        throw new Error(resData.error?.details || "Failed to pin to IPFS");
    }

    return resData.IpfsHash; // The CID
};

/**
 * Fetches the IPFS JSON payload containing encrypted data and metadata.
 * Tries the Pinata dedicated gateway first, falls back to cloudflare.
 */
export const fetchPayloadFromIPFS = async (cid) => {
    const gateways = [
        `https://gateway.pinata.cloud/ipfs/${cid}`,
        `https://cloudflare-ipfs.com/ipfs/${cid}`,
        `https://ipfs.io/ipfs/${cid}`,
    ];

    for (const url of gateways) {
        try {
            const response = await fetch(url);
            if (response.ok) {
                return await response.json(); // Returns { data, ct, iv, mimeType }
            }
        } catch {
            // Try next gateway
        }
    }

    throw new Error("Failed to fetch document from IPFS — all gateways exhausted.");
};
