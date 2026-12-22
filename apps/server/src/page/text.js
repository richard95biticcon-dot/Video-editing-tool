/**
 * What somebody sends back: words for people to read, then the same for the program that takes them in. This is part of the page (page.js), and
 * the tests read what it writes with the reader of the app.
 */

/** What a person said, ready to go. Videos about which nothing was said stay out, unless nothing was said about any. */
function letterOf(facts, state, at) {
  const videos = facts.videos.map(({ id, name }) => {
    const { verdict, notes = [] } = state.videos[id] || {};
    return { id, name, ...(verdict ? { verdict } : {}), notes: [...notes].sort((a, b) => a.t - b.t) };
  });
  const said = videos.filter((v) => v.verdict || v.notes.length);
  return { page: facts.page, title: facts.title, reader: state.reader, by: state.by.trim(), at, words: state.words.trim(), videos: said.length ? said : videos };
}

const clock = (seconds) => {
  const s = Math.floor(seconds + 1e-6);
  const two = (n) => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
};
const when = ({ t, to }) => (to === undefined ? clock(t) : `${clock(t)} to ${clock(to)}`);
const VERDICTS = { approved: 'approved', changes: 'please change it' };

function packed(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 4096) binary += String.fromCharCode(...bytes.subarray(i, i + 4096));
  // Mail programs break longer lines themselves, and not always where it does no harm.
  return btoa(binary).replace(/(.{60})(?=.)/g, '$1\n');
}

function notesText(letter) {
  const videos = letter.videos.filter((v) => v.verdict || v.notes.length).map(({ name, verdict, notes }) =>
    [`${name}${verdict ? `: ${VERDICTS[verdict]}` : ''}`, ...notes.map((n) => `${when(n)}  ${n.text.replace(/\n/g, '\n      ')}`)].join('\n'));
  const readable = [`Notes on "${letter.title}" from ${letter.by}, ${new Date(letter.at).toISOString().slice(0, 10)}`, ...videos, ...(letter.words ? [`In general: ${letter.words}`] : [])].join('\n\n');
  // Nobody's words may look like the part for the program.
  return `${readable.replace(/\[(?=video)/gi, '(')}\n\nPlease leave the lines below as they are. They put the notes in their place.\n[video notes 1\n${packed(letter)}\nend]\n`;
}
