# Qvault - Quantum-Secure Document Sharing

Qvault is a decentralized, post-quantum secure document sharing platform built for the BITWISE Hackathon. It utilizes **CRYSTALS-Kyber** for key encapsulation, AES-256 for symmetric encryption, Polygon for view-limit access control, and IPFS via Pinata for decentralized storage.

## Architecture Highlights
- **Zero-Knowledge Architecture**: The decryption key is passed entirely via the URL hash (e.g., `#base64_secret_key`) so it never touches any backend servers.
- **Post-Quantum Security**: File encryption keys are encapsulated using Kyber768.
- **Smart Contract Access Control**: View counts and expirations are enforced on-chain. Once limits are hit, the transaction reverts, burning the Q-Link forever.

## Quick Start Guide

### 1. Smart Contract Deployment (Polygon Mumbai/Amoy Testnet)
1. Initialize a Hardhat project if you haven't already:
   ```bash
   npx hardhat init
   ```
2. Copy `contracts/QvaultAccess.sol` into your Hardhat `contracts/` directory.
3. Compile the contract:
   ```bash
   npx hardhat compile
   ```
4. Copy the resulting ABI from `artifacts/contracts/QvaultAccess.sol/QvaultAccess.json` into your React project at `abis/QvaultAccess.json`.
5. Deploy the contract using Hardhat scripts:
   ```bash
   npx hardhat run scripts/deploy.js --network polygonAmoy
   ```
6. Note the deployed contract address.

### 2. Next.js Frontend Setup
1. Create a Next.js app or use an existing one:
   ```bash
   npx create-next-app@latest qvault-app
   ```
2. Install dependencies:
   ```bash
   npm install ethers crystals-kyber
   ```
   *(Note: ensure `crystals-kyber` is supported in your webpack config for WASM, or use a JS-native Kyber port)*
3. Copy the provided components and utilities:
   - `components/UploadView.jsx`
   - `components/DocumentView.jsx`
   - `utils/cryptoUtils.js`
   - `utils/ipfsService.js`
4. Set up your `.env.local` file:
   ```env
   NEXT_PUBLIC_CONTRACT_ADDRESS="0xYourDeployedContractAddress"
   NEXT_PUBLIC_PINATA_JWT="ey..." # From Pinata Dashboard
   ```
5. Route setup:
   - Import `<UploadView />` on your index page (`pages/index.js` or `app/page.js`).
   - Create a dynamic route (`pages/view/[cid].js`) and import `<DocumentView />`.

### 3. Running the Demo
1. Start the local dev server:
   ```bash
   npm run dev
   ```
2. Open `http://localhost:3000`.
3. Connect MetaMask (ensure you are on the correct Polygon testnet).
4. Drag and drop a file, set your Max Views, and generate a Q-Link.
5. Open the Q-Link in a new incognito tab, approve the MetaMask transaction to request access, and watch the file decrypt!

## Troubleshooting
- **MetaMask Transaction Failing**: Check if the contract view limits are reached or if the expiration time has passed.
- **IPFS Upload Error**: Ensure your Pinata JWT is correctly scoped with `pinJSONToIPFS` permissions.
- **WASM Kyber Issues**: Some bundlers require special Webpack configurations to load `.wasm` files. If you hit issues, consider using `crystals-kyber-js` or similar pure JS implementations for hackathon expediency.
