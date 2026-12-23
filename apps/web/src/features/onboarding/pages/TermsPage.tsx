import { LegalDocumentPage } from '../components/LegalDocumentPage.tsx';

/** /terms — the Terms of Service the operator published, or a plain note that there are none yet. */
export default function TermsPage() {
  return <LegalDocumentPage doc="terms" title="Terms of Service" />;
}
