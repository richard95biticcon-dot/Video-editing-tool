/** What the pages that work with finished videos say while some are still being made. */
import { Film } from 'lucide-react';
import type { ReactNode } from 'react';
import { plural } from '../lib/format';
import { Button, Empty, Spinner } from '../ui';
import { Notice } from './Notice';
import { useExportPage, useUnderWay } from './queue';

const seeThem = () => useExportPage.setState({ page: 'files' });

/** Stands where the finished videos would. */
export function NoVideoYet({ children, order, onExport }: { children: ReactNode; order: string; onExport: () => void }) {
  const making = useUnderWay();
  if (!making) return <Empty icon={<Film size={22} />} title="No finished video yet" actions={<Button variant="primary" onClick={onExport}>{order}</Button>}>{children}</Empty>;
  const [verb, them] = making > 1 ? ['are', 'They appear here as soon as they are finished.'] : ['is', 'It appears here as soon as it is finished.'];
  return <Empty icon={<Spinner size={18} />} title={`${plural(making, 'file')} ${verb} being made`} actions={<Button onClick={seeThem}>See how far</Button>}>{them}</Empty>;
}

/** Below the finished ones, or "All" would seem to be all of them. */
export function MoreToCome() {
  const making = useUnderWay();
  return making > 0 && <Notice quiet action={<Button size="sm" onClick={seeThem}>See how far</Button>}>{making} more {making > 1 ? 'are' : 'is'} being made and will appear here.</Notice>;
}
