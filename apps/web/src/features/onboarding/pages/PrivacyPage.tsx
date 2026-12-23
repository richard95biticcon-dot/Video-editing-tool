import { LegalDocumentPage } from '../components/LegalDocumentPage.tsx';

/** /privacy — the Privacy Policy the operator published, or a plain note that there is none yet. */
export default function PrivacyPage() {
  return <LegalDocumentPage doc="privacy" title="Privacy Policy" />;
}
