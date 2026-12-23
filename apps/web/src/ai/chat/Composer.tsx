import { CLAUDE_MODELS, findClip, type Settings, type SettingsPatch } from '@cutroom/core';
import { ArrowUp, Check, ChevronDown, FolderOpen, Library, Mic, MousePointerClick, Plus, Square, Upload, X } from 'lucide-react';
import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { pickAssets, Thumb } from '../../kit';
import { api } from '../../lib/api';
import { plural } from '../../lib/format';
import { showError, useApp } from '../../state/app';
import { activeSequence, select, useProject, useProjectStore } from '../../state/project';
import { importFiles, pickAndImport, reportImport } from '../../state/uploads';
import { setView, useDraft, useView } from '../../state/view';
import { IconButton, Menu } from '../../ui';
import { send, stopWork, useChat } from '../agent/chat';
import css from './chat.module.css';
import { Speaking } from './Speaking';
import { attach, fill, focus, submit, useText, write } from './text';
import { dropSpeaking, finishSpeaking, startSpeaking, useVoice } from './voice';

export function Composer() {
  const projectId = useProject((p) => p.id);
  const assets = useProject((p) => p.assets);
  const stored = useText();
  const { text, assetIds } = stored.projectId === projectId ? stored : { text: '', assetIds: [] };
  const busy = useChat((s) => s.busy);
  const draft = useDraft((s) => s.draft);
  const input = useRef<HTMLTextAreaElement>(null);
  const { phase, trouble } = useVoice();
  // Nobody would see that the microphone is still open.
  useEffect(() => dropSpeaking, []);

  // Something elsewhere in the app asked for the copilot.
  useEffect(() => {
    if (!draft) return;
    useDraft.setState({ draft: null });
    if (draft.send) send(draft.text);
    else if (draft.text) fill(draft.text);
    else focus();
  }, [draft]);

  const upload = (folder: boolean) => pickAndImport({ folder }).then((made) => attach(made.map((a) => a.id))).catch(reportImport);
  const choose = () => pickAssets({ title: 'Show the copilot a file', kinds: ['video', 'image', 'audio'], multiple: true }).then((ids) => ids.length && attach(ids));
  const paste = (event: ClipboardEvent) => {
    const files = [...event.clipboardData.files];
    if (!files.length) return;
    event.preventDefault();
    importFiles(files.map((file) => ({ file }))).then((made) => attach(made.map((a) => a.id))).catch(reportImport);
  };
  const press = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    } else if (event.key === 'Escape') {
      if (busy) stopWork();
      else input.current?.blur();
    } else if (event.key === 'ArrowUp' && !text) {
      const mine = useChat.getState().items.findLast((item) => item.type === 'person');
      if (mine?.type === 'person') {
        event.preventDefault();
        write({ text: mine.text });
      }
    }
  };

  return (
    <div className={css.composer} onClick={(e) => e.target === e.currentTarget && input.current?.focus()}>
      {assetIds.length > 0 && (
        <div className={css.files}>
          {assetIds.map((id) => (
            <span key={id} title={assets[id]?.name}>
              <Thumb asset={assets[id]} badge={false} scrub={false} />
              <button type="button" aria-label={`Leave out ${assets[id]?.name ?? 'this file'}`} onClick={() => write({ assetIds: assetIds.filter((other) => other !== id) })}><X size={11} /></button>
            </span>
          ))}
        </div>
      )}
      <Selected />
      {trouble && (
        <p className={css.unheard} role="alert">
          <span><b>{trouble.message}</b> {trouble.hint}</span>
          <button type="button" aria-label="Close" onClick={dropSpeaking}><X size={11} /></button>
        </p>
      )}
      {phase === 'off' ? (
        <div className={css.grow} data-text={`${text} `}>
          <textarea
            ref={input} rows={1} value={text} data-copilot-input aria-label="Message to the copilot"
            placeholder={busy ? 'Add something while I work' : 'What should change?'}
            onChange={(e) => write({ text: e.target.value })} onKeyDown={press} onPaste={paste}
          />
        </div>
      ) : <Speaking />}
      <div className={css.tools}>
        {phase === 'off' ? (
          <>
            <Menu
              side="top"
              trigger={<IconButton label="Add files" size="sm" icon={<Plus size={15} />} />}
              entries={[
                { label: 'From the library', icon: <Library size={14} />, run: () => void choose() },
                { label: 'Upload files', icon: <Upload size={14} />, run: () => void upload(false) },
                { label: 'Upload a folder', icon: <FolderOpen size={14} />, run: () => void upload(true) },
              ]}
            />
            <Brain />
            <span />
            <IconButton label="Speak instead of typing" shortcut="app.speak" size="sm" icon={<Mic size={15} />} onClick={() => void startSpeaking()} />
            {busy && <IconButton label="Stop" shortcut="esc" size="sm" variant="secondary" icon={<Square size={11} fill="currentColor" />} onClick={stopWork} />}
            {(!busy || text.trim() || assetIds.length > 0) && <IconButton label={busy ? 'Send, to be read after this step' : 'Send'} shortcut="enter" size="sm" variant="ai" icon={<ArrowUp size={15} strokeWidth={2.4} />} disabled={!text.trim() && !assetIds.length} onClick={() => submit()} />}
          </>
        ) : (
          <>
            <IconButton label="Throw it away" shortcut="esc" size="sm" icon={<X size={15} />} onClick={dropSpeaking} />
            <span />
            {phase === 'listening' && <IconButton label="Write it down, to read it first" size="sm" variant="secondary" icon={<Check size={14} />} onClick={() => void finishSpeaking(false)} />}
            {phase === 'listening' && <IconButton label="Send" shortcut="enter" size="sm" variant="ai" icon={<ArrowUp size={15} strokeWidth={2.4} />} onClick={() => void finishSpeaking(true)} />}
          </>
        )}
      </div>
    </div>
  );
}

/** The copilot knows what is selected, so the person should know that it does. */
function Selected() {
  const selection = useProjectStore((s) => s.selection);
  const name = useProjectStore((s) => (s.selection.length === 1 && s.project ? findClip(activeSequence(s.project), s.selection[0]!)?.clip.name : undefined));
  if (!selection.length) return null;
  return (
    <span className={css.selected}>
      <MousePointerClick size={12} />
      <span>{name || plural(selection.length, 'clip')} selected</span>
      <button type="button" aria-label="Clear the selection" onClick={() => select([])}><X size={11} /></button>
    </span>
  );
}

const EFFORTS: { value: Settings['copilotEffort']; label: string }[] = [{ value: 'low', label: 'Quick' }, { value: 'medium', label: 'Balanced' }, { value: 'high', label: 'Thorough' }];

function Brain() {
  const model = useApp((s) => s.settings?.claudeModel);
  const effort = useApp((s) => s.settings?.copilotEffort);
  const planFirst = useView((s) => s.planFirst);
  if (!model) return null;
  const set = (patch: SettingsPatch) => void api.saveSettings(patch).then((settings) => useApp.setState({ settings })).catch(showError);
  return (
    <Menu
      side="top"
      trigger={<button type="button" className={css.brain} aria-label="Model and effort">{CLAUDE_MODELS.find((m) => m.id === model)?.name ?? model} <i>{EFFORTS.find((e) => e.value === effort)?.label}{planFirst && ', plan first'}</i> <ChevronDown size={11} /></button>}
      entries={[
        { heading: 'Model' },
        ...CLAUDE_MODELS.map((m) => ({ label: `${m.name} · ${m.about}`, checked: m.id === model, run: () => set({ claudeModel: m.id }) })),
        'line',
        { heading: 'How long it thinks' },
        ...EFFORTS.map((e) => ({ label: e.label, checked: e.value === effort, run: () => set({ copilotEffort: e.value }) })),
        'line',
        { label: 'Show me a plan first', checked: planFirst, run: () => setView({ planFirst: !planFirst }) },
      ]}
    />
  );
}
