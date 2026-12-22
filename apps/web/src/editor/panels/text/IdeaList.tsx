import { TITLE_PRESETS, titleStyles } from '@cutroom/core';
import { Paintbrush, PencilLine, Sparkles, Square, TriangleAlert } from 'lucide-react';
import { useDeferredValue, useMemo, useRef } from 'react';
import { endDrag, startDrag } from '../../../lib/drag';
import { useProject, useProjectStore } from '../../../state/project';
import { Button, Segmented, Select, TextArea, Tip } from '../../../ui';
import { useSelectedClips } from '../../properties';
import { PanelBody, Section } from '../parts';
import { localIdeas, objection, spokenLines, type Idea, type Purpose } from './ideas';
import { addTitle, reword, titleDrag } from './place';
import { setText, useText } from './store';
import css from './text.module.css';
import { hasBlank } from './words';
import { stopWriting, writeTitles } from './writer';

const PURPOSES: { value: Purpose; label: string }[] = [{ value: 'hook', label: 'Hook' }, { value: 'offer', label: 'Offer' }, { value: 'cta', label: 'Call to action' }];
const STYLES = TITLE_PRESETS.map(({ id, name, style }) => ({ value: id, label: name, style: { fontFamily: `'${style.font ?? 'Montserrat'}'`, fontWeight: style.weight ?? 800 } }));

/** Good words for a title: written by the AI on request, and always a list of ready ones from the video, the product and the library. */
export function IdeaList() {
  const { purpose, about, styles, written, writing } = useText();
  // Trims and drags change the project many times a second; the ideas may arrive a moment later.
  const project = useDeferredValue(useProject((p) => p));
  const transcripts = useProjectStore((s) => s.transcripts);
  const { ad, clip, kind, activeSequenceId } = project;
  const seq = project.sequences[activeSequenceId]!;
  const lines = useMemo(() => spokenLines(project, seq, transcripts), [project, seq, transcripts]);
  const said = lines.map((l) => l.text).join('\n');
  const topic = useDeferredValue(about);
  const groups = useMemo(() => localIdeas(purpose, { kind, ad, clip, activeSequenceId }, lines, topic), [purpose, kind, ad, clip, activeSequenceId, said, topic]);
  const titles = useSelectedClips().filter((c) => c.text).map((c) => c.id);
  const field = useRef<HTMLTextAreaElement>(null);
  const key = `${project.id} ${purpose}`;
  const mine = written[key] ?? [];
  const busy = writing === key;
  const looks = useMemo(() => [...titleStyles(project).map(({ id, name, style }) => ({ value: id, label: name, about: 'Style of this project', style: { fontFamily: `'${style.font}'`, fontWeight: style.weight } })), ...STYLES], [project.textStyles]);
  // The one that was chosen can be a style of another project, or gone.
  const look = looks.some((l) => l.value === styles[purpose]) ? styles[purpose] : 'headline';
  const { product } = ad;

  const row = (idea: Idea) => <IdeaRow key={idea.text} idea={idea} preset={look} titles={titles} warning={kind === 'ad' && !hasBlank(idea.text) ? objection(idea.text, ad.platforms) : null} />;
  return (
    <PanelBody>
      <div className={css.ask}>
        <Segmented label="What the title is for" value={purpose} options={PURPOSES} onChange={(p) => setText({ purpose: p })} className={css.wide} />
        <TextArea
          ref={field} rows={2} value={about} aria-label="What the titles should be about" onChange={(e) => setText({ about: e.target.value })} onKeyDown={(e) => e.stopPropagation()}
          placeholder={product.name || lines.length ? 'Topic or wish (optional)' : 'What is the video about?'}
        />
        <div className={css.askLine}>
          {busy
            ? <Button icon={<Square size={12} />} onClick={stopWriting}>Stop writing</Button>
            : <Button variant="ai" icon={<Sparkles size={14} />} onClick={() => writeTitles(purpose) || field.current?.focus()}>{mine.length ? 'Write 6 more' : 'Write 6 for me'}</Button>}
          <Select label="Style for new titles" value={look} options={looks} onChange={(id) => setText({ styles: { ...styles, [purpose]: id } })} className={css.style!} />
        </div>
      </div>
      {(mine.length > 0 || busy) && (
        <Section title="Written for you" action={mine.length > 0 && !busy && <Button size="sm" variant="ghost" onClick={() => setText({ written: { ...written, [key]: [] } })}>Clear</Button>}>
          <div className={css.ideas} data-ai>
            {busy && <p className={css.writing}>Writing</p>}
            {mine.map(row)}
          </div>
        </Section>
      )}
      {groups.map((g) => (
        <Section key={g.title} title={g.title} about={g.about} fold={`ideas ${g.title}`}>
          <div className={css.ideas}>{g.ideas.map(row)}</div>
        </Section>
      ))}
    </PanelBody>
  );
}

const words = (text: string) => text.split(/(\*[^*]+\*)/).map((part, i) => (part.length > 2 && part.startsWith('*') ? <b key={i}>{part.slice(1, -1)}</b> : part));

function IdeaRow({ idea, preset, titles, warning }: { idea: Idea; preset: string; titles: string[]; warning: string | null }) {
  const blank = hasBlank(idea.text);
  const edit = () => setText({ tab: 'styles', styling: null, words: idea.text });
  const use = () => (blank ? edit() : addTitle(idea.text, preset));
  return (
    <div className={css.idea}>
      <div
        role="button" tabIndex={0} title={blank ? 'Fill in the brackets' : 'Add it at the playhead, or drag it onto the timeline'}
        draggable onDragStart={(e) => startDrag(e, titleDrag(idea.text, preset), idea.text.replace(/\*/g, ''))} onDragEnd={endDrag}
        onClick={use}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          e.stopPropagation();
          use();
        }}
      >
        <p>{words(idea.text)}</p>
        {idea.note && <small data-check={!idea.sure || undefined}>{idea.note}</small>}
        {warning && <small data-check><TriangleAlert size={11} /> {warning}</small>}
      </div>
      <span className={css.ideaTools}>
        {titles.length > 0 && !blank && <Tip label="Put these words into the selected title"><button type="button" aria-label="Use these words in the selected title" onClick={() => reword(titles, idea.text)}><Paintbrush size={13} /></button></Tip>}
        <Tip label="Change the words and see them in every style"><button type="button" aria-label="Change the words" onClick={edit}><PencilLine size={13} /></button></Tip>
      </span>
    </div>
  );
}
