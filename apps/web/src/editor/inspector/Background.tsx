/** A quiet sound of the place under shots, described in words or taken from the library. */
import { findClip, type Clip, type ModelInfo } from '@cutroom/core';
import { Library, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { create } from 'zustand';
import { backgroundRequest, backgroundSettings, layPlace, layUnder, lyingUnder, makesBackground, ownBackground, PLACES, proposeBackgrounds, type Fit, type PlaceName, type Proposal } from '../../ai/ambience';
import type { Made, MakeRequest } from '../../ai/generate';
import { useMaking } from '../../ai/sound';
import { pickAsset, priceTag, useModel } from '../../kit';
import { hasKey, showError, toast, useApp } from '../../state/app';
import { perProject } from '../../state/perProject';
import { getProject, getSequence, select, useProject, useSequence } from '../../state/project';
import { setView } from '../../state/view';
import { Button } from '../../ui';
import { targets } from '../actions';
import { isMedia } from './clips';
import { MakeForm, type Words } from './MakeForm';
import css from './making.module.css';
import { swapIn, swapWhenMade } from './remake';
import { Group, openSection, Part } from './section';

const ID = 'ai.background';

/** Does something with shots: the selected ones, or the one at the playhead. Says so when there are none. */
export function withShots(use: (shots: string[]) => void, clipIds = targets()): void {
  const shots = clipIds.flatMap((id) => findClip(getSequence(), id)?.clip ?? []).filter(isMedia).map((c) => c.id);
  if (shots.length) use(shots);
  else toast('Select a shot first.', { detail: 'Then it gets a quiet sound for as long as it is.' });
}

/** Brings somebody to the place where shots get a background sound. */
export const askBackground = (clipIds?: string[]): void => withShots((shots) => {
  select(shots);
  setView({ rightTab: 'inspector' });
  openSection('ai');
  openSection(ID, true);
}, clipIds);

export const placeNames = Object.entries(PLACES) as [PlaceName, string][];
export const putPlace = (shots: string[], place: PlaceName): void => void layPlace(shots, place).catch(showError);

/** What people ask for most and what does not come for free. */
const COMMON: Words['ideas'] = [
  ['Street', 'A city street heard from the pavement: an even wash of passing traffic, without horns and sirens.'],
  ['Café', 'A small café heard from a corner: an even, soft murmur of voices that cannot be understood, with faint clinking throughout.'],
  ['Forest', 'A forest in the morning: light wind in the leaves and birds far away, even throughout.'],
  ['Kitchen', 'A kitchen at work: something simmers in a pan close by, steady and soft from beginning to end.'],
  ['Night', 'A warm night in the country: crickets all around at an even level and nothing else.'],
];

/** What Claude has proposed, by the shots it looked at. */
const useProposals = create<Record<string, Proposal[]>>(() => ({}));
perProject(useProposals);

const NAMES = 'ambience ambient atmosphere room tone background noise foley loop soundscape nature rain wind street traffic sea waves crowd cafe silence sound effect for a picture';

export function BackgroundSound({ clips }: { clips: Clip[] }) {
  const model = useModel('sound-effect', null, makesBackground);
  const about = `What one would hear there, such as rain, a street or the hum of a room. It lies quietly under ${clips.length > 1 ? 'these shots for as long as they are' : 'the shot for as long as it is'}.`;
  return (
    <Group id={ID} title="Background sound" about={about} words={NAMES} summary={model ? priceTag(model) : undefined}>
      <Part className={css.form}>
        <p className={css.about}>{about}</p>
        <Asking clips={clips} />
      </Part>
    </Group>
  );
}

/** What becomes of a background that lies there, by how it lies. */
const MAKES_WAY: Record<Fit, string> = {
  exactly: 'Another one takes its place, and this one stays with it as a take.',
  longer: 'It is longer than that. Another one takes its place here and nowhere else.',
  partly: 'Another one takes its place there.',
};

function Asking({ clips }: { clips: Clip[] }) {
  const seq = useSequence((s) => s);
  const assets = useProject((p) => p.assets);
  const claude = useApp(() => hasKey('anthropic'));
  const ids = clips.map((c) => c.id);
  const key = ids.join(' ');
  const proposals = useProposals((s) => s[key]);
  const under = lyingUnder(seq, clips);
  const fitting = useCallback((model: ModelInfo) => backgroundSettings(model, clips, seq.fps), [clips, seq.fps]);
  const onMade = (made: Made, { name = 'Background' }: MakeRequest) => {
    const own = ownBackground(getSequence(), ids.flatMap((id) => findClip(getSequence(), id)?.clip ?? []));
    if (own) swapWhenMade(made, (asset) => swapIn(own.id, getProject().assets[own.assetId!]!, asset));
    else if (!layUnder(ids, { making: { jobId: made.jobId, name } })) toast('The sound will be in your library.', { tone: 'ai', detail: 'The shot it was made for is not there any more.' });
  };
  return (
    <>
      {under && (
        <p className={css.why}>
          “{assets[under.clip.assetId ?? '']?.name ?? under.clip.name}” lies under {under.fit === 'partly' && 'a part of '}{clips.length > 1 ? 'these shots' : 'this shot'} already.{' '}
          {MAKES_WAY[under.fit]}{' '}
          <Button size="sm" onClick={() => select([under.clip.id])}>Select it</Button>
        </p>
      )}
      <Free ids={ids} />
      <MakeForm
        id={`background ${key}`} target={key} capability="sound-effect" fits={makesBackground} fitting={fitting} omit={['loop']} action="Make the sound" onMade={onMade}
        words={{ label: 'What is heard there', example: 'Or say what is heard there, such as a market from a side street.', ideas: proposals?.map(({ name, text }) => [name, text] as const) ?? COMMON }}
        complete={(request) => ({ ...request, ...backgroundRequest(request.prompt ?? '', proposals?.find((p) => p.text === request.prompt)?.name) })}
      >
        {claude && <Propose clips={clips} again={Boolean(proposals)} onDone={(found) => useProposals.setState({ [key]: found })} />}
      </MakeForm>
    </>
  );
}

/** Those that cost nothing: what this computer makes, and what is in the library. */
function Free({ ids }: { ids: string[] }) {
  const making = useMaking();
  const fromLibrary = async () => {
    const assetId = await pickAsset({ title: 'Background sound', about: 'It begins again when it is over, for as long as the shots are.', kinds: ['audio'], role: 'sfx' });
    if (assetId) layUnder(ids, { assetId });
  };
  return (
    <div className={css.choices}>
      {placeNames.map(([place, label]) => <Button key={place} size="sm" busy={making[place] ?? false} title="Free, made on this computer" onClick={() => putPlace(ids, place)}>{label}</Button>)}
      <Button size="sm" icon={<Library size={13} />} title="Any sound that you have can go round under a shot" onClick={() => void fromLibrary()}>From the library…</Button>
    </div>
  );
}

function Propose({ clips, again, onDone }: { clips: Clip[]; again: boolean; onDone: (found: Proposal[]) => void }) {
  const [work, setWork] = useState<AbortController | null>(null);
  useEffect(() => () => work?.abort(), [work]);
  const propose = () => {
    const controller = new AbortController();
    setWork(controller);
    proposeBackgrounds(clips, controller.signal).then((found) => controller.signal.aborted || onDone(found)).catch((error: Error) => error.name !== 'AbortError' && showError(error)).finally(() => setWork(null));
  };
  return <Button size="sm" variant="aiSoft" icon={<Sparkles size={13} />} busy={work !== null} title="Claude looks at the picture and says what one could hear there" onClick={propose}>{again ? 'Three others for this picture' : 'Propose three for this picture'}</Button>;
}
