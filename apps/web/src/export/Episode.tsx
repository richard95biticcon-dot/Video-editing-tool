/** What an MP3 says about itself as an episode of a podcast. It is kept: the show with the brand, for the next episodes too, and the rest with the timeline. */
import type { Sequence } from '@cutroom/core';
import { COVER_HINT, LEAST_COVER, saveShow } from '../brandkit/show';
import { AssetSlot } from '../kit';
import { openPostingFor } from '../posting/store';
import { endLive, liveEdit, run, useProject } from '../state/project';
import { Button, Input, Row } from '../ui';
import css from './export.module.css';
import type { Form } from './form';
import { Notice } from './Notice';
import { isEpisode } from './settings';

export function Episode({ form: { files, settings } }: { form: Form }) {
  if (!files.length || !isEpisode(settings)) return null;
  const [only, ...more] = new Set(files.map((f) => f.seq));
  return (
    <section>
      <div className={css.title}>
        <h4>What podcast apps show</h4>
        <small>Goes into the file. The show stays in the brand kit for the next episode</small>
      </div>
      <div className={css.episode}>
        <OfTheShow />
        {more.length ? <p>Each file gets the title and the number of its own timeline. Choose one at a time to change them.</p> : <OfTheEpisode seq={only!} />}
      </div>
    </section>
  );
}

function OfTheShow() {
  const { name: brand, show } = useProject((p) => p.brand);
  const art = useProject((p) => p.assets[show?.artAssetId ?? '']);
  const { width = 0, height = 0 } = art ?? {};
  const cut = Math.max(width, height) > Math.min(width, height) * 1.02;
  return (
    <div>
      <Row label="Show"><Input aria-label="Name of the show" value={show?.name ?? ''} maxLength={200} placeholder={brand || 'What the podcast is called'} onChange={(e) => saveShow({ name: e.target.value })} onBlur={endLive} /></Row>
      <Row label="By"><Input aria-label="Who makes the show" value={show?.by ?? ''} maxLength={200} placeholder={brand || 'Who makes it'} onChange={(e) => saveShow({ by: e.target.value })} onBlur={endLive} /></Row>
      <AssetSlot label="Cover of the show" kinds={['image']} hint={COVER_HINT} value={show?.artAssetId ?? null} onChange={(artAssetId) => run('set_brand', { show: { artAssetId } })} />
      {width > 0 && (cut || width < LEAST_COVER) && <Notice quiet>{cut ? 'Covers are square, so only the middle of this picture goes into the file.' : `This picture has ${width} × ${height} pixels. That is enough for the file, but podcast apps want at least ${LEAST_COVER} × ${LEAST_COVER} for the show itself.`}</Notice>}
    </div>
  );
}

function OfTheEpisode({ seq: { id: sequenceId, name, episode = {}, posts = {} } }: { seq: Sequence }) {
  const { title, text } = posts.podcast ?? { title: '', text: '' };
  const change = (key: string, input: { episode: Sequence['episode'] | { number: null } | { season: null } } | { posts: Sequence['posts'] }) => liveEdit(`episode ${sequenceId} ${key}`, [{ name: 'set_sequence', input: { sequenceId, ...input } }]);
  const count = (key: 'number' | 'season', typed: string) => change(key, { episode: { [key]: Number(typed.replace(/\D/g, '').slice(0, key === 'number' ? 5 : 3)) || null } as { number: null } });
  const field = (key: 'number' | 'season', label: string) => <Input className={css.count} aria-label={label} inputMode="numeric" value={episode[key] ?? ''} placeholder="–" onChange={(e) => count(key, e.target.value)} onBlur={endLive} />;
  return (
    <div>
      <Row label="Title"><Input aria-label="Title of the episode" value={title} maxLength={200} placeholder={name} onChange={(e) => change('title', { posts: { podcast: { title: e.target.value, text } } })} onBlur={endLive} /></Row>
      <Row label="Episode">{field('number', 'Number of the episode')}<span className={css.fixed}>of season</span>{field('season', 'Season')}</Row>
      <Row label="Show notes">
        <span className={css.fixed} title={text}>{text.trim() ? `${text.trim().length} characters` : 'None yet'}</span>
        <Button size="sm" onClick={() => openPostingFor('post', [sequenceId], 'podcast')}>{text.trim() ? 'Change' : 'Write them'}</Button>
      </Row>
    </div>
  );
}
