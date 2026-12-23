/** The cover in the inspector of a timeline: how it looks now, and the way to another one. */
import { coverScene, exactFps, type Sequence } from '@cutroom/core';
import { renderPixels } from '@cutroom/engine';
import { useEffect, useState } from 'react';
import { Still } from '../../kit';
import { mediaUrl } from '../../lib/api';
import { clock } from '../../lib/format';
import { getProject, run } from '../../state/project';
import { Button } from '../../ui';
import { Part, Section } from '../inspector/section';
import { openCover } from './CoverDialog';
import css from './cover.module.css';

/** Shorter side of the small picture, in pixels, and how long an edit is waited for before it is drawn again. */
const [SIDE, SETTLED] = [180, 500];

function useCoverPicture({ id, cover, tracks, width, height }: Sequence): ImageData | undefined {
  const [image, setImage] = useState<ImageData>();
  useEffect(() => {
    if (!cover || cover.gone) return setImage(undefined);
    const stop = new AbortController();
    const timer = setTimeout(() => {
      const { frame, ...scene } = coverScene(getProject(), id, cover);
      // What is missing at that moment is said where the clip is.
      renderPixels({ ...scene, mediaUrl, frames: [frame], width: Math.round((width * SIDE) / Math.min(width, height)), signal: stop.signal }).then(([picture]) => setImage(picture), () => {});
    }, image ? SETTLED : 0);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [id, cover, tracks, width, height]);
  return image;
}

export function CoverSection({ seq }: { seq: Sequence }) {
  const { cover, fps, width, height } = seq;
  const at = cover && clock(cover.at / exactFps(fps));
  return (
    <Section id="seq.cover" title="Cover" words="thumbnail poster preview picture" about="The picture that stands for the video until somebody plays it" summary={cover?.gone ? 'needs another moment' : at}>
      <Part words="choose change title moment" className={css.now}>
        {cover && !cover.gone && <Picture seq={seq} shape={`${width} / ${height}`} />}
        <div>
          {!cover ? <p className={css.note}>Find a good moment, put a few words on it, and the export writes the picture beside the video.</p>
            : cover.gone ? <p className={css.warn}>Its moment was cut out of the video, so the export leaves the cover out.</p>
            : <p className={css.note}>{cover.title ? `“${cover.title.text.text.replaceAll('*', '')}”` : 'Without words'}, at {at}. The export writes it beside the video.</p>}
          <div>
            <Button size="sm" onClick={openCover}>{!cover ? 'Choose a cover' : cover.gone ? 'Choose another' : 'Change'}</Button>
            {cover && <Button size="sm" variant="ghost" title="The export then writes only the video" onClick={() => run('set_cover', { at: null })}>No cover</Button>}
          </div>
        </div>
      </Part>
    </Section>
  );
}

function Picture({ seq, shape }: { seq: Sequence; shape: string }) {
  const image = useCoverPicture(seq);
  return <button type="button" aria-label="Change the cover" style={{ aspectRatio: shape }} onClick={openCover}><Still image={image} /></button>;
}
