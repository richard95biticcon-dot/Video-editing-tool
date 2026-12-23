import { useParams } from 'react-router-dom';
import { MessagesLayout } from '../components/MessagesLayout.tsx';

/** /messages/:conversationId — one conversation; next to the inbox on large screens, on its own on phones. */
export default function ConversationPage() {
  const { conversationId = '' } = useParams();
  return <MessagesLayout conversationId={conversationId} />;
}
