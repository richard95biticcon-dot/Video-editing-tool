import type { Asset } from '@cutroom/core';
import type { ReactNode } from 'react';
import { Thumb } from '../kit';
import { run, useProject } from '../state/project';
import { Toggle } from '../ui';
import css from './casting.module.css';
import { hasAgreed, isSomebody, mayPerform, withAgreement } from './consent';

/** Asked wherever somebody who exists is about to be made to do something. The answer stays with the photo. */
export function Agreement({ asset }: { asset: Asset }) {
  const assets = useProject((p) => p.assets);
  const agreed = hasAgreed(asset);
  // Nothing to say about somebody made up, or about a picture whose photo has been answered for.
  if (!isSomebody(asset, assets) || (!agreed && mayPerform(asset, assets))) return null;
  return (
    <Toggle
      label="This is me, or an adult who agreed"
      about="Nobody may be shown doing or saying something they do not know about. Your answer is noted with the photo."
      checked={agreed}
      onChange={(yes) => run('set_asset', { assetIds: [asset.id], rights: withAgreement(asset, yes) })}
    />
  );
}

/** Faces to choose from. What stands in front of them makes or brings a new one. */
export function Faces({ people, value, onChange, children }: { people: readonly Asset[]; value: string | null; onChange: (assetId: string) => void; children?: ReactNode }) {
  return (
    <div className={css.faces} role="group" aria-label="People">
      {children}
      {people.map((a) => (
        <button key={a.id} type="button" aria-pressed={a.id === value} aria-label={a.name} title={a.name} onClick={() => onChange(a.id)}>
          <Thumb asset={a} badge={false} scrub={false} className={css.face} />
        </button>
      ))}
    </div>
  );
}
