import UploadView from '../components/UploadView';

export const metadata = {
  title: 'Qvault — Post-Quantum Document Sharing',
  description: 'Upload and share documents with post-quantum encryption powered by CRYSTALS-Kyber and IPFS.',
};

export default function Home() {
  return <UploadView />;
}
