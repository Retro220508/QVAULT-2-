import { Kyber768 } from 'crystals-kyber'; // Assuming standard JS port

// Utility to convert Base64 to Uint8Array
export const base64ToUint8 = (base64) => {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
};

// Utility to convert Uint8Array to Base64
export const uint8ToBase64 = (bytes) => {
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
};

/**
 * Generates Kyber Keypair locally.
 * 'sk' will be embedded in the hash of the Q-Link.
 */
export const generateKyberKeys = async () => {
    // Note: crystals-kyber might be synchronous depending on implementation. 
    // Await is safe if it's an async WASM call.
    const keys = await Kyber768.GenerateKeyPair(); 
    return {
        pk: keys.pk, // public key
        sk: keys.sk, // secret key (decapsulation key)
        skBase64: uint8ToBase64(keys.sk)
    };
};

/**
 * Encrypts a file using Kyber Key Encapsulation and AES-GCM.
 */
export const encryptFile = async (fileBlob, pk) => {
    // 1. Kyber Encapsulation
    // ct is the ciphertext, ss is the shared secret
    const { ct, ss } = await Kyber768.Encrypt(pk);

    // 2. Use the shared secret (ss) as our AES-256 key
    const cryptoKey = await window.crypto.subtle.importKey(
        'raw',
        ss,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt']
    );

    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const fileBuffer = await fileBlob.arrayBuffer();

    // 3. Encrypt file payload
    const encryptedBuffer = await window.crypto.subtle.encrypt(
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

/**
 * Decrypts a payload using Kyber Decapsulation and AES-GCM.
 */
export const decryptFile = async (encryptedBase64, ctBase64, ivBase64, skBase64) => {
    const sk = base64ToUint8(skBase64);
    const ct = base64ToUint8(ctBase64);
    const iv = base64ToUint8(ivBase64);
    
    const encryptedBuffer = base64ToUint8(encryptedBase64).buffer;

    // 1. Decapsulate with Kyber using the secret key (from URL hash)
    const ss = await Kyber768.Decrypt(ct, sk);

    // 2. Reconstruct the AES key from the recovered shared secret
    const cryptoKey = await window.crypto.subtle.importKey(
        'raw',
        ss,
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt']
    );

    // 3. Decrypt the file payload
    const decryptedBuffer = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        cryptoKey,
        encryptedBuffer
    );

    return new Blob([decryptedBuffer]);
};
