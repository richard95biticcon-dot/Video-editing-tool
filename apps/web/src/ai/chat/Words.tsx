import { memo, type ReactNode } from 'react';
import { seekSeconds } from '../../state/transport';
import { blocks } from './blocks';
import css from './chat.module.css';

/** `[12.4s]`, `[12.4s–15s]` and `[1:05]` are places on the timeline. */
const PLACE = /^\[(?:(\d+):)?(\d+(?:\.\d+)?)\s?s?(?:\s?[-–]\s?(?:\d+:)?\d+(?:\.\d+)?\s?s?)?\]$/;
const INLINE = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\)|\[[\d:.\s–-]+s?[\d:.\s–-]*s?\]|(?<![\w*])[*_][^*_\n]+[*_](?![\w*]))/;

const AFTER = /^[.,;:!?)]+/;

/** Links stay plain text: what the copilot writes may quote a page somebody else wrote. */
function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i, parts) => {
    if (i % 2 === 0) return i && PLACE.test(parts[i - 1]!) ? part.replace(AFTER, '') : part;
    if (part.startsWith('**')) return <strong key={i}>{inline(part.slice(2, -2))}</strong>;
    if (part.startsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
    const link = /^\[([^\]]+)\]\((\S+)\)$/.exec(part);
    if (link) return link[1] === link[2] ? link[1] : `${link[1]} (${link[2]})`;
    const place = PLACE.exec(part);
    if (!place) return part.startsWith('[') ? part : <em key={i}>{part.slice(1, -1)}</em>;
    // A full stop after the button stays with it instead of falling to the next line.
    return <span key={i} className={css.place}><button type="button" onClick={() => seekSeconds(Number(place[1] ?? 0) * 60 + Number(place[2]))}>{part.slice(1, -1)}</button>{AFTER.exec(parts[i + 1]!)?.[0]}</span>;
  });
}

const under = (lines: string[]): ReactNode[] => lines.map((line, i) => <span key={i}>{i > 0 && <br />}{inline(line)}</span>);

/** What the copilot writes: paragraphs, quotes, lists, tables, bold and code, and places on the timeline that can be clicked. `large`: for a page of text. */
export const Words = memo(function Words({ text, large }: { text: string; large?: boolean }) {
  return (
    <div className={css.words} data-large={large}>
      {blocks(text).map((block, i) => {
        if (block.type === 'code') return <pre key={i}>{block.lines.join('\n')}</pre>;
        if (block.type === 'title') return <h4 key={i}>{inline(block.lines[0]!)}</h4>;
        if (block.type === 'quote') return <blockquote key={i}>{under(block.lines)}</blockquote>;
        if (block.type === 'text') return <p key={i}>{under(block.lines)}</p>;
        if (block.type === 'table') return (
          <div key={i}>
            <table>
              {block.head.length > 0 && <thead><tr>{block.head.map((cell, j) => <th key={j}>{inline(cell)}</th>)}</tr></thead>}
              <tbody>{block.rows.map((row, j) => <tr key={j}>{row.map((cell, k) => <td key={k}>{inline(cell)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        );
        const items = block.items.map((item, j) => <li key={j} data-deep={item.deep || undefined}>{inline(item.text)}</li>);
        return block.ordered ? <ol key={i} start={block.from}>{items}</ol> : <ul key={i}>{items}</ul>;
      })}
    </div>
  );
});
