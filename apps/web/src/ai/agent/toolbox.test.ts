/** What stands in front of Claude before anybody has said a word. */
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { searchable, toolbox } = await import('./toolbox');

const front = (kind: 'ad' | 'clip' | 'edit') => toolbox(kind).filter((t) => !('defer_loading' in t));

describe('the tools in front', () => {
  // Every request pays for them. When this fails, say something in fewer words, or let the tool be found by searching: more room is the last way out.
  it.each(['ad', 'clip', 'edit'] as const)('stay short in a project of the kind "%s"', (kind) => {
    expect(JSON.stringify(front(kind)).length).toBeLessThan(58_000);
  });

  it('offer the looks of a headline for all clips, and not a letter style that would cost more than the rest of the tool', () => {
    const settings = JSON.stringify(front('clip').find((t) => 'name' in t && t.name === 'set_clip_settings'));
    expect(settings).toContain('"headlineLook":{"type":"object","properties":{"look":');
    expect(settings).not.toContain('"lineHeight"');
    expect(searchable('clip')).toContain('hand_on_look');
  });
});

/** Like the search of the Claude API: it knows only exact words, in names, descriptions and inputs, and gives back the best five. */
function search(kind: 'ad' | 'clip' | 'edit') {
  const words = (text: string): string[] => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const tools = toolbox(kind).flatMap((t) => ('defer_loading' in t && 'input_schema' in t ? [t] : [])).map(({ name, description, input_schema }) => {
    const inputs = Object.entries((input_schema.properties ?? {}) as Record<string, { description?: string }>).flatMap(([key, value]) => [key, value.description ?? '']);
    return { name, words: words([name.replaceAll('_', ' '), name, description, ...inputs].join(' ')) };
  });
  const usual = tools.reduce((sum, t) => sum + t.words.length, 0) / tools.length;
  const worth = (word: string) => {
    const known = tools.filter((t) => t.words.includes(word)).length;
    return Math.log(1 + (tools.length - known + 0.5) / (known + 0.5));
  };
  return (wish: string): string[] => {
    const asked = [...new Set(words(wish))].map((word) => [word, worth(word)] as const);
    const score = (t: { words: string[] }) => asked.reduce((sum, [word, much]) => {
      const times = t.words.filter((w) => w === word).length;
      return sum + (much * times * 2.2) / (times + 1.2 * (0.25 + (0.75 * t.words.length) / usual));
    }, 0);
    return tools.map((t) => ({ name: t.name, score: score(t) })).filter((t) => t.score > 0).sort((a, b) => b.score - a.score).slice(0, 5).map((t) => t.name);
  };
}

describe('the other tools', () => {
  // A tool that is not found does not exist for Claude. When one of these fails, its description lacks the words people use.
  it('are found with the words people use', () => {
    const find = search('ad');
    const wishes = {
      'text hard to read contrast background': 'make_readable', 'lower music under voice ducking': 'balance_sound', 'loudness level normalize': 'balance_sound', 'replace shot swap b-roll': 'replace_media',
      'slow motion speed ramp': 'set_speed', 'reverse clip backwards': 'set_speed', 'speed up whole video': 'set_pace', 'freeze frame': 'freeze_frame', 'transition crossfade between clips': 'set_transition',
      'slow zoom animate position': 'set_keyframes', 'color grade warmer look': 'set_color', 'match colors between shots': 'match_color', 'copy effects to other clips': 'paste_attributes', 'film look grain': 'film_on',
      'blur face': 'hide_faces', 'track object follow text': 'follow_thing', 'stabilize shaky video': 'steady_shot', 'text behind person': 'put_text_behind', 'circle mask shape': 'draw_mask', 'before and after comparison': 'before_after',
      'highlight words in captions': 'pick_out_words', 'move captions higher': 'set_caption_style', 'fix typo caption word': 'fix_words', 'swear words beep': 'bleep_words', 'emoji captions': 'add_caption_emoji',
      'clean voice noise echo': 'studio_voice', 'cut on beat of music': 'snap_cuts_to_beat', 'music fit length of video': 'fit_music', 'stock footage video search': 'search_stock', 'separate audio from video': 'detach_audio',
      'sync external audio recording': 'line_up_recordings', 'switch cameras multicam speaker': 'cut_between_cameras', 'translate spanish version': 'translate_timeline', 'thumbnail cover image': 'set_cover', 'end card logo button': 'sign_off',
      'undo last change': 'take_back_changes', 'restore earlier version': 'get_versions', 'same edit on all ads': 'edit_sequences', 'apply change to other versions': 'update_versions', 'rebuild ads changed script': 'renew_ads',
      'rename timeline': 'set_sequence', 'change aspect ratio square': 'set_sequence', 'organize library folders': 'create_bin', 'duplicate footage library': 'find_doubles', 'download video from url': 'import_from_web', 'export srt subtitles file': 'export_video',
      'animate title word by word': 'set_motion', 'caption timing out of sync': 'set_word_times', 'change hook text': 'set_hook', 'remove object from video': 'remake_clip', 'dub german voice': 'translate_timeline', 'end screen save share prompt': 'set_ending',
      'import spreadsheet of results': 'read_ad_results', 'relink moved files': 'find_missing_files', 'reuse from other project': 'use_from_shelf', 'comment reply bubble': 'add_card', 'subscribe like button animation': 'add_sticker', 'lock track': 'set_track',
      'send to client for approval': 'make_page', 'record screen webcam': 'open_recorder', 'change voice of recording': 'remake_clip', 'photoshop layers': 'place_layers', 'speaker names': 'add_name_labels', 'nested sequence compound clip': 'nest_clips',
      'how to do it myself where is the button menu key': 'where_is', 'podcast episode mp3 file': 'export_video', 'podcast show name cover': 'set_brand', 'podcast episode number': 'set_sequence', 'change price in all videos everywhere': 'replace_words', 'leave dramatic pause silence alone': 'keep_pauses',
      'same end card in every video': 'share_end_card', 'bigger logo at the end of all ads': 'share_end_card', 'outro one second longer in all versions': 'share_end_card',
    };
    expect(Object.entries(wishes).filter(([wish, tool]) => !find(wish).includes(tool)).map(([wish, tool]) => `${wish}: not ${tool}, but ${find(wish).join(', ')}`)).toEqual([]);
  });
});
