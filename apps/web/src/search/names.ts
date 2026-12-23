/** What ready-made things are called elsewhere, by the id of their entry. Their own lists have one name for each. */
export const ALSO: Readonly<Partial<Record<string, string>>> = {
  'effect.grain': 'vintage', 'effect.old-film': 'vintage', 'effect.vhs': 'vintage', 'effect.mono': 'grayscale greyscale monochrome', 'effect.rgb-split': 'chromatic aberration', 'effect.sharpen': 'sharpness', 'effect.denoise': 'noise reduction denoise grainy iso', 'effect.skin': 'beauty retouch blemish face pimples smooth', 'effect.lens': 'lens correction distortion fisheye barrel gopro wide angle', 'effect.letterbox': 'widescreen cinematic',
  'look.faded': 'vintage retro', 'look.noir': 'grayscale greyscale monochrome', 'look.cool-tech': 'cold blue', 'look.golden': 'warm', 'look.teal-orange': 'movie',
  'title.quote': 'quote review', 'title.lower-third': 'name tag', 'title.price': 'sale discount',
  'element.rect': 'rectangle square', 'element.ellipse': 'oval dot', 'element.line': 'divider',
};
