import { useParams } from 'react-router-dom';
import { CoachWorkspace } from '../components/CoachWorkspace.tsx';

/** /coach/:conversationId: one conversation with the coach. */
export default function CoachConversationPage() {
  const { conversationId } = useParams();
  return <CoachWorkspace conversationId={conversationId ?? null} />;
}
