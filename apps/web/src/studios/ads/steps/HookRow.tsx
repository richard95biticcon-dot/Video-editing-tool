import type { AdHook } from '@cutroom/core';
import { Check, Copy, Eye, Image, MoreHorizontal, OctagonAlert, Sparkles, Trash2, TriangleAlert, Type } from 'lucide-react';
import { memo } from 'react';
import { cx } from '../../../lib/format';
import { run } from '../../../state/project';
import { IconButton, Menu, Tip } from '../../../ui';
import type { Facts } from '../craft/facts';
import type { Direction } from '../craft/hooks';
import { patternOf } from '../craft/patterns';
import { familyName } from '../craft/plan';
import { hookCondition, type HookScore } from '../craft/score';
import { countWords, secondsToSay } from '../craft/wording';
import { addHooks, varyHook } from '../flow';
import { EditText, typing } from '../parts/EditText';
import { oneStep, setOpen } from '../state';
import { DIRECTIONS } from '../writer/hooks';
import css from './hooks.module.css';

/** Changing the words makes an earlier verdict about other words, so it goes. */
export const hookWords = (hook: AdHook, field: 'verbal' | 'onScreen' | 'visual') => typing(`${field} ${hook.id}`, (value) => [{ name: 'set_hook', input: { hookId: hook.id, [field]: value, score: null, scoreNote: '' } }]);

export const scoreTone = (total: number): 'good' | 'fair' | 'weak' => (total >= 75 ? 'good' : total >= 55 ? 'fair' : 'weak');

export function Score({ score, large }: { score: HookScore; large?: boolean }) {
  return (
    <Tip label={score.reason}>
      <span className={cx(css.score, large && css.scoreLarge)} data-tone={scoreTone(score.total)} aria-label={`${score.total} out of 100`}>
        {score.total}
        {score.by === 'claude' && <Sparkles size={large ? 12 : 9} />}
      </span>
    </Tip>
  );
}

interface HookRowProps {
  hook: AdHook;
  number: string;
  score: HookScore;
  facts: Facts;
  angle: string | null;
  /** Words a second. */
  pace: number;
  open: boolean;
  /** What five more cost, in words. Empty when they come from the library. */
  price: string;
}

export const HookRow = memo(function HookRow({ hook, number, score, facts, angle, pace, open, price }: HookRowProps) {
  const pattern = patternOf(hook.patternId);
  const words = countWords(hook.verbal);
  const seconds = secondsToSay(hook.verbal, pace);
  const condition = hookCondition(hook, facts);
  const [issue, ...more] = [...score.issues].sort((a, b) => Number(b.severity === 'block') - Number(a.severity === 'block'));
  const vary = (direction: Direction) => {
    setOpen({ hookId: hook.id });
    void varyHook(hook, direction);
  };
  return (
    <li className={css.row} data-hook={hook.id} data-open={open || undefined} onPointerDown={() => setOpen({ hookId: hook.id })} onFocus={() => setOpen({ hookId: hook.id })}>
      <Tip label={hook.picked ? 'Take it out of the test' : 'Put it in the test'} shortcut="hooks.pick">
        <button type="button" role="checkbox" className={css.tick} aria-checked={hook.picked} aria-label={`${number} in the test`} onClick={() => run('set_hook', { hookId: hook.id, picked: !hook.picked })}>{hook.picked && <Check size={12} strokeWidth={3} />}</button>
      </Tip>
      <Score score={score} />
      <div className={css.layers}>
        <EditText bare single label={`${number}, spoken`} className={css.verbal} value={hook.verbal} placeholder="What the voice says first" {...hookWords(hook, 'verbal')} />
        <div className={css.under}>
          <span><Type size={12} /><EditText bare single label={`${number}, text on screen`} value={hook.onScreen} placeholder="Text on screen" {...hookWords(hook, 'onScreen')} /></span>
          <span><Image size={12} /><EditText bare label={`${number}, first frame`} value={hook.visual} placeholder="First frame" {...hookWords(hook, 'visual')} /></span>
        </div>
        {issue && <p className={css.issue} data-block={issue.severity === 'block' || undefined}>{issue.severity === 'block' ? <OctagonAlert size={12} /> : <TriangleAlert size={12} />}<span><b>"{issue.match}"</b> {issue.why}{more.length > 0 && ` And ${more.length} more.`}</span></p>}
        {!issue && condition && <p className={css.condition}><Eye size={12} /><span>{condition.text}</span></p>}
      </div>
      <div className={css.meta}>
        <b>{familyName(hook)}</b>
        <Tip label={pattern ? pattern.why : 'Written without a pattern from the library'}><span>{pattern?.name ?? 'No pattern'}</span></Tip>
        <span>{angle && <em title={angle}>{angle}</em>}<Tip label={`${words} words. Over about 14, most people are gone before it ends.`}><i data-long={words > 14 || undefined}>{seconds.toFixed(1)} s</i></Tip></span>
      </div>
      <div className={css.tools}>
        <Tip label={['Five more like this', price].filter(Boolean).join(', ')}><button type="button" aria-label={`Five more like ${number}`} className={css.more} onClick={() => vary('like')}><Sparkles size={13} /></button></Tip>
        <Menu align="end" trigger={<IconButton size="sm" label="More" icon={<MoreHorizontal size={14} />} />} entries={[
          { heading: price ? `Take it further, ${price} each` : 'Take it further' },
          ...(Object.keys(DIRECTIONS) as Direction[]).map((d) => ({ label: DIRECTIONS[d].name, run: () => vary(d) })),
          'line',
          { label: 'Copy', icon: <Copy size={14} />, run: () => addHooks([hook], hook.angleId, oneStep('Copy a hook')) },
          { label: 'Delete', icon: <Trash2 size={14} />, tone: 'danger', run: () => run('remove_ideas', { ids: [hook.id] }) },
        ]} />
      </div>
    </li>
  );
});
