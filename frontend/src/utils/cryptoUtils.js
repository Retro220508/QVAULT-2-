/**
 * cryptoUtils.js
 * Post-quantum crypto using @noble/post-quantum (ML-KEM-768 = Kyber-768)
 * This is a pure-JS, browser-safe implementation with no Node.js dependencies.
 */
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';

// ── Base64 helpers ────────────────────────────────────────────────────────────

export const uint8ToBase64 = (bytes) => {
    let binary = '';
    const chunkSize = 8192;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
};

export const base64ToUint8 = (base64) => {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
};

// ── Key Generation ────────────────────────────────────────────────────────────

/**
 * Generates an ML-KEM-768 (Kyber-768) keypair.
 * sk (secret key) is stored in sessionStorage via a short token — NOT in the URL.
 */
export const generateKyberKeys = async () => {
    const { publicKey: pk, secretKey: sk } = ml_kem768.keygen();
    return {
        pk,                          // Uint8Array
        sk,                          // Uint8Array
        skBase64: uint8ToBase64(sk)  // Base64 string for sessionStorage
    };
};

// ── Encryption ────────────────────────────────────────────────────────────────

/**
 * Encrypts a file using ML-KEM encapsulation + AES-256-GCM.
 * @param {File} fileBlob   - The file to encrypt
 * @param {Uint8Array} pk   - ML-KEM public key
 */
export const encryptFile = async (fileBlob, pk) => {
    // 1. ML-KEM Encapsulation → shared secret + ciphertext
    const { cipherText: ct, sharedSecret: ss } = ml_kem768.encapsulate(pk);

    // 2. Derive AES-256 key from shared secret
    const cryptoKey = await crypto.subtle.importKey(
        'raw',
        ss,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt']
    );

    // 3. Encrypt the file
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const fileBuffer = await fileBlob.arrayBuffer();
    const encryptedBuffer = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        cryptoKey,
        fileBuffer
    );

    return {
        encryptedBlob: new Blob([encryptedBuffer]),
        ct: uint8ToBase64(ct),
        iv: uint8ToBase64(iv)
    };
};

// ── Decryption ────────────────────────────────────────────────────────────────

/**
 * Decrypts a payload using ML-KEM decapsulation + AES-256-GCM.
 * @param {string} encryptedBase64 - Base64 AES-encrypted data
 * @param {string} ctBase64        - Base64 ML-KEM ciphertext
 * @param {string} ivBase64        - Base64 AES IV
 * @param {string} skBase64        - Base64 ML-KEM secret key (from sessionStorage)
 */
export const decryptFile = async (encryptedBase64, ctBase64, ivBase64, skBase64) => {
    const sk = base64ToUint8(skBase64);
    const ct = base64ToUint8(ctBase64);
    const iv = base64ToUint8(ivBase64);

    // Convert Base64 data to ArrayBuffer safely (chunked)
    const encBytes = base64ToUint8(encryptedBase64);

    // 1. ML-KEM Decapsulation → recover shared secret
    const ss = ml_kem768.decapsulate(ct, sk);

    // 2. Reconstruct AES key
    const cryptoKey = await crypto.subtle.importKey(
        'raw',
        ss,
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt']
    );

    // 3. Decrypt
    const decryptedBuffer = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        cryptoKey,
        encBytes.buffer
    );

    return new Blob([decryptedBuffer]);
};
