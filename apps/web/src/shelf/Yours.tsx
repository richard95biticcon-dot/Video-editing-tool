/** What the person saved, on top of the lists of ready-made things. */
import type { CaptionStyle, Clip, HeadlineLook, ShelfItem, ShelfItemOf, ShelfKind } from '@cutroom/core';
import { MoreHorizontal, Paintbrush } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { matches } from '../editor/panels/match';
import { Card, Cards, Section } from '../editor/panels/parts';
import type { Still } from '../editor/panels/stage';
import { useFontLoads } from '../editor/panels/text/TitlePicture';
import { secondsFor } from '../editor/panels/text/words';
import { bytes, clock, plural } from '../lib/format';
import { getProject, useProjectStore, useSequence } from '../state/project';
import { Button, Menu, Tip } from '../ui';
import { addPiece, addSavedTitle, restyleTitles, toggleEffects, toggleLook } from './actions';
import { itemEntries } from './menus';
import { SaveThis } from './SaveThis';
import css from './shelf.module.css';
import { ShownCaptions, ShownEffects, ShownLook, ShownTitle, Stored } from './Shown';
import { loadShelf, useShelf, useShelfStore } from './store';
import { captionsAs, type Takeable } from './take';
import { wearsCaptions, wearsEffects, wearsHeadline, wearsLook } from './use';

/** More than this stand in the way of the ready-made ones until somebody asks for them. */
const AT_FIRST = 9;

interface YoursProps<K extends ShelfKind> {
  kind: K;
  /** Said while there is nothing yet. Left out: then nothing is shown at all. */
  empty?: string | undefined;
  query?: string;
  least?: number;
  ratio?: string;
  /** At the right of the heading. Left out: the button that saves what is on the timeline. */
  action?: ReactNode;
  children: (item: ShelfItemOf<K>) => ReactNode;
}

function Yours<K extends Takeable>({ kind, empty, query = '', least, ratio, action = <SaveThis kind={kind} />, children }: YoursProps<K>) {
  const items = useShelf(kind);
  const problem = useShelfStore((s) => (s.items ? null : s.error));
  const [all, setAll] = useState(false);
  const found = items?.filter((item) => matches(query, item.name, item.note, 'yours own saved')) ?? [];
  if ((query || !empty) && !found.length) return null;
  const shown = all || query ? found : found.slice(0, AT_FIRST);
  return (
    <Section title="Yours" fold={`yours ${kind}`} count={found.length || undefined} action={!query && action} about={items && !items.length && !problem ? empty : undefined}>
      {problem && <p className={css.problem}>{problem}<Button size="sm" onClick={loadShelf}>Try again</Button></p>}
      {shown.length > 0 && <Cards least={least} ratio={ratio}>{shown.map(children)}</Cards>}
      {shown.length < found.length && <Button size="sm" variant="ghost" className={css.more} onClick={() => setAll(true)}>Show all {found.length}</Button>}
    </Section>
  );
}

/** Whether a search finds something of the person's own, so that nobody is told there is nothing. */
export function useFindsYours(query: string, ...kinds: Takeable[]): boolean {
  return useShelfStore((s) => s.items?.some((item) => (kinds as ShelfKind[]).includes(item.kind) && matches(query, item.name, item.note, 'yours own saved')) ?? false);
}

const Tools = ({ item, children }: { item: ShelfItem; children?: ReactNode }) => (
  <>
    {children}
    <Menu align="end" trigger={<button type="button" aria-label={`More for ${item.name}`}><MoreHorizontal size={13} /></button>} entries={() => itemEntries(item)} />
  </>
);
/** In an open project the only client whose things are there is its own. */
const aboutOf = (item: ShelfItem, use: string): string => `${item.clientId ? `Kept for ${useProjectStore.getState().client?.name}. ` : ''}${item.note ? item.note.replace(/\s+/g, ' ').slice(0, 160) : use}`;

interface YourCaptionsProps {
  words: string[];
  /** The style there is now. */
  wears: CaptionStyle | undefined;
  /** What a click does. */
  use: string;
  onUse: (item: ShelfItemOf<'caption'>) => void;
  empty?: string;
  /** The style in use is one that lies on no timeline, such as the one for new clips. */
  loose?: boolean;
}
export function YourCaptions({ words, wears, use, onUse, empty, loose }: YourCaptionsProps) {
  return (
    <Yours kind="caption" least={118} ratio="16 / 9" empty={empty} {...(loose && wears ? { action: <SaveThis kind="caption" taken={captionsAs(getProject(), wears)} /> } : {})}>
      {(item) => (
        <Card key={item.id} name={item.name} about={aboutOf(item, use)} on={wearsCaptions(wears, item.content!)} onUse={() => onUse(item)} tools={<Tools item={item} />}>
          {(active) => <ShownCaptions style={item.content!} assets={item.assets} active={active} words={words} />}
        </Card>
      )}
    </Yours>
  );
}

/** `words` are what the person typed, `titles` the selected ones. */
export function YourTitles({ words, titles }: { words: string; titles: string[] }) {
  const fonts = useFontLoads();
  return (
    <Yours kind="title" least={110} ratio="16 / 10" empty="Style a title once and save it here. Its letters, place and movement are there in every other project.">
      {(item) => (
        <Card
          key={item.id} name={item.name} about={aboutOf(item, 'Click to add it at the playhead, or drag it onto the timeline.')} onUse={() => void addSavedTitle(item, words)}
          drag={() => ({ type: 'build', kind: 'video', seconds: secondsFor(words || item.content!.text), build: (place) => void addSavedTitle(item, words, place) })}
          tools={
            <Tools item={item}>
              {titles.length > 0 && <Tip label={titles.length === 1 ? 'Give the selected title this style' : `Give the ${titles.length} selected titles this style`}><button type="button" aria-label={`Use ${item.name} on the selection`} onClick={() => void restyleTitles(item, titles)}><Paintbrush size={13} /></button></Tip>}
            </Tools>
          }
        >
          {(active) => <ShownTitle title={item.content!} assets={item.assets} active={active} words={words} fonts={fonts} />}
        </Card>
      )}
    </Yours>
  );
}

/** Saved titles, for the headline of clips. */
export function YourHeadlines({ words, look, onUse }: { words: string; look: HeadlineLook; onUse: (item: ShelfItemOf<'title'>) => void }) {
  const fonts = useFontLoads();
  return (
    <Yours kind="title" least={104} ratio="16 / 10" action={null}>
      {(item) => (
        <Card key={item.id} name={item.name} about={aboutOf(item, 'Its letters and its movement, for the headline.')} on={wearsHeadline(look, item.content!)} onUse={() => onUse(item)} tools={<Tools item={item} />}>
          {(active) => <ShownTitle title={item.content!} assets={item.assets} active={active} words={words} fonts={fonts} />}
        </Card>
      )}
    </Yours>
  );
}

interface OnClips {
  clips: Clip[];
  still: Still | null;
  query: string;
}

export function YourLooks({ clips, still, query }: OnClips) {
  return (
    <Yours kind="look" query={query} empty="Grade one clip the way you like it and save it here, for every other clip and project.">
      {(item) => {
        const on = wearsLook(clips, item.content!);
        return (
          <Card
            key={item.id} name={item.name} about={aboutOf(item, 'Your own look, with every colour setting.')} on={on} onUse={() => void toggleLook(item, clips, on)}
            drag={() => ({ type: 'dress', name: item.name, use: (clip) => void toggleLook(item, [clip], false) })} tools={<Tools item={item} />}
          >
            {() => <ShownLook grade={item.content!} assets={item.assets} still={still} />}
          </Card>
        );
      }}
    </Yours>
  );
}

export function YourEffects({ clips, still, query }: OnClips) {
  return (
    <Yours kind="effects" query={query} empty="Put effects together on a clip and save them here, for every other clip and project.">
      {(item) => {
        const on = wearsEffects(clips, item.content!);
        return (
          <Card
            key={item.id} name={item.name} about={aboutOf(item, `Your own: ${plural(item.content!.length, 'effect')} in one go.`)} on={on} onUse={() => void toggleEffects(item, clips, on)}
            drag={() => ({ type: 'dress', name: item.name, use: (clip) => void toggleEffects(item, [clip], false) })} tools={<Tools item={item} />}
          >
            {(active) => <ShownEffects effects={item.content!} still={still} active={active} />}
          </Card>
        );
      }}
    </Yours>
  );
}

export function YourPieces({ query }: { query: string }) {
  const width = useSequence((s) => s.width);
  const height = useSequence((s) => s.height);
  return (
    <Yours kind="piece" query={query} least={width > height ? 128 : width === height ? 96 : 82} ratio={`${width} / ${height}`} empty="Select clips that belong together, such as your end card, and save them here with their texts and media.">
      {(item) => {
        const { seconds, clips } = item.facts!;
        const facts = `${clock(seconds)}, ${plural(clips, 'clip')}${item.files ? `, ${bytes(item.sizeBytes)}` : ''}`;
        return (
          <Card
            key={item.id} name={item.name} about={aboutOf(item, facts)} onUse={() => void addPiece(item)} tools={<Tools item={item} />}
            drag={() => ({ type: 'build', kind: 'video', seconds, build: (place) => void addPiece(item, place) })}
          >
            {() => <Stored kind="piece" url={item.pictureUrl} />}
          </Card>
        );
      }}
    </Yours>
  );
}
