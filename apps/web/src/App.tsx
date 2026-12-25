import { HERE } from './lib/place';
import { lazy, Suspense, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Copilot } from './ai/Copilot';
import { Outside } from './ai/Outside';
import { PriceDialog } from './ai/PriceDialog';
import { APP_NAME } from './brand';
import { CastingHost } from './casting/open';
import { ClientWindows } from './clients';
import { CompareHost } from './compare/WhatChanged';
import { DocumentHost } from './documents/DocumentWindow';
import { useHelp } from './help/store';
import { Home } from './home/Home';
import { go, useRoute, type Mode } from './lib/router';
import { Editor } from './editor/Editor';
import { CamerasHost } from './editor/cameras/CamerasDialog';
import { CoverHost } from './editor/cover/CoverDialog';
import { DubHost } from './editor/dub/DubDialog';
import { useSharing } from './editor/endCard/sharing';
import { MontageHost } from './editor/montage/MontageDialog';
import { LineHost } from './editor/paper/LineDialog';
import { PaperHost } from './editor/paper/PaperDialog';
import { GoOverHost } from './editor/panels/captions/GoOver';
import { ShorterHost } from './editor/shorter/ShorterDialog';
import { TableHost } from './editor/table/TableDialog';
import { VersionsHost } from './editor/versions/VersionsDialog';
import { WhoHost } from './editor/who/WhoDialog';
import { ForeignHost } from './foreign/OpenTimeline';
import { AssetPicker } from './kit';
import { MacroWindows } from './macros';
import { CutOutHost } from './local/cutout';
import { NotesHost } from './notes/Arrivals';
import { usePosting } from './posting/store';
import { RecordHost } from './record';
import { ShelfWindows } from './shelf';
import { ErrorBoundary } from './shell/ErrorBoundary';
import { TopBar } from './shell/TopBar';
import { showError, useApp } from './state/app';
import { closeProject, openProject, resolveConflict, useProjectStore } from './state/project';
import { setView, useView } from './state/view';
import { TakesHost } from './takes/Takes';
import { Button, Dialog, Empty, OverlayProvider, Spinner, Splitter, Toasts } from './ui';
import { useWording } from './wording/store';
import css from './shell/shell.module.css';

const AdsStudio = lazy(() => import('./studios/ads/AdsStudio').then((m) => ({ default: m.AdsStudio })));
const ClipsStudio = lazy(() => import('./studios/clips/ClipsStudio').then((m) => ({ default: m.ClipsStudio })));
const EndCardDialog = lazy(() => import('./editor/endCard/EndCardDialog').then((m) => ({ default: m.EndCardDialog })));
const HelpDialog = lazy(() => import('./help/HelpDialog').then((m) => ({ default: m.HelpDialog })));
const PostingHost = lazy(() => import('./posting/PostingDialog').then((m) => ({ default: m.PostingHost })));
const SettingsDialog = lazy(() => import('./settings/SettingsDialog').then((m) => ({ default: m.SettingsDialog })));
const WordingDialog = lazy(() => import('./wording/WordingDialog').then((m) => ({ default: m.WordingDialog })));

export function App() {
  const route = useRoute();
  const settings = useApp((s) => s.settingsOpen);
  const help = useHelp((s) => s.page !== null);
  return (
    <OverlayProvider>
      <ErrorBoundary key={route.page === 'project' ? route.id : 'home'}>
        <Offline />
        {route.page === 'home' ? <Home /> : <ProjectPage id={route.id} mode={route.mode} />}
        {settings && (
          <Suspense>
            <SettingsDialog />
          </Suspense>
        )}
        {help && (
          <Suspense>
            <HelpDialog />
          </Suspense>
        )}
        <PriceDialog />
        <ShelfWindows />
        <ClientWindows />
        <Outside />
      </ErrorBoundary>
      <Toasts />
    </OverlayProvider>
  );
}

const waiting = (
  <div className={css.center}>
    <Spinner size={22} />
  </div>
);

function ProjectPage({ id, mode }: { id: string; mode: Mode }) {
  const status = useProjectStore((s) => s.status);
  const error = useProjectStore((s) => s.error);
  const name = useProjectStore((s) => s.project?.name);
  const open = useProjectStore((s) => s.project?.id === id);
  const posting = usePosting((s) => s.sequenceId !== null);
  const wording = useWording((s) => s.open);
  const sharing = useSharing((s) => s.fromId !== null);

  useLayoutEffect(() => useProjectStore.setState({ inEditor: mode === 'edit' }), [mode]);
  useEffect(() => {
    void openProject(id);
    return () => void closeProject();
  }, [id]);
  useEffect(() => {
    if (name) document.title = name;
    return () => {
      document.title = APP_NAME;
    };
  }, [name]);

  if (status === 'error') {
    return (
      <div className={css.center}>
        <Empty title={error?.code === 'not_found' ? `This project is not ${HERE}.` : (error?.message ?? 'The project could not be opened.')} actions={<><Button variant="primary" onClick={() => go('/')}>All projects</Button><Button onClick={() => void openProject(id)}>Try again</Button></>}>
          {error?.hint}
        </Empty>
      </div>
    );
  }
  if (status !== 'ready' || !open) return waiting;
  return (
    <div className={css.page}>
      <TopBar mode={mode} />
      <ErrorBoundary key={mode}>
        {mode === 'edit' ? <Editor /> : <WithCopilot>{mode === 'ads' ? <AdsStudio /> : <ClipsStudio />}</WithCopilot>}
      </ErrorBoundary>
      <Conflict />
      <AssetPicker />
      <DocumentHost />
      <ShorterHost />
      <MontageHost />
      <GoOverHost />
      <DubHost />
      <PaperHost />
      <LineHost />
      <CamerasHost />
      <WhoHost />
      <CoverHost />
      <VersionsHost />
      {posting && <Suspense><PostingHost /></Suspense>}
      {wording && <Suspense><WordingDialog /></Suspense>}
      {sharing && <Suspense><EndCardDialog /></Suspense>}
      <TableHost />
      <CutOutHost />
      <CastingHost />
      <RecordHost />
      <NotesHost />
      <ForeignHost />
      <CompareHost />
      <TakesHost />
      <MacroWindows />
    </div>
  );
}

/** The studios use the whole width; the copilot opens beside them. In the editor it has its own tab. */
function WithCopilot({ children }: { children: ReactNode }) {
  const { copilotOpen, copilotWidth } = useView();
  return (
    <div className={css.studio}>
      <div><Suspense fallback={waiting}>{children}</Suspense></div>
      {copilotOpen && (
        <>
          <Splitter axis="x" flip label="Width of the copilot" value={copilotWidth} min={300} max={620} onChange={(copilotWidth) => setView({ copilotWidth })} onReset={() => setView({ copilotWidth: 380 })} />
          <aside style={{ width: copilotWidth }}><ErrorBoundary small><Copilot /></ErrorBoundary></aside>
        </>
      )}
    </div>
  );
}

function Conflict() {
  const conflict = useProjectStore((s) => s.save === 'conflict');
  const [busy, setBusy] = useState(false);
  const settle = async (keep: 'mine' | 'theirs') => {
    setBusy(true);
    await resolveConflict(keep).catch(showError);
    setBusy(false);
  };
  return (
    <Dialog
      open={conflict}
      onClose={() => {}}
      title="This project was changed in another window"
      footer={
        <>
          <Button disabled={busy} onClick={() => void settle('theirs')}>Use the other window's version</Button>
          <Button variant="primary" busy={busy} onClick={() => void settle('mine')}>Keep this version</Button>
        </>
      }
    >
      <p>Both windows have changed the same part of it, so only one version can stay. Earlier saves are kept as backups on the home page either way.</p>
    </Dialog>
  );
}

/** Says so when the server stops answering, but not for the blink it takes to reconnect. */
function Offline() {
  const connected = useApp((s) => s.connected);
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (connected) {
      setLate(false);
      return;
    }
    const timer = setTimeout(() => setLate(true), 2500);
    return () => clearTimeout(timer);
  }, [connected]);
  return late ? <div className={css.offline} role="status"><Spinner size={12} /> The app's local server is not answering. Trying again. Your work is kept in this window.</div> : null;
}
