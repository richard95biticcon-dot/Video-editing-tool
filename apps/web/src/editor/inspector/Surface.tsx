/** Lays a clip on something flat in the footage: an app on the screen of a phone, a poster on a wall. */
import { CORNERS, clipEnd, isAsSeen, isFollowed, shapeSeen, type Clip } from '@cutroom/core';
import { Focus, MoveDiagonal, Route, Smartphone, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { Followed } from '../../ai/seeing';
import { followSurface, groundOf, layAbove, layDown, letGo, snapCorners } from '../../ai/surfaces';
import { pickAsset } from '../../kit/picker';
import { plural } from '../../lib/format';
import { toast } from '../../state/app';
import { getProject, getSequence, run, runEdits, select, useProject, useSequence } from '../../state/project';
import { currentFrame, seek, useTransport } from '../../state/transport';
import { askCopilot } from '../../state/view';
import { Button } from '../../ui';
import { useCorners } from '../preview/mark';
import { localFrame, propertyEdits, useProperty } from '../properties';
import { restingBox } from './clips';
import { ChoiceRow, SelectRow, SliderRow, plain } from './fields';
import { DirectionRow, Follower, Looking, markAgain, tell, waysOf, type Direction, type Offer } from './following';
import css from './inspector.module.css';
import making from './making.module.css';
import { Group, Part, openSection } from './section';
import own from './seeing.module.css';
import { useWork } from './work';

/** What can lie on something. Captions belong to the whole video, and an adjustment has no picture of its own. */
const canLie = ({ kind }: Clip): boolean => kind !== 'audio' && kind !== 'adjustment' && kind !== 'caption';

/** `round` is how round the corners of such a thing are, when its shorter side is 1080. */
const SHAPES = [
  { value: 'seen', label: 'As it is seen', about: 'Worked out from the corners.', round: 0 },
  { value: '0.4615', label: 'Phone, upright', about: '9 to 19.5', round: 130 }, { value: '2.1667', label: 'Phone, on its side', about: '19.5 to 9', round: 130 },
  { value: '0.75', label: 'Tablet, upright', about: '3 to 4', round: 24 }, { value: '1.3333', label: 'Tablet, on its side', about: '4 to 3', round: 24 },
  { value: '1.6', label: 'Laptop', about: '16 to 10', round: 0 }, { value: '1.7778', label: 'Monitor or TV', about: '16 to 9', round: 0 },
  { value: '0.7071', label: 'Sheet of paper', about: 'A4, upright', round: 0 }, { value: '1', label: 'Square', about: '1 to 1', round: 0 },
];
const chosen = (aspect: number) => SHAPES.find(({ value }) => Number(value) === aspect);

const BELOW = [
  { value: 'normal', label: 'Nothing' }, { value: 'screen', label: 'Shine', title: 'Reflections on the glass stay visible. For a screen that is dark' },
  { value: 'multiply', label: 'Shade', title: 'Shadows and texture stay visible. For paper and walls that are light' },
];

const SIDES = ['top', 'right', 'bottom', 'left'];

/** Where another shot begins there is nothing left to lie on. */
const endThere = (clipId: string, { lost }: Followed): Offer | undefined => {
  const cut = lost.find((l) => l.why === 'cut' && l.back === undefined);
  return cut && { label: cut.before ? 'Begin it there' : 'End it there', run: () => run('trim_clip', { clipId, [cut.before ? 'start' : 'end']: cut.at }) };
};

/** Everything about lying on something, for one clip. */
export function Surfaces({ clip }: { clip: Clip }) {
  // The footage may only begin or end under the playhead.
  const frame = useTransport((s) => clip.start + localFrame(clip, s.frame));
  const seq = useSequence((s) => s);
  const lies = canLie(clip) && (!!clip.surface || (seq.tracks.length > 0 && groundOf(clip.id, frame) !== null));
  return (
    <>
      {lies && <Lying clip={clip} frame={frame} />}
      {!clip.surface && (clip.kind === 'video' || clip.kind === 'image') && clip.assetId && <Carrying clip={clip} />}
    </>
  );
}

/** Footage that shows a screen or a wall somebody wants to put something on. */
function Carrying({ clip }: { clip: Clip }) {
  const choose = async () => {
    const assetId = await pickAsset({ title: 'What should be seen on it?', about: 'A picture of an app, a recording of a screen, a poster.', kinds: ['image', 'video'] });
    const made = assetId && layAbove(clip.id, assetId);
    if (!made) return;
    select([made]);
    openSection('seeing.surface', true);
  };
  return (
    <Group id="seeing.screen" title="Put something on a screen in it" words="screen replacement phone laptop tablet monitor tv mockup app poster sign corner pin insert">
      <Part className={making.form}>
        <p className={making.about}>Shows an app on the phone somebody holds, or a poster on a wall. It goes along when that moves and turns.</p>
        <Button variant="primary" block icon={<Smartphone size={14} />} onClick={() => void choose()}>Choose a picture or video</Button>
      </Part>
    </Group>
  );
}

function Lying({ clip, frame }: { clip: Clip; frame: number }) {
  const seq = useSequence((s) => s);
  const assets = useProject((p) => p.assets);
  const ground = groundOf(clip.id, frame);
  const [direction, setDirection] = useState<Direction>('both');
  const [busy, start] = useWork(`surface ${clip.id}`);
  const onwards = useCorners((s) => s.onwards);
  const blend = useProperty<string>([clip], 'blend');
  const { surface } = clip;
  const film = ground && assets[ground.clip.assetId ?? ''];
  const followed = CORNERS.some((path) => isFollowed(clip.keyframes[path]));

  /** The corners are those of this frame, so it has to be the one in the picture. */
  const here = () => {
    if (frame !== currentFrame()) seek(frame);
    return frame;
  };
  const lay = () => {
    const box = restingBox(getProject(), getSequence(), clip);
    here();
    layDown(clip.id, box ? Math.min(4, Math.max(0.25, Math.abs(box.width / box.height))) : 1);
  };
  const snap = () => start(async () => {
    const sides = await snapCorners(clip.id, here());
    const missing = sides ? SIDES.filter((_, i) => !sides[i]) : [];
    if (missing.length === 4) toast('No edges were found near the corners.', { detail: 'Put the corners closer to those of the thing, at a moment when it is sharp.' });
    else if (missing.length) toast(`${plural(4 - missing.length, 'side')} found. The ${missing.join(' and the ')} stayed where it was.`, { detail: 'Drag those corners into place by hand.' });
  });
  const follow = () => start(async () => {
    const at = here();
    const group = { group: `surface ${clip.id} ${Date.now()}`, groupTitle: 'Follow a surface' };
    if (!followed) await snapCorners(clip.id, at, { run: group });
    const done = await followSurface(clip.id, at, { ways: waysOf(direction), goOn: followed }, { run: group });
    if (done) tell('It stays on it', done, endThere(clip.id, done) ?? markAgain(done, () => useCorners.setState({ onwards: false }), 'Go there'));
  });
  const shape = (surface && chosen(surface.aspect)?.value) ?? (!surface || isAsSeen(clip, seq) ? 'seen' : 'own');
  const choose = (value: string) => {
    const [before, after] = [chosen(surface!.aspect)?.round ?? 0, SHAPES.find((s) => s.value === value)!.round];
    runEdits('Change the shape', [
      { name: 'put_on_surface', input: { clipId: clip.id, aspect: value === 'seen' ? shapeSeen(clip, seq) : Number(value) } },
      // Corners that somebody rounded in another way stay as they are.
      ...(clip.radius === before && after !== before ? propertyEdits([clip.id], 'radius', after) : []),
    ]);
  };

  return (
    <Group
      id="seeing.surface" title="Lay it on a screen or wall" words="corner pin perspective phone laptop tablet monitor mockup poster sign tilt 3d replace" open={!!surface}
      summary={surface ? (followed ? 'Follows it' : 'Lies on it') : undefined}
    >
      {!surface ? (
        <Part words="corners" className={making.form}>
          <p className={making.about}>Shows it at an angle, on something flat in the picture below: an app on a phone, a poster on a wall. It then goes along with that.</p>
          <Button variant="primary" block icon={<MoveDiagonal size={14} />} onClick={lay}>Lay it on something</Button>
          <Button variant="ai" block icon={<Sparkles size={14} />} onClick={() => askCopilot('Lay the selected clip on the screen, sign or poster that can be seen in the video below it. Find its four corners in the picture, and let the clip follow it.')}>Let the copilot find it</Button>
        </Part>
      ) : (
        <>
          <Part words="corners" className={making.form}>
            <p className={making.about}>{ground ? 'Drag its four corners onto those of the thing. Close is enough: the edges are found from there.' : 'There is no picture under it at this moment.'}</p>
          </Part>
          {followed && (
            <Part words="let go" className={css.list}>
              <Follower name={film ? `Stays on it in ${film.name}` : 'Stays on it'} from={clip.start} to={clipEnd(clip)} end="Let go. It stays where it is now" onEnd={() => letGo(clip.id, here())} />
            </Part>
          )}
          {busy ? <Looking assetIds={[film?.id]} /> : film && (
            <>
              {film.kind === 'video' && <DirectionRow direction={direction} onChange={setDirection} />}
              {followed && (
                <ChoiceRow
                  label="Corrections" words="correct drift moved corner" options={[{ value: 'all', label: 'Everywhere', title: 'A corner you move is put right for the whole path' }, { value: 'on', label: 'From here on', title: 'What comes before stays as it is. Follow it again after that' }]}
                  property={plain<string>(onwards ? 'on' : 'all', (v) => useCorners.setState({ onwards: v === 'on' }), () => {})}
                />
              )}
              <Part className={making.form}>
                <div className={own.go}>
                  <Button variant="primary" icon={<Route size={14} />} onClick={follow}>{followed ? 'Follow it from here' : 'Follow it'}</Button>
                  <Button icon={<Focus size={14} />} title="Pulls the corners onto the edges next to them" onClick={snap}>Snap</Button>
                </div>
              </Part>
            </>
          )}
          <SelectRow label="Shape of it" words="aspect ratio phone laptop" options={shape === 'own' ? [...SHAPES, { value: 'own', label: `Its own (${surface.aspect.toFixed(2)})` }] : SHAPES} property={plain<string>(shape, (v) => v !== 'own' && choose(v), () => {})} />
          <SliderRow clips={[clip]} path="radius" label="Rounding" words="round corners radius" min={0} max={200} limits={[0, 540]} step={1} unit="px" />
          <ChoiceRow label="Keep visible" words="reflections shadows blend shine" options={BELOW} property={{ ...blend, canAnimate: false }} />
          <Part className={making.form}><Button variant="ghost" onClick={() => run('put_on_surface', { clipId: clip.id, off: true })}>Take it off again</Button></Part>
        </>
      )}
    </Group>
  );
}
