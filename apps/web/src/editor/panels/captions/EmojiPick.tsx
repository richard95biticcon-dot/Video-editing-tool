import { COMMON_EMOJI, emojiIdeas, isEmoji, type Clip } from '@cutroom/core';
import { SmilePlus } from 'lucide-react';
import { useState } from 'react';
import { run } from '../../../state/project';
import { Button, IconButton, Input, Popover, Row, Select } from '../../../ui';
import css from './captions.module.css';

/** The emoji of one caption: first what suits its words, then the usual ones, then any other. */
export function EmojiPick({ clip }: { clip: Clip }) {
  const { words } = clip.caption!;
  const at = words.findIndex((w) => w.emoji);
  const now = words[at]?.emoji;
  const [open, setOpen] = useState(false);
  const ideas = open ? emojiIdeas(words).slice(0, 8) : [];
  const set = (emoji: string | null, word?: number) => run('set_caption_emoji', { captions: [{ clipId: clip.id, emoji, ...(word === undefined ? {} : { word }) }] });
  const choose = (emoji: string, word?: number) => {
    if (set(emoji, word ?? (at < 0 ? undefined : at))) setOpen(false);
  };
  const tile = (emoji: string, word?: number) => <button key={emoji} type="button" aria-pressed={emoji === now} title={word === undefined ? undefined : `Goes with "${words[word]!.text}"`} onClick={() => choose(emoji, word)}>{emoji}</button>;
  return (
    <Popover open={open} onOpenChange={setOpen} align="end" width={264} trigger={<IconButton size="sm" label={now ? `Emoji of this caption: ${now}` : 'Add an emoji to this caption'} icon={now ? <span className={css.chosen}>{now}</span> : <SmilePlus size={13} />} />}>
      <div className={css.emoji}>
        {ideas.length > 0 && <><h5>Goes with these words</h5><div className={css.tiles}>{ideas.map(({ emoji, word }) => tile(emoji, word))}</div></>}
        <h5>Often used</h5>
        <div className={css.tiles}>{COMMON_EMOJI.map((emoji) => tile(emoji))}</div>
        <Input aria-label="Any other emoji" placeholder="Type or paste any other" value="" onChange={(e) => { const typed = e.target.value.trim(); if (isEmoji(typed)) choose(typed); }} />
        {now && (
          <>
            <Row label="Appears with"><Select label="Word it appears with" value={String(at)} options={words.map((w, i) => ({ value: String(i), label: w.text }))} onChange={(word) => set(now, Number(word))} /></Row>
            <Button size="sm" block onClick={() => { set(null); setOpen(false); }}>No emoji</Button>
          </>
        )}
      </div>
    </Popover>
  );
}
