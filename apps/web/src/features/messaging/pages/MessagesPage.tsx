import { MessagesLayout } from '../components/MessagesLayout.tsx';

/** /messages — the inbox. On large screens the right pane waits for a conversation to be picked. */
export default function MessagesPage() {
  return <MessagesLayout conversationId={null} />;
}
