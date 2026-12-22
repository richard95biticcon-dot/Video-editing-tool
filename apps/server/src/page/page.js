/**
 * The page for the people a video is shown to. It runs by itself from a file: no internet, no server, nothing loaded. Everything that somebody
 * typed, here or in the app, is put on the page as text and never as markup.
 */
const facts = JSON.parse(document.getElementById('facts').textContent);
const TOUCH = matchMedia('(pointer: coarse)').matches;
const PRESS = TOUCH ? 'Tap' : 'Click';
const NOTHING = `You have not said anything yet. ${PRESS} the picture where something should change, or approve the video.`;
const MOST_TEXT = 2000;
/** Seconds to both sides of a moment in which its mark is on the picture. */
const NEAR = 0.25;

// ---------------------------------------------------------------------------------------------------------------------
// What was said so far. It is kept in this browser where that is allowed, so that closing the page loses nothing.

const PLACE = `notes on ${facts.page}`;
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) => (n % 36).toString(36)).join('');

function restore() {
  try {
    const kept = JSON.parse(localStorage.getItem(PLACE));
    if (kept && kept.reader && kept.videos) return kept;
  } catch {
    // Some phones open files in a place without a memory.
  }
  return { reader: newKey(), by: '', words: '', videos: {}, sent: '' };
}

const state = restore();
const said = (id) => (state.videos[id] = state.videos[id] || { notes: [] });
const content = () => JSON.stringify([state.by, state.words, state.videos]);
const count = () => facts.videos.reduce((sum, { id }) => sum + said(id).notes.length + (said(id).verdict ? 1 : 0), 0);
const isUnsent = () => (count() > 0 || state.words.trim() !== '') && state.sent !== content();

function keep() {
  try {
    localStorage.setItem(PLACE, JSON.stringify(state));
  } catch {
    // Then it lasts as long as the page is open, and leaving it asks first.
  }
}

addEventListener('beforeunload', (e) => {
  if (isUnsent() || (draft && draft.text.trim())) e.preventDefault();
});

// ---------------------------------------------------------------------------------------------------------------------
// Building blocks

function el(tag, fields = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(fields)) {
    if (value === undefined || value === false) continue;
    if (name in node && !name.startsWith('aria')) node[name] = value;
    else node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
}

const SHAPES = {
  play: ['M7 4.5v15l12.5-7.5z'],
  pause: ['M8 5v14', 'M16 5v14'],
  sound: ['M4 9.5v5h3.5l4.5 4v-13l-4.5 4z', 'M15.5 9a4 4 0 0 1 0 6', 'M18 6.5a8 8 0 0 1 0 11'],
  silent: ['M4 9.5v5h3.5l4.5 4v-13l-4.5 4z', 'M16 9.5l5 5', 'M21 9.5l-5 5'],
  full: ['M4 9V4h5', 'M15 4h5v5', 'M20 15v5h-5', 'M9 20H4v-5'],
  pen: ['M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z'],
  bin: ['M4.5 7h15', 'M9.5 7V4.5h5V7', 'M6.5 7l1 12.5h9l1-12.5'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  change: ['M12 20.5a8.5 8.5 0 1 0-7.4-4.3L3.5 20.5l4.3-1.1a8.5 8.5 0 0 0 4.2 1.1z', 'M12 8v4.5', 'M12 15.5v.1'],
  spot: ['M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11z', 'M12 10v.1'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  send: ['M21 3L10.5 13.5', 'M21 3l-6.5 18-4-7.5L3 9.5z'],
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', fill: name === 'play' ? 'currentColor' : 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(key, value);
  for (const d of SHAPES[name]) svg.appendChild(document.createElementNS(svg.namespaceURI, 'path')).setAttribute('d', d);
  return svg;
}
/** A button with only a picture on it. */
const small = (name, label, onclick, fields = {}) => el('button', { type: 'button', className: 'small', title: label, 'aria-label': label, onclick, ...fields }, icon(name));
const button = (label, onclick, fields = {}, picture) => el('button', { type: 'button', onclick, ...fields }, picture ? icon(picture) : null, label);

const live = el('p', { className: 'unseen', role: 'status' });
const say = (text) => { live.textContent = text; };

// ---------------------------------------------------------------------------------------------------------------------
// The videos in this file

const loaded = new Map();
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

/** Waits for the part of the file with this video. A large one is still being read when the page is already there. */
async function sourceOf(id) {
  for (;;) {
    const holder = document.querySelector(`noscript[data-video="${id}"]`);
    if (holder && (holder.nextElementSibling || document.readyState !== 'loading')) return holder;
    if (document.readyState !== 'loading') return null;
    await pause(80);
  }
}

/** Turns the text a video is stored as back into a file, bit by bit so that the page stays usable. */
async function unpack(id) {
  const holder = await sourceOf(id);
  const text = holder ? holder.textContent : '';
  const start = text.indexOf(',', text.indexOf(' src="data:video/')) + 1;
  const stop = text.indexOf('"', start);
  if (!start || stop < 0) throw new Error('missing');
  const parts = [];
  for (let at = start; at < stop; at += 1 << 20) {
    const binary = atob(text.slice(at, Math.min(stop, at + (1 << 20))));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    parts.push(bytes);
    await pause(0);
  }
  // It would lie in memory twice.
  holder.textContent = '';
  return URL.createObjectURL(new Blob(parts, { type: 'video/mp4' }));
}
const addressOf = (id) => {
  if (!loaded.has(id)) loaded.set(id, unpack(id));
  return loaded.get(id);
};

// ---------------------------------------------------------------------------------------------------------------------
// Watching

let current = facts.videos[0];
/** Where each one was left. */
const left = new Map();
/** The note that is being written: { id?, t, to?, x?, y?, text }. */
let draft = null;
/** Seconds at which a stretch begins that has no end yet. */
let marking = null;
/** The note that was chosen in the list. */
let chosen = null;
let deleted = null;

const video = el('video', { playsInline: true, preload: 'auto', disablePictureInPicture: true });
video.setAttribute('playsinline', '');
const pin = el('i', { className: 'pin', hidden: true });
const start = el('button', { type: 'button', className: 'start', 'aria-label': 'Play' }, icon('play'));
const trouble = el('p', { className: 'trouble', role: 'alert', hidden: true });
const frame = el('div', { className: 'frame' }, video, pin, start, trouble);
const stage = el('div', { className: 'stage' }, frame);
const length = () => (Number.isFinite(video.duration) && video.duration > 0 ? video.duration : current.seconds);

const playing = () => !video.paused && !video.ended;
async function play() {
  trouble.hidden = true;
  if (marking === null && !draft) choose(null);
  try {
    if (!video.src) await open(current);
    if (video.ended || video.currentTime >= length() - 0.05) video.currentTime = 0;
    await video.play();
  } catch (error) {
    // Pausing before it has begun ends here too, which is no trouble.
    if (error.name === 'NotSupportedError') fail();
  }
}
const toggle = () => (playing() ? video.pause() : void play());

function fail() {
  trouble.textContent = 'This browser cannot play the video. Open the file in another one, for example Chrome, Edge, Firefox or Safari.';
  trouble.hidden = false;
}

/** Asks for one place at a time. A finger moves faster than a video can follow. */
let wanted = null;
function seek(t) {
  const to = Math.min(Math.max(0, t), Math.max(0, length() - 0.02));
  if (video.seeking) wanted = to;
  else video.currentTime = to;
  drawTime(to);
}
video.addEventListener('seeked', () => {
  if (wanted !== null) video.currentTime = wanted;
  wanted = null;
  draw();
});

async function open(next) {
  if (current !== next) left.set(current.id, video.currentTime);
  current = next;
  video.pause();
  video.removeAttribute('src');
  video.poster = next.poster;
  video.load();
  trouble.hidden = true;
  frame.dataset.busy = '';
  fit();
  try {
    const address = await addressOf(next.id);
    if (current !== next) return;
    video.src = address;
    if (left.get(next.id)) video.currentTime = left.get(next.id);
  } catch {
    if (current !== next) return;
    trouble.textContent = 'This video is missing in the file. The file may have been cut off on its way: ask for it again.';
    trouble.hidden = false;
  }
  delete frame.dataset.busy;
}
video.addEventListener('error', () => { if (video.src) fail(); });

/** The picture as large as its place allows, in its own shape, so that a spot on it is a spot in the video. */
function fit() {
  stage.style.setProperty('--shape', String(current.height / current.width));
  const { clientWidth: w, clientHeight: h } = stage;
  const scale = Math.min(w / current.width, h / current.height);
  frame.style.width = `${Math.round(current.width * scale)}px`;
  frame.style.height = `${Math.round(current.height * scale)}px`;
}
new ResizeObserver(fit).observe(stage);

frame.addEventListener('click', (e) => {
  if (trouble.contains(e.target)) return;
  if (start.contains(e.target)) return void play();
  const box = frame.getBoundingClientRect();
  const spot = (n) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000;
  const at = { x: spot((e.clientX - box.left) / box.width), y: spot((e.clientY - box.top) / box.height) };
  if (marking !== null) return endStretch(at);
  if (draft && draft.to !== undefined) write({ ...draft, ...at });
  else write({ ...draft, t: now(), ...at });
});

// ---------------------------------------------------------------------------------------------------------------------
// The line under the picture

const playButton = small('play', 'Play', toggle);
const timeText = el('span', { className: 'time' });
const line = el('div', { className: 'line', role: 'slider', tabIndex: 0, 'aria-label': 'Place in the video', 'aria-valuemin': 0 });
const done = el('i', { className: 'done' });
const range = el('i', { className: 'range', hidden: true });
const dots = el('div', { className: 'dots' });
const ends = ['t', 'to'].map((key) => el('i', { className: 'end', 'data-end': key, hidden: true }));
line.append(el('i', { className: 'rail' }), range, done, dots, ...ends);
const soundButton = small('sound', 'Sound off', () => { video.muted = !video.muted; });
const fullButton = small('full', 'Fill the screen', fill, { hidden: !(stage.requestFullscreen || video.webkitEnterFullscreen) });
const bar = el('div', { className: 'bar' }, playButton, line, timeText, soundButton, fullButton);

function fill() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else if (stage.requestFullscreen) stage.requestFullscreen().catch(() => {});
  else video.webkitEnterFullscreen();
}

const swap = (node, name, label) => {
  node.replaceChildren(icon(name));
  node.title = label;
  node.setAttribute('aria-label', label);
};
video.addEventListener('volumechange', () => swap(soundButton, video.muted ? 'silent' : 'sound', video.muted ? 'Sound on' : 'Sound off'));

const secondsAt = (e) => {
  const box = line.getBoundingClientRect();
  return Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * length();
};
line.addEventListener('pointerdown', (e) => {
  const held = e.target.dataset.end;
  line.setPointerCapture(e.pointerId);
  const move = (event) => {
    const t = secondsAt(event);
    if (held && draft) {
      draft[held] = held === 't' ? Math.min(t, draft.to - 0.1) : Math.max(t, draft.t + 0.1);
      drawWriter();
      seek(draft[held]);
    } else seek(t);
  };
  if (!held) {
    video.pause();
    if (!draft && marking === null) choose(null);
    move(e);
  }
  line.addEventListener('pointermove', move);
  line.addEventListener('lostpointercapture', () => line.removeEventListener('pointermove', move), { once: true });
});

/** Seconds, to a thousandth. Somebody who writes looks at the picture that is shown then. */
const now = () => Math.round(video.currentTime * 1000) / 1000;
const share = (t) => `${Math.min(100, (t / length()) * 100)}%`;

function drawTime(t = wanted === null ? video.currentTime : wanted) {
  done.style.width = share(t);
  timeText.textContent = `${clock(t)} / ${clock(length())}`;
  line.setAttribute('aria-valuenow', String(Math.round(t)));
  line.setAttribute('aria-valuemax', String(Math.round(length())));
  line.setAttribute('aria-valuetext', clock(t));
  const about = draft || chosen;
  const [from, to] = marking !== null ? [marking, Math.max(marking, t)] : about && about.to !== undefined ? [about.t, about.to] : [];
  range.hidden = from === undefined;
  if (from !== undefined) {
    range.style.left = share(from);
    range.style.width = share(to - from);
  }
  for (const node of ends) {
    node.hidden = !(draft && draft.to !== undefined && marking === null);
    if (!node.hidden) node.style.left = share(draft[node.dataset.end]);
  }
  const inside = about && about.x !== undefined && t >= about.t - NEAR && t <= (about.to === undefined ? about.t : about.to) + NEAR;
  pin.hidden = !inside || marking !== null;
  if (inside) {
    pin.style.left = `${about.x * 100}%`;
    pin.style.top = `${about.y * 100}%`;
  }
  // For whoever opens the page. Later it would cover the middle of the picture somebody stopped to point at.
  start.hidden = playing() || t > 0 || Boolean(draft) || marking !== null;
  moveHere.hidden = !draft || draft.to !== undefined || marking !== null || Math.abs(draft.t - t) < 0.1;
  moveHere.textContent = `Move to ${clock(t)}`;
}

function draw() {
  drawTime();
  if (playing()) requestAnimationFrame(draw);
}
video.addEventListener('play', () => {
  swap(playButton, 'pause', 'Pause');
  draw();
});
video.addEventListener('pause', () => {
  swap(playButton, 'play', 'Play');
  drawTime();
});
video.addEventListener('ended', () => { if (marking !== null) endStretch({}); });
video.addEventListener('loadedmetadata', () => drawTime());

// ---------------------------------------------------------------------------------------------------------------------
// Writing

const about = el('b');
const moveHere = button('', () => { draft.t = now(); drawWriter(); drawTime(); }, { className: 'link', hidden: true });
const spotLine = el('span', { className: 'spot' }, icon('spot'), 'on the picture', small('close', 'Not about a spot in the picture', () => { delete draft.x; delete draft.y; drawWriter(); drawTime(); }));
const words = el('textarea', { rows: 3, maxLength: MOST_TEXT, 'aria-label': 'Your note', placeholder: 'What should change here?' });
const longer = button('Make it a stretch', () => beginStretch(draft.t), { className: 'link', title: 'For something that goes on for a while' });
const saveButton = button('Add note', saveNote, { className: 'main' });
const writer = el('form', { className: 'writer', hidden: true, onsubmit: (e) => { e.preventDefault(); saveNote(); } },
  el('p', { className: 'about' }, about, spotLine, moveHere, longer), words,
  el('p', { className: 'row' }, saveButton, button('Cancel', cancel, { className: 'quiet' })));
const markFrom = el('p');
const marker = el('div', { className: 'writer', hidden: true }, markFrom, el('p', { className: 'row' }, button('It ends here', () => endStretch({}), { className: 'main' }), button('Cancel', cancel, { className: 'quiet' })));
const hint = el('p', { className: 'hint' });
const offers = el('div', { className: 'offers' }, el('p', { className: 'row' }, button('Write a note', () => write({ t: now(), text: '' }), {}, 'pen'), button('Mark a stretch', () => beginStretch(now()), { title: 'For something that goes on for a while' })), hint);

words.addEventListener('input', () => { draft.text = words.value; saveButton.disabled = !words.value.trim(); });
words.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Escape') cancel();
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) saveNote();
});

function write(fields) {
  video.pause();
  if (document.fullscreenElement) void document.exitFullscreen();
  marking = null;
  chosen = null;
  draft = { text: '', ...fields };
  drawWriter();
  drawNotes();
  drawTime();
  words.value = draft.text;
  words.focus({ preventScroll: true });
  writer.scrollIntoView({ block: 'nearest' });
}
// The keyboard of a phone comes up after that, and takes half of the page.
if (window.visualViewport) visualViewport.addEventListener('resize', () => { if (draft && marking === null) writer.scrollIntoView({ block: 'nearest' }); });

function cancel() {
  // Whoever only gave up on the end of a stretch still wants the note.
  if (marking !== null && draft) {
    marking = null;
    return write(draft);
  }
  draft = null;
  marking = null;
  drawWriter();
  drawTime();
}

/** A note about a while: play on, and say where it ends. */
function beginStretch(from) {
  marking = from;
  chosen = null;
  if (video.currentTime < from) video.currentTime = from;
  drawWriter();
  void play();
}

function endStretch(spot) {
  const [from, to] = [marking, now()].sort((a, b) => a - b);
  marking = null;
  write({ ...draft, t: from, ...(to - from > 0.1 ? { to } : {}), ...spot });
}

function saveNote() {
  const text = draft.text.trim();
  if (!text) return words.focus();
  const { notes } = said(current.id);
  const { id = newKey(), t, to, x, y } = draft;
  const second = (n) => Math.round(n * 1000) / 1000;
  const note = { id, t: second(t), ...(to === undefined ? {} : { to: second(to) }), ...(x === undefined ? {} : { x, y }), text, at: Date.now() };
  const at = notes.findIndex((n) => n.id === id);
  if (at < 0) notes.push(note);
  else notes[at] = note;
  notes.sort((a, b) => a.t - b.t);
  draft = null;
  deleted = null;
  chosen = note;
  changed();
  drawWriter();
  drawTime();
  say(`Note added at ${when(note)}.`);
}

function drawWriter() {
  const isMarking = marking !== null;
  writer.hidden = !draft || isMarking;
  marker.hidden = !isMarking;
  offers.hidden = Boolean(draft) || isMarking;
  if (isMarking) markFrom.textContent = `From ${clock(marking)}. Let it play, and press the button where it ends.`;
  if (!draft) return;
  about.textContent = `At ${when(draft)}`;
  spotLine.hidden = draft.x === undefined;
  longer.hidden = draft.to !== undefined;
  saveButton.textContent = draft.id ? 'Save' : 'Add note';
  saveButton.disabled = !draft.text.trim();
}

// ---------------------------------------------------------------------------------------------------------------------
// What was said about the video that is open

const verdicts = [['approved', 'Approve', 'check'], ['changes', 'Ask for changes', 'change']].map(([verdict, label, picture]) => button(label, () => {
  const about = said(current.id);
  if (about.verdict === verdict) delete about.verdict;
  else about.verdict = verdict;
  changed();
}, { 'data-verdict': verdict }, picture));
const list = el('ol', { className: 'notes' });
const listTitle = el('h2', {}, 'Your notes');
const undo = el('p', { className: 'undo', hidden: true }, 'Note deleted.', button('Undo', () => {
  said(current.id).notes.push(deleted);
  said(current.id).notes.sort((a, b) => a.t - b.t);
  deleted = null;
  changed();
}, { className: 'link' }));

/** Shows the moment and the spot of a note. */
function choose(note) {
  if (chosen === note) return;
  chosen = note;
  drawNotes();
  if (!note) return drawTime();
  video.pause();
  seek(note.t);
  stage.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function drawNotes() {
  const { notes, verdict } = said(current.id);
  for (const node of verdicts) node.setAttribute('aria-pressed', String(node.dataset.verdict === verdict));
  listTitle.hidden = !notes.length;
  list.replaceChildren(...notes.map((note) => el('li', { 'data-on': note === chosen },
    el('button', { type: 'button', className: 'note', onclick: () => { chosen = null; choose(note); } }, el('b', {}, when(note)), note.x === undefined ? null : icon('spot'), el('span', {}, note.text)),
    small('pen', 'Change this note', () => { choose(note); write(note); }),
    small('bin', 'Delete this note', () => {
      said(current.id).notes = said(current.id).notes.filter((n) => n !== note);
      if (chosen === note) chosen = null;
      deleted = note;
      changed();
    }))));
  undo.hidden = !deleted;
  dots.replaceChildren(...notes.map((note) => {
    const dot = el('i', { title: `${when(note)} ${note.text.slice(0, 80)}`, 'data-long': note.to !== undefined });
    dot.style.left = share(note.t);
    if (note.to !== undefined) dot.style.width = share(note.to - note.t);
    return dot;
  }));
  hint.textContent = notes.length ? '' : `Or ${PRESS.toLowerCase()} the picture where something should change.`;
}

// ---------------------------------------------------------------------------------------------------------------------
// All videos, and sending

const STATES = { approved: 'Approved', changes: 'Changes wanted' };
const strip = el('nav', { className: 'strip', 'aria-label': 'Videos', hidden: facts.videos.length < 2 });
const entries = facts.videos.map((v) => {
  const under = el('small');
  const node = el('button', { type: 'button', title: v.name, onclick: () => show(v) }, el('img', { src: v.poster, alt: '' }), el('span', {}, el('b', {}, v.name), under));
  strip.append(node);
  return { v, node, under };
});
function drawStrip() {
  for (const { v, node, under } of entries) {
    const { notes, verdict } = said(v.id);
    under.textContent = [verdict ? STATES[verdict] : null, notes.length ? `${notes.length} ${notes.length === 1 ? 'note' : 'notes'}` : null].filter(Boolean).join(', ') || clock(v.seconds);
    node.dataset.verdict = verdict || '';
    if (v === current) node.setAttribute('aria-current', 'true');
    else node.removeAttribute('aria-current');
  }
}

function show(next) {
  if (next === current) return;
  if (draft && draft.text.trim() && !confirm('Leave this note without adding it?')) return;
  draft = null;
  marking = null;
  chosen = null;
  deleted = null;
  void open(next);
  name.textContent = next.name;
  drawWriter();
  drawNotes();
  drawStrip();
  drawTime(left.get(next.id) || 0);
  entries.find((entry) => entry.v === next).node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function changed() {
  keep();
  drawNotes();
  drawStrip();
  drawSend();
}

const number = el('b', { className: 'count' });
const sendButton = button('Send my notes', openSend, { className: 'main send' }, 'send');
sendButton.append(number);
function drawSend() {
  number.textContent = String(count());
  number.hidden = !count();
}

const by = el('input', { type: 'text', maxLength: 80, autocomplete: 'name', required: true });
const more = el('textarea', { rows: 3, maxLength: 4000 });
const outcome = el('p', { className: 'outcome', role: 'status' });
const plain = el('textarea', { rows: 6, readOnly: true, hidden: true, 'aria-label': 'Your notes as text' });
const missing = el('p', { className: 'missing' });
const shareButton = button('Share', () => void send('share'), { hidden: true });
const dialog = el('dialog', { 'aria-label': 'Send my notes' },
  el('form', { method: 'dialog', onsubmit: (e) => { e.preventDefault(); void send('file'); } },
    el('header', {}, el('h2', {}, 'Send my notes'), small('close', 'Close', () => dialog.close())),
    missing,
    el('p', {}, 'Save them as a file or copy them as text. Then send that back the way this page came to you, for example with a reply to the message.'),
    el('label', {}, 'Your name', by),
    el('label', {}, 'Anything else? You can leave this empty.', more),
    el('p', { className: 'row' }, el('button', { type: 'submit', className: 'main' }, 'Save as a file'), button('Copy as text', () => void send('text')), shareButton),
    outcome, plain,
    el('p', { className: 'hint' }, 'This page sends nothing by itself. Your notes stay on this device until you pass them on.')));
for (const [node, key] of [[by, 'by'], [more, 'words']]) node.addEventListener('input', () => { state[key] = node.value; keep(); });

function openSend() {
  video.pause();
  by.value = state.by;
  more.value = state.words;
  outcome.textContent = '';
  plain.hidden = true;
  const silent = facts.videos.filter(({ id }) => !said(id).verdict && !said(id).notes.length).length;
  missing.textContent = !count() ? NOTHING : silent ? `There is nothing yet about ${silent === 1 ? 'one' : silent} of the ${facts.videos.length} videos. You can send the rest now, and again later.` : '';
  const file = new File(['notes'], 'notes.txt', { type: 'text/plain' });
  shareButton.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
  if (dialog.showModal) dialog.showModal();
  else dialog.setAttribute('open', '');
  if (!by.value) by.focus();
}

const sent = (text) => {
  state.sent = content();
  keep();
  outcome.textContent = text;
};

async function send(how) {
  if (!by.value.trim()) return void by.reportValidity();
  if (!count() && !more.value.trim()) {
    outcome.textContent = NOTHING;
    return;
  }
  const text = notesText(letterOf(facts, state, Date.now()));
  const fileName = `Notes from ${state.by} - ${facts.title}`.replace(/[\u0000-\u001f<>:"/\\|?*]+/g, ' ').replace(/\s+/g, ' ').slice(0, 120).trim() + '.txt';
  const file = new File([text], fileName, { type: 'text/plain' });
  if (how === 'share') return navigator.share({ files: [file], title: fileName }).then(() => sent('Passed on.'), () => {});
  if (how === 'file') {
    const link = el('a', { href: URL.createObjectURL(file), download: fileName });
    document.body.append(link);
    link.click();
    link.remove();
    return sent(`"${fileName}" is in your downloads. Attach it to your reply.`);
  }
  try {
    await navigator.clipboard.writeText(text);
    sent('Copied. Paste it into your reply, down to the last line.');
  } catch {
    plain.value = text;
    plain.hidden = false;
    plain.select();
    sent(document.execCommand('copy') ? 'Copied. Paste it into your reply, down to the last line.' : 'Copy this text and paste it into your reply, down to the last line.');
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// The page itself

const KEYS = { ' ': toggle, k: toggle, ArrowLeft: () => seek(now() - 1), ArrowRight: () => seek(now() + 1), n: () => write({ t: now(), text: '' }), Escape: cancel };
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || dialog.open || /^(TEXTAREA|INPUT)$/.test(e.target.tagName)) return;
  // Space presses the button that has the focus.
  if (e.key === ' ' && e.target.tagName === 'BUTTON') return;
  const act = KEYS[e.key];
  if (!act) return;
  e.preventDefault();
  if (e.key.startsWith('Arrow')) video.pause();
  act();
});

const name = el('h2', { className: 'name', hidden: facts.videos.length === 1 && current.name === facts.title }, current.name);
const intro = el('p', { className: 'intro' }, facts.words);
const all = button('More', () => { intro.dataset.open = ''; all.hidden = true; }, { className: 'link', hidden: true });
document.getElementById('page').replaceWith(
  el('header', { className: 'top' }, el('h1', {}, facts.title), sendButton, facts.words ? intro : null, all),
  strip,
  el('main', { className: 'room' },
    el('section', { className: 'watch', 'aria-label': 'Video' }, name, stage, bar),
    el('aside', {}, writer, marker, offers, el('section', { className: 'verdict' }, el('h2', {}, 'Is this one ready?'), el('p', { className: 'row' }, ...verdicts)), el('section', { className: 'said' }, listTitle, list, undo))),
  dialog, live);
all.hidden = intro.scrollHeight <= intro.clientHeight + 2;
drawNotes();
drawStrip();
drawSend();
drawWriter();
drawTime(0);
void open(current);
addEventListener('load', () => {
  if (document.getElementById('end')) return;
  trouble.textContent = 'A part of this file is missing. It may have been cut off on its way: ask for it again.';
  trouble.hidden = false;
});
