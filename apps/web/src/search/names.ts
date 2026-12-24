/** What ready-made things are called elsewhere, by the id of their entry. Their own lists have one name for each. */
export const ALSO: Readonly<Partial<Record<string, string>>> = {
  'effect.grain': 'vintage', 'effect.old-film': 'vintage sepia', 'effect.vhs': 'vintage', 'effect.mono': 'grayscale greyscale monochrome', 'effect.rgb-split': 'chromatic aberration', 'effect.sharpen': 'sharpness blurry blurred soft out of focus unsharp crisp', 'effect.denoise': 'noise reduction denoise grainy iso', 'effect.skin': 'beauty retouch blemish face pimples smooth', 'effect.lens': 'lens correction distortion fisheye barrel gopro wide angle', 'effect.letterbox': 'widescreen cinematic',
  'effect.snow': 'christmas winter snowfall snowflakes weather', 'effect.rain': 'weather storm raindrops', 'effect.mist': 'fog haze smoke clouds weather', 'effect.confetti': 'party birthday celebration sale new year', 'effect.sparkle': 'glitter stars twinkle shine christmas magic', 'effect.lights': 'bokeh fairy lights christmas string lights blur', 'effect.embers': 'fire sparks ash campfire', 'effect.dust': 'particles motes floating film',
  'look.faded': 'vintage retro', 'look.noir': 'grayscale greyscale monochrome', 'look.cool-tech': 'cold blue', 'look.golden': 'warm', 'look.teal-orange': 'movie',
  'title.quote': 'quote review', 'title.lower-third': 'name tag', 'title.price': 'sale discount', 'title.button': 'call to action cta shop now',
  'motion.camera.push-in': 'zoom in slowly ken burns photo', 'motion.camera.pull-out': 'zoom out slowly ken burns photo', 'motion.camera.punch-in': 'zoom in quickly emphasis',
  'element.rect': 'rectangle square', 'element.ellipse': 'oval dot', 'element.line': 'divider',
};
