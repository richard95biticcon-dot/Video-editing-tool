/**
 * Everything a key can do, wherever in the app it works: the listeners, tooltips, menus, the key window, the settings
 * page and the search all read this table. Combinations are written "mod+shift+z"; `mod` is Command on a Mac and Control
 * elsewhere. Ids are stored in people's own key sets, so an id never changes its meaning.
 */
export type Place = 'app' | 'timeline' | 'trim' | 'viewer' | 'library' | 'transcript' | 'copilot' | 'moments' | 'review' | 'style' | 'hooks' | 'ads';

export interface KeyAction {
  id: string;
  /** The heading it stands under. */
  group: string;
  label: string;
  /** The keys the app comes with. The first one is shown in tooltips and menus. */
  keys: readonly string[];
  /** Where it works. "app" is everywhere. */
  places: readonly Place[];
  /** What people call it elsewhere, for finding it. */
  words: string;
  /** The name that comes to mind first, when it is not the label. */
  alias?: string;
  /** Works while typing in a field too. */
  always?: true;
  /** Lists and text fields work the same everywhere, so these cannot be changed. */
  fixed?: true;
}

type Row = [name: string, keys: string, label: string, words?: string, more?: Partial<Pick<KeyAction, 'always' | 'fixed' | 'places' | 'alias'>>];

const table = (scope: string, group: string, places: readonly Place[], rows: Row[]): KeyAction[] =>
  rows.map(([name, keys, label, words = '', more]) => ({ id: `${scope}.${name}`, group, label, keys: keys.split(' ').filter(Boolean), places, words, ...more }));

/** The source viewer has the same controls as the timeline, on the same keys. */
const BOTH: readonly Place[] = ['timeline', 'viewer'];
const fixed = { fixed: true } as const;

export const ACTIONS: readonly KeyAction[] = [
  ...table('edit', 'Play', BOTH, [
    ['play', 'space', 'Play or pause', 'start stop', { places: ['timeline', 'viewer', 'moments', 'review', 'style'] }],
    ['backwards', 'j', 'Play backwards; again for faster', 'reverse shuttle rewind'],
    ['pause', 'k', 'Pause', 'stop'],
    ['forwards', 'l', 'Play forwards; again for faster', 'shuttle fast forward'],
    ['frame-back', 'left', 'One frame back', 'step previous frame'],
    ['frame-on', 'right', 'One frame forward', 'step next frame'],
    ['frames-back', 'shift+left', 'Ten frames back', 'step jump'],
    ['frames-on', 'shift+right', 'Ten frames forward', 'step jump'],
    ['cut-back', 'up', 'Previous cut', 'edit point go to'],
    ['cut-on', 'down', 'Next cut', 'edit point go to'],
    // A MacBook has no Home and End, and Command with an arrow would leave the page there.
    ['start', 'home mod+left', 'Go to the start', 'beginning first'],
    ['end', 'end mod+right', 'Go to the end', 'last'],
    ['loop', 'shift+l', 'Loop on or off', 'repeat', { places: ['timeline'] }],
  ]),
  ...table('edit', 'Cut', ['timeline'], [
    ['split', 's c', 'Split at the playhead', 'cut razor blade add edit slice clip video shot', { alias: 'Cut here' }],
    ['split-all', 'mod+shift+k', 'Split every track', 'cut razor blade all tracks add edit'],
    ['join', '', 'Join clips', 'through edit heal merge unite glue stitch combine undo split razor cut make one clip again'],
    ['trim-start', '[', 'Cut away everything before the playhead', 'trim top head start ripple previous edit'],
    ['trim-end', ']', 'Cut away everything after the playhead', 'trim tail end ripple next edit'],
    ['extend', 'e', 'Bring the nearest edge to the playhead', 'extend edit roll trim to playhead edge'],
    ['trim', 'w shift+t', 'Trim a cut with both of its pictures', 'trim mode two-up precision editor dynamic trimming edit point fine cut'],
    ['delete', 'del', 'Delete', 'remove clear lift gap'],
    ['ripple-delete', 'shift+del', 'Delete and close the gap', 'ripple remove extract'],
    ['transition', 't mod+t', 'Add a dissolve at the nearest cut', 'transition crossfade cross fade blend'],
    ['freeze', 'shift+f', 'Freeze this frame', 'hold still frame pause'],
  ]),
  ...table('trim', 'While a cut is trimmed', ['trim'], [
    ['back', 'left ,', 'One frame earlier', 'trim minus'],
    ['on', 'right .', 'One frame later', 'trim plus'],
    ['back-five', 'shift+left <', 'Five frames earlier', 'trim minus many'],
    ['on-five', 'shift+right >', 'Five frames later', 'trim plus many'],
    ['run-back', 'j', 'Let the clip run backwards; again for faster', 'jkl shuttle dynamic reverse'],
    ['here', 'k', 'Put the cut where the clip is now', 'jkl stop dynamic'],
    ['run-on', 'l', 'Let the clip run on; again for faster', 'jkl shuttle dynamic forward'],
    ['around', 'space', 'Play around the cut', 'preview loop watch'],
    ['side', 'u', 'Trim both clips, only the one before, only the one after', 'edit point type roll ripple in out'],
    ['cut-back', 'up', 'Previous cut on this track', 'edit point go to'],
    ['cut-on', 'down', 'Next cut on this track', 'edit point go to'],
    ['done', 'esc', 'Back to the whole picture', 'close leave finish'],
  ]),
  ...table('edit', 'Clips', ['timeline'], [
    ['copy', 'mod+c', 'Copy', 'clipboard'],
    ['cut', 'mod+x', 'Cut to the clipboard', 'move elsewhere'],
    ['paste', 'mod+v', 'Paste at the playhead', 'clipboard insert'],
    ['paste-insert', 'mod+alt+v', 'Paste and push later clips along', 'paste insert ripple'],
    ['paste-look', 'mod+shift+v', 'Paste the look onto the selection', 'attributes effects colour grade copy only'],
    ['duplicate', 'mod+d', 'Duplicate', 'copy double again'],
    ['select-all', 'mod+a', 'Select everything', 'all clips'],
    ['select-on', 'shift+a', 'Select everything from the playhead on', 'select forward after right later rest'],
    ['select-none', 'esc', 'Select nothing', 'deselect clear selection'],
    ['clips', 'mod+f', 'Find a clip on the timeline', 'list index search clips jump'],
    ['match', 'f', 'Show this frame in its file', 'match frame source original reveal'],
    ['match-back', 'shift+r', 'Find the frame of the source viewer on the timeline', 'reverse match frame where used', { places: BOTH }],
    ['nudge-back', 'alt+left', 'Move one frame earlier', 'nudge left'],
    ['nudge-on', 'alt+right', 'Move one frame later', 'nudge right'],
    ['nudge-back-ten', 'alt+shift+left', 'Move ten frames earlier', 'nudge left'],
    ['nudge-on-ten', 'alt+shift+right', 'Move ten frames later', 'nudge right'],
    ['swap-back', 'mod+shift+left', 'Change places with the clip before', 'swap exchange switch two shots reorder rearrange earlier left'],
    ['swap-on', 'mod+shift+right', 'Change places with the clip after', 'swap exchange switch two shots reorder rearrange later right'],
    ['slip-back', ',', 'Slip one frame earlier in the source', 'slip left'],
    ['slip-on', '.', 'Slip one frame later in the source', 'slip right'],
    ['take-on', 'alt+down', 'Next take of the clip', 'version versions alternative audition take selector variant other generation switch swap'],
    ['take-back', 'alt+up', 'Previous take of the clip', 'version versions alternative audition take selector variant other generation switch swap before'],
    ['enable', 'shift+e', 'Turn clips on or off', 'enable disable hide show visibility'],
    ['mute', 'shift+m', 'Mute or unmute', 'silence sound off volume'],
    ['detach', '', 'Put the sound on its own track', 'detach extract unlink audio separate'],
    ['volume', '', 'Set the volume', 'gain level loud quiet decibel db type number'],
    ['louder', 'alt+=', 'Louder by 1 dB', 'too quiet volume turn up raise increase gain level sound voice music'],
    ['quieter', 'alt+-', 'Quieter by 1 dB', 'too loud volume turn down lower decrease gain level sound voice music'],
    ['speed', '', 'Set the speed', 'duration rate retime slow motion fast percent type number'],
    ['length', '', 'Set how long it lasts', 'duration change clip length seconds longer shorter type number photo title still each all'],
    ['group', 'mod+g', 'Group', 'together join move as one'],
    ['ungroup', 'mod+shift+g', 'Ungroup', 'separate release'],
    ['link', '', 'Link or unlink', 'join sync tie release picture and sound'],
    ['nest', 'alt+g', 'Nest', 'compound clip precompose nested sequence fold'],
  ]),
  ...table('edit', 'Again', ['timeline'], [
    ['again', 'shift+d f4', 'Do the last edit again', 'repeat same edit other clips copy step action batch'],
    ['macro-1', 'alt+1', 'Macro 1', 'automate batch action steps'],
    ['macro-2', 'alt+2', 'Macro 2', 'automate batch action steps'],
    ['macro-3', 'alt+3', 'Macro 3', 'automate batch action steps'],
    ['macro-4', 'alt+4', 'Macro 4', 'automate batch action steps'],
    ['macro-5', 'alt+5', 'Macro 5', 'automate batch action steps'],
    ['macro-6', 'alt+6', 'Macro 6', 'automate batch action steps'],
    ['macro-7', 'alt+7', 'Macro 7', 'automate batch action steps'],
    ['macro-8', 'alt+8', 'Macro 8', 'automate batch action steps'],
    ['macro-9', 'alt+9', 'Macro 9', 'automate batch action steps'],
  ]),
  ...table('edit', 'Tools', ['timeline'], [
    ['tool-select', 'v', 'Select: move and trim clips; Alt picks only the picture or the sound', 'pointer arrow selection tool normal linked unlink'],
    ['tool-blade', 'b', 'Blade: click to cut; Shift cuts every track, Alt only the sound', 'razor split cut tool'],
    ['tool-forward', 'a', 'Select forward: everything from here on', 'track select tool'],
    ['tool-roll', 'n', 'Roll: move a cut without changing the length; Alt moves only its picture or sound', 'rolling edit trim tool j cut l cut split edit'],
    ['tool-slip', 'y', 'Slip: show a different part of the shot', 'slip tool content'],
    ['tool-slide', 'u', 'Slide: move a clip between its neighbours', 'slide tool'],
    ['tool-stretch', 'r', 'Stretch: drag an end to change the speed', 'rate stretch retime speed tool slow fast'],
    ['snapping', 'shift+s', 'Snapping on or off', 'snap magnet align'],
    ['ripple', 'q', 'Later clips follow when trimming, on or off', 'ripple edit trim mode'],
    ['closed-up', 'p', 'Main track without gaps, on or off', 'magnetic main track magnet storyline close gaps position'],
  ]),
  ...table('edit', 'Marks', BOTH, [
    ['marker', 'm', 'Add a marker; again to name it', 'note flag chapter cue', { places: ['timeline'] }],
    ['note', 'shift+n', 'Write a note', 'comment feedback annotation remark change request', { places: ['timeline'] }],
    ['mark-in', 'i', 'Set the in point', 'start range mark in'],
    ['mark-out', 'o', 'Set the out point', 'end range mark out'],
    ['mark-clip', 'x', 'Mark the clip', 'in and out range selection', { places: ['timeline'] }],
    ['mark-clear', 'shift+x', 'Clear in and out', 'remove range marks'],
    ['go-in', 'shift+i', 'Go to the in point', 'jump mark in'],
    ['go-out', 'shift+o', 'Go to the out point', 'jump mark out'],
  ]),
  ...table('edit', 'View', ['timeline'], [
    ['zoom-in', '= + mod+=', 'Zoom in', 'timeline larger closer'],
    ['zoom-out', '- mod+-', 'Zoom out', 'timeline smaller further'],
    ['zoom-fit', 'shift+z', 'Fit everything', 'zoom to whole timeline sequence window'],
    ['safe-zones', 'g', 'Safe zones on or off', 'title safe margins app buttons overlay'],
    ['guides', "'", 'Centre guides on or off', 'center grid cross lines'],
    ['near', 'z', 'Look closer at the picture, dot for dot; again for all of it', 'zoom preview monitor viewer 100% actual real size pixels magnify enlarge magnifier loupe detail sharp'],
    ['nearer', '', 'Closer to the picture', 'zoom in on the picture preview monitor viewer magnify enlarge larger'],
    ['farther', '', 'Further from the picture', 'zoom out preview monitor viewer smaller handles outside'],
    ['still', 'shift+h', 'Save this frame as a picture', 'still grab frame keep reference gallery screenshot snapshot png export'],
    ['compare', 'h', 'Lay a still over the picture, or take it away', 'compare reference still gallery wipe split screen line before after comparison view'],
  ]),
  ...table('edit', 'Layouts', ['timeline'], [
    ['layout-cut', 'alt+shift+1', 'Layout for cutting', 'workspace arrange panels windows editing assembly page'],
    ['layout-words', 'alt+shift+2', 'Layout for words and captions', 'workspace arrange panels transcript text page'],
    ['layout-colour', 'alt+shift+3', 'Layout for colour', 'workspace arrange panels color grading scopes page'],
    ['layout-sound', 'alt+shift+4', 'Layout for sound', 'workspace arrange panels audio mixer mixing fairlight page'],
    ['layout-review', 'alt+shift+5', 'Layout for review', 'workspace arrange panels notes comments large picture watch page'],
    ['layout-own-1', 'alt+shift+6', 'Your own layout 1', 'workspace arrange panels custom saved'],
    ['layout-own-2', 'alt+shift+7', 'Your own layout 2', 'workspace arrange panels custom saved'],
    ['layout-own-3', 'alt+shift+8', 'Your own layout 3', 'workspace arrange panels custom saved'],
    ['layout-own-4', 'alt+shift+9', 'Your own layout 4', 'workspace arrange panels custom saved'],
  ]),
  ...table('viewer', 'Source viewer', ['viewer'], [
    ['insert', ',', 'Insert at the playhead', 'ripple push'],
    ['overwrite', '.', 'Overwrite at the playhead', 'replace swap'],
    ['fit', '/', 'Fit to fill', 'four point edit speed gap'],
    ['top', '', 'Put on top at the playhead', 'connect overlay superimpose b-roll'],
    ['append', '', 'Add at the end', 'append'],
    ['subclip', 'mod+u', 'Save the marked part as a subclip', 'make subclip part name'],
  ]),
  ...table('library', 'Media library', ['library'], [
    ['move', 'up down left right', 'Move between files; with Shift, select on the way', 'arrows', fixed],
    ['add', 'enter', 'Add at the playhead, or open the folder', 'place insert', fixed],
    ['open', 'space', 'Open in the source viewer', 'preview watch', fixed],
    ['above', 'mod+up', 'Go to the folder above', 'parent bin', fixed],
    ['all', 'mod+a', 'Select every file here', '', fixed],
    ['rename', 'f2', 'Rename', 'name', fixed],
    ['remove', 'del', 'Delete files', 'remove', fixed],
  ]),
  ...table('transcript', 'Transcript', ['transcript'], [
    ['cut', 'del', 'Cut the selected words out of the video', 'delete remove', fixed],
    ['copy', 'mod+c', 'Copy the text', '', fixed],
    ['clear', 'esc', 'Select nothing', '', fixed],
  ]),
  ...table('copilot', 'Copilot', ['copilot'], [
    ['send', 'enter', 'Send', '', fixed],
    ['line', 'shift+enter', 'New line', '', fixed],
    ['again', 'up', 'Your last message again, in an empty field', 'history repeat', fixed],
    ['stop', 'esc', 'Stop the work', 'cancel', fixed],
  ]),
  ...table('moments', 'Clips studio: moments', ['moments'], [
    ['keep', 'k', 'Keep the moment', 'approve yes'],
    ['reject', 'x', 'Reject the moment', 'no remove'],
    ['previous', 'up', 'Previous moment', 'back'],
    ['next', 'down', 'Next moment', ''],
    ['back', 'left', 'One second back', ''],
    ['on', 'right', 'One second on', ''],
    ['start', 'i', 'Start at the voice', 'in point'],
    ['end', 'o', 'End at the voice', 'out point'],
    ['hear-end', 'e', 'Hear the end', 'last seconds'],
  ]),
  ...table('review', 'Clips studio: finished clips', ['review'], [
    ['previous', 'up', 'Previous clip', 'back'],
    ['next', 'down', 'Next clip', ''],
    ['edit', 'e', 'Open in the editor', 'timeline'],
  ]),
  ...table('hooks', 'Ads studio: hooks', ['hooks'], [
    ['previous', 'up', 'Previous hook', 'back'],
    ['next', 'down', 'Next hook', ''],
    ['pick', 't', 'Put it in the test, or take it out', 'choose pick tick'],
    ['remove', 'del', 'Delete the hook', 'remove'],
  ]),
  ...table('ads', 'Ads studio: ads', ['ads'], [
    ['edit', 'e', 'Open the ad in the editor', 'timeline'],
    ['remove', 'del', 'Remove the marked ads', 'delete'],
  ]),
  ...table('app', 'App', ['app'], [
    ['search', 'mod+k', 'Find anything the app can do', 'command palette search menu', { always: true }],
    ['wording', 'mod+shift+f', 'Find and replace in the whole project', 'search change text words title caption price name brand typo spelling wrong everywhere all videos ads versions rename rewrite at once', { always: true }],
    ['ask', 'mod+j', 'Ask the AI', 'copilot chat claude', { always: true }],
    ['speak', 'mod+shift+space', 'Speak to the AI, and again to send it', 'copilot voice microphone dictate talk command', { always: true }],
    ['undo', 'mod+z', 'Undo', 'back revert'],
    ['redo', 'mod+shift+z mod+y', 'Redo', 'again'],
    ['save', 'mod+s', 'Save now (it also saves by itself)', 'store autosave', { always: true }],
    ['export', 'mod+e', 'Export', 'render share deliver download publish save as finish mp4 mov gif prores hevc h264 h265 4k 1080p bitrate video file'],
    ['settings', 'mod+,', 'Settings', 'preferences options api keys'],
    ['keys', '?', 'All keys', 'keyboard shortcuts help hotkeys'],
    ['change-keys', 'mod+alt+k', 'Change the keys', 'keyboard shortcuts customise hotkeys premiere resolve final cut capcut'],
  ]),
];

const BY_ID: ReadonlyMap<string, KeyAction> = new Map(ACTIONS.map((a) => [a.id, a]));

export const actionOf = (id: string): KeyAction | undefined => BY_ID.get(id);

/** Whether a shortcut names an action of this table. Anything else is a combination that never changes, such as "enter". */
export const isAction = (shortcut: string): boolean => BY_ID.has(shortcut);
