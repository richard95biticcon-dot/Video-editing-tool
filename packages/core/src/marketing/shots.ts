import type { ShotType } from './types';

/**
 * Prompts are written like a call sheet: subject, action, setting, light, lens, one camera move, then framing.
 * They never ask a model to draw words, invent a customer or fake a result. Words are added in the edit, and people
 * who vouch for a product have to be filmed.
 */
export const SHOTS: ShotType[] = [
  // Product
  {
    id: 'product-hero',
    name: 'Product hero',
    description: 'Product alone, label facing the lens, one slow move toward it.',
    prompt:
      '{product} standing alone on a surface that belongs in {setting}, seen from slightly below eye level. One soft key light from the left, a thin rim light behind, background falling into shadow. 50mm lens, shallow depth of field, label sharp and unchanged. The camera pushes in slowly and steadily. {mood} mood. Vertical framing with clear space for text above the product.',
    camera: 'slow push-in',
    seconds: [2, 4],
    stock: ['product on pedestal', 'minimal studio background', 'sunlit empty shelf', 'soft light backdrop'],
  },
  {
    id: 'macro-texture',
    name: 'Macro texture',
    description: 'Fill the frame with the surface, weave, foam or grain until it stops looking like a product.',
    prompt:
      'Extreme macro of the surface of {product}, every ridge and droplet visible, lit by a single hard light skimming from the side so the texture throws tiny shadows. 100mm macro lens, a razor-thin plane of focus drifting across the material, clean dark background. The camera slides sideways very slowly. {mood} mood. Vertical framing with clear space for text in the soft, out-of-focus upper half.',
    camera: 'slow macro slide, left to right',
    seconds: [1.5, 3],
    stock: ['macro texture', 'cream swatch close up', 'fabric macro', 'water droplets macro'],
  },
  {
    id: 'packaging-spin',
    name: 'Packaging spin',
    description: 'The pack turns once on the spot and stops with the front square to the lens.',
    prompt:
      '{product} rotating one full turn on a slow turntable and stopping with the front facing the lens. Plain paper backdrop in a color taken from the packaging, a large softbox on one side and a white card on the other. 85mm lens, whole pack sharp, label unchanged. Locked camera. {mood} mood. Vertical framing with clear space for text above the pack.',
    camera: 'locked tripod, product rotates',
    seconds: [2, 4],
    stock: ['rotating product', 'turntable product shot', 'packaging mockup', 'plain color backdrop'],
  },
  {
    id: 'flat-lay',
    name: 'Flat lay',
    description: 'Everything that matters laid out on one surface, shot from directly above.',
    prompt:
      'Top-down arrangement of {product} with the few objects it belongs with, on a plain surface from {setting}, evenly spaced with room to breathe. Soft daylight from one corner, gentle shadows, natural materials. 35mm lens directly overhead, everything sharp. One hand slides the last object into place. {mood} mood. Vertical framing with clear space for text in the top third.',
    camera: 'locked top-down',
    seconds: [2, 4],
    stock: ['flat lay table', 'top down desk', 'overhead kitchen counter', 'organized items from above'],
  },
  {
    id: 'object-drop',
    name: 'Object drop',
    description: 'The object falls into an empty frame, lands and settles.',
    prompt:
      '{product} dropping into an empty frame onto a plain surface, landing upright with a small bounce and settling dead center. Crisp hard light, the shadow meeting the object on impact, bold single-color background. 50mm lens, locked camera, the last bounce in slow motion. {mood} mood. Vertical framing with clear space for text in the empty upper half.',
    camera: 'locked tripod, object enters from above',
    seconds: [1, 2.5],
    stock: ['object falling slow motion', 'product drop', 'item landing on table', 'colorful studio background'],
  },
  {
    id: 'mechanism-xray',
    name: 'Mechanism cut-away',
    description: 'Cross-section or cut-away showing the one part that does the work.',
    prompt:
      'Clean cut-away view of {product} showing the single inner part that makes it work, the rest semi-transparent. Dark neutral background, soft cool edge light, precise and uncluttered, no labels or arrows. 85mm lens, slow orbit of about thirty degrees that ends on the working part. {mood} mood. Vertical framing with clear space for text above the object.',
    camera: 'slow thirty-degree orbit',
    seconds: [2.5, 5],
    stock: ['cross section object', 'cutaway animation', 'inside a machine', 'exploded view 3d'],
  },
  {
    id: 'offer-end-card',
    name: 'Offer end card',
    description: 'Product in the middle with clean space above it for the price and the ask.',
    prompt:
      '{product} resting in the center of the frame against a smooth single-color background, soft shadow beneath it, one highlight moving slowly across the surface. Bright studio light, 70mm lens, label sharp and unchanged, no lettering or buttons anywhere. The camera is nearly still. {mood} mood. Vertical framing with clear space for text directly above the product.',
    camera: 'nearly still, slow light sweep',
    seconds: [2, 4],
    stock: ['clean product background', 'solid color studio', 'soft shadow surface', 'light sweep background'],
  },

  // Product in use
  {
    id: 'hands-on-demo',
    name: 'Hands-on demo',
    description: 'Camera close over the hands while they do the job once, start to finish.',
    prompt:
      "Close-up of a pair of hands {action} with {product} in {setting}, one clear action from start to finish. Natural window light from the side, true colors, small imperfections left in. 35mm lens at arm's length, hands and product both in focus. Handheld with barely any movement. {mood} mood. Vertical framing with clear space for text above the hands.",
    camera: 'steady handheld close-up',
    seconds: [2, 6],
    stock: ['hands using product', 'hands close up kitchen', 'hands working table', 'cleaning close up'],
  },
  {
    id: 'pov',
    name: 'First-person POV',
    description: "Camera at eye height, the viewer's own hands in frame, no face.",
    prompt:
      'First-person view looking down at your own two hands {action} in {setting}, {product} coming into reach. Natural light, wide 18mm lens, ordinary sleeves at the wrists, a slight turn of the head as if glancing around. {mood} mood. Vertical framing with clear space for text in the upper third, away from the hands.',
    camera: 'first person, natural head movement',
    seconds: [2, 5],
    stock: ['pov hands', 'first person walking', 'pov cooking', 'pov opening door'],
  },
  {
    id: 'lifestyle-in-use',
    name: 'Lifestyle, in use',
    description: 'Someone using it in the middle of their day, not looking at the camera.',
    prompt:
      'One person, someone you would find among {audience}, using {product} in {setting}, {action}, absorbed and unaware of the camera. Late-afternoon light through a window, lived-in background, warm natural color. 35mm lens from across the room, a door frame soft in the foreground. The camera drifts slowly sideways. {mood} mood. Vertical framing with clear space for text above them.',
    camera: 'slow sideways drift',
    seconds: [2, 5],
    stock: ['person at home candid', 'morning routine', 'working from home', 'family kitchen candid'],
  },
  {
    id: 'pour-and-mix',
    name: 'Pour and mix',
    description: 'Liquid or powder going in, swirling and settling, seen from the side.',
    prompt:
      '{product} being poured into a clear glass in {setting}, the stream catching the light, colors swirling and then settling. Backlit by a window, 85mm lens level with the glass, tiny bubbles sharp. Slow motion, locked camera. {mood} mood. Vertical framing with clear space for text above the glass.',
    camera: 'locked, slow motion',
    seconds: [2, 4],
    stock: ['pouring liquid slow motion', 'mixing drink close up', 'coffee pour', 'powder dissolving in water'],
  },
  {
    id: 'ingredient-drop',
    name: 'Ingredient drop',
    description: 'One ingredient falls into liquid or a bowl in slow motion.',
    prompt:
      'The key ingredient of {product} falling into clear liquid in slow motion, the splash rising, tiny bubbles trailing. Bright clean backlight, pale background, 100mm macro lens level with the surface. Locked camera, high-frame-rate look. {mood} mood. Vertical framing with clear space for text in the empty space above the splash.',
    camera: 'locked, high-speed slow motion',
    seconds: [1.5, 3],
    stock: ['fruit splash water', 'ingredient falling slow motion', 'citrus drop', 'oil drop macro'],
  },
  {
    id: 'try-on',
    name: 'Try-on',
    description: 'The item goes on, one turn, one honest tug at the fit.',
    prompt:
      'One person, someone you would find among {audience}, putting on {product} in {setting}, adjusting it once and turning to check the back. Full-length view in soft daylight, true fabric color and drape, 35mm lens at waist height. The camera steps back slightly as they turn. {mood} mood. Vertical framing with clear space for text above the head.',
    camera: 'small step back as they turn',
    seconds: [2, 5],
    stock: ['trying on clothes', 'outfit mirror', 'putting on jacket', 'tying shoes'],
  },
  {
    id: 'asmr',
    name: 'Close sound',
    description: 'Lens and mic an inch from the click, peel, crunch or pour.',
    prompt:
      'Extreme close-up of one satisfying action with {product}: a lid clicking shut, a seal peeling or a surface giving way. Set in {setting}, soft directional light, 100mm macro lens, shallow focus on the point of contact. No faces, no music, crisp close sound. Locked camera. {mood} mood. Vertical framing with clear space for text in the blurred top half.',
    camera: 'locked macro',
    seconds: [1.5, 4],
    stock: ['asmr close up', 'peeling film', 'clicking lid', 'slicing close up'],
  },
  {
    id: 'unboxing',
    name: 'Unboxing',
    description: 'Overhead on a box as it opens and the product comes out in one go.',
    prompt:
      'Top-down view of two hands opening a plain shipping box on a table in {setting}, folding back paper and lifting out {product}. Soft daylight from a window on the left, creases in the paper visible. 35mm lens, the whole table in focus. Locked camera, all the movement comes from the hands. {mood} mood. Vertical framing with clear space for text at the top of the table.',
    camera: 'locked top-down',
    seconds: [3, 6],
    stock: ['opening package', 'unboxing hands', 'cutting tape on box', 'delivery box at door'],
  },

  // Problem, change and comparison
  {
    id: 'problem-scenario',
    name: 'Problem scenario',
    description: 'The moment it goes wrong, in the place it really goes wrong.',
    prompt:
      'One person, someone you would find among {audience}, {action} in {setting} at the exact moment it goes wrong, shoulders dropping. Flat, slightly cold daylight, lived-in mess, nothing styled. 28mm lens close enough to feel cramped. Handheld camera with a small reactive jolt. Believable frustration, nothing overacted. Vertical framing with clear space for text on the wall above.',
    camera: 'reactive handheld',
    seconds: [2, 4],
    stock: ['frustrated at home', 'spilled kitchen', 'messy desk', 'tired person evening'],
  },
  {
    id: 'before-state',
    name: 'Before state',
    description: 'The place or thing before anyone touches it. Mark the tripod, because the after shot needs the same spot.',
    prompt:
      '{setting} before anything has been done: cluttered, worn or unfinished, nobody in frame. Flat overcast light from one window, honest colors, dust and marks visible. 35mm lens at chest height, everything in focus. Locked tripod, no movement at all. {mood} mood. Vertical framing with clear space for text along the top.',
    camera: 'locked tripod',
    seconds: [1.5, 3],
    stock: ['messy room', 'dirty surface', 'cluttered garage', 'worn furniture'],
  },
  {
    id: 'after-state',
    name: 'After state',
    description: 'Same tripod marks, same lens and same hour as the before shot, with the job done.',
    prompt:
      'The same view of {setting} after the job is done with {product}: clear, finished and still lived-in. 35mm lens at chest height to match the before shot, light a touch warmer. Locked tripod, no movement except a curtain or steam. {mood} mood. Vertical framing with clear space for text along the top.',
    camera: 'locked tripod, matched to the before shot',
    seconds: [1.5, 4],
    stock: ['clean room', 'organized kitchen', 'tidy desk', 'restored furniture'],
  },
  {
    id: 'split-screen',
    name: 'Split-screen comparison',
    description: 'Two identical setups filmed from the same spot, one for each side.',
    prompt:
      'One half of a matched comparison: {product} at work, {action} in {setting}, centered on a plain surface with nothing else in frame. Even, neutral light from both sides so a second clip can match it exactly. 50mm lens, straight-on, locked tripod. {mood} mood. Vertical framing with clear space for text at the top for the label.',
    camera: 'locked tripod, straight-on',
    seconds: [2, 6],
    stock: ['side by side comparison', 'two identical objects', 'comparison test', 'neutral tabletop'],
  },
  {
    id: 'graveyard-shelf',
    name: 'Shelf of failures',
    description: 'A slow pass along everything they bought before, half used and dusty.',
    prompt:
      'A crowded shelf in {setting} holding half-used, unbranded bottles, boxes and gadgets, a little dusty, with one gap in the middle. Dim side light, 35mm lens close to the shelf. The camera slides along the row and settles on the gap. {mood} mood. Vertical framing with clear space for text on the wall above the shelf.',
    camera: 'slow slide along the shelf',
    seconds: [2, 4],
    stock: ['cluttered bathroom shelf', 'messy drawer', 'old bottles shelf', 'junk drawer'],
  },
  {
    id: 'stress-test',
    name: 'Stress test',
    description: 'The product facing something worse than normal use, filmed low and close.',
    prompt:
      '{product} standing alone on concrete while something heavy approaches from the side of the frame, seconds before contact. Hard midday sun, long shadow, grit on the ground. 24mm lens almost at ground level, slow motion at the moment of impact. Locked camera. {mood} mood. Vertical framing with clear space for text in the sky above.',
    camera: 'locked, near ground level',
    seconds: [2, 5],
    stock: ['durability test', 'car tire close up', 'hammer hitting', 'dropping object concrete'],
  },
  {
    id: 'timer-test',
    name: 'Timed test',
    description: 'A running timer and the job in the same frame, no cuts.',
    prompt:
      'A plain kitchen timer running in the foreground of {setting} while a pair of hands starts {action} with {product} behind it. Bright even light, 35mm lens, timer and hands both in focus. Locked camera, one continuous take. {mood} mood. Vertical framing with clear space for text in the top third.',
    camera: 'locked, one continuous take',
    seconds: [3, 10],
    stock: ['stopwatch close up', 'kitchen timer', 'countdown phone', 'racing the clock'],
  },
  {
    id: 'time-lapse',
    name: 'Time-lapse',
    description: 'One locked frame while hours or days go by.',
    prompt:
      'Time-lapse of {setting} from one fixed position, light sweeping across the wall from morning to evening while {product} stays in place and everything around it changes. Natural light only, 24mm lens, deep focus. Locked tripod. {mood} mood. Vertical framing with clear space for text along the top.',
    camera: 'locked tripod, time-lapse',
    seconds: [2, 5],
    stock: ['time lapse room light', 'time lapse street', 'day to night', 'plant growing time lapse'],
  },

  // People
  {
    id: 'talking-head',
    name: 'Talking head',
    description: "One person at eye level, lens at arm's length, already mid-sentence.",
    prompt:
      "One person, someone you would find among {audience}, talking straight to the lens in {setting}, caught mid-sentence with one hand moving. Soft window light on one side of the face, real skin texture, background slightly out of focus. 28mm phone-style lens at arm's length, eyes a third of the way down the frame. Handheld with natural sway. {mood} mood. Vertical framing with clear space for text above the head.",
    camera: "handheld at arm's length, slight sway",
    seconds: [2, 8],
    stock: ['talking to camera', 'vlogging at home', 'person explaining', 'selfie video'],
  },
  {
    id: 'car-talk',
    name: 'Car talk',
    description: 'Phone on the dash, parked car, seatbelt on, one person talking low.',
    prompt:
      "One person, someone you would find among {audience}, in the driver's seat of a parked car, seatbelt on, about to say something to a phone propped on the dashboard. Soft overcast light through the windshield, a quiet parking lot behind, 28mm lens. Locked camera with a faint vibration. Private, {mood} mood. Vertical framing with clear space for text above the head.",
    camera: 'locked on the dashboard',
    seconds: [2, 8],
    stock: ['talking in car', 'sitting in parked car', 'driver seat selfie', 'car interior rain'],
  },
  {
    id: 'mirror-selfie',
    name: 'Mirror selfie',
    description: 'Phone in hand, hallway or bathroom mirror, the routine already under way.',
    prompt:
      'One person, someone you would find among {audience}, filming themselves in a mirror in {setting}, phone at chest height, {product} in the other hand. Ordinary overhead bulb mixed with window light, a few marks on the mirror, 26mm phone look. Small natural sway. {mood} mood. Vertical framing with clear space for text in the mirror above the head.',
    camera: 'handheld reflection, natural sway',
    seconds: [2, 6],
    stock: ['mirror selfie', 'getting ready bathroom', 'outfit check mirror', 'morning mirror'],
  },
  {
    id: 'walk-and-talk',
    name: 'Walk and talk',
    description: 'Speaker walking toward the lens while the camera backs up at the same pace.',
    prompt:
      'One person, someone you would find among {audience}, walking toward the camera through {setting}, talking with one hand, coat moving. Open shade, 28mm lens, the background sliding past in soft focus. The camera moves backward at walking pace, steady but not perfect. {mood} mood. Vertical framing with clear space for text above the head.',
    camera: 'backward tracking at walking pace',
    seconds: [3, 8],
    stock: ['walking and talking', 'walking city street', 'person walking toward camera', 'office hallway walk'],
  },
  {
    id: 'reaction',
    name: 'Reaction',
    description: 'Tight on the face for the half second when the result lands.',
    prompt:
      'Tight close-up of the face of one person, someone you would find among {audience}, in {setting}, looking just past the lens as something works better than expected: eyebrows lift, a short laugh escapes. Warm side light, real skin, 50mm lens, soft background. The camera pushes in very slightly. {mood} mood. Vertical framing with clear space for text above the face.',
    camera: 'very slight push-in',
    seconds: [1, 3],
    stock: ['surprised reaction', 'laughing close up', 'impressed face', 'skeptical look'],
  },
  {
    id: 'street-interview',
    name: 'Street interview',
    description: 'A handheld mic pushed toward a stranger, street behind. Film real people for the answers.',
    prompt:
      'A busy sidewalk in daylight, a handheld foam microphone reaching into frame toward a passer-by who is thinking and has not answered yet. Bright overcast light, pedestrians blurred behind, 35mm lens at chest distance. Handheld with small corrections. {mood} mood. Vertical framing with clear space for text above the head.',
    camera: 'handheld with small corrections',
    seconds: [2, 6],
    stock: ['street interview microphone', 'city sidewalk crowd', 'handheld mic', 'people walking downtown'],
  },
  {
    id: 'customer-testimonial',
    name: 'Customer testimonial',
    description: 'A real customer at home, eye level, answering someone off camera. Film this one, never generate it.',
    prompt:
      'A quiet cutaway to sit between lines of a real customer interview: {product} in its everyday place in {setting}, a mug and keys beside it, nobody in frame. Soft daylight, 50mm lens, shallow focus. Very slow push-in. {mood} mood. Vertical framing with clear space for text above the product.',
    camera: 'very slow push-in',
    seconds: [3, 8],
    stock: ['living room detail', 'kitchen counter morning', 'cozy home interior', 'keys on table'],
  },
  {
    id: 'expert-at-work',
    name: 'Expert at work',
    description: 'Skilled hands doing the job properly, face optional. Film the real professional if they are vouching for it.',
    prompt:
      'Close-up of experienced hands {action} with practiced ease in {setting}, worn tools laid out in order. Directional work light, 50mm lens, detail in the skin and the material. Slow, steady push-in. No face, no badge, no logo. {mood} mood. Vertical framing with clear space for text above the hands.',
    camera: 'slow, steady push-in',
    seconds: [2, 5],
    stock: ['craftsman hands', 'chef knife skills', 'mechanic working', 'barista close up'],
  },
  {
    id: 'two-character-skit',
    name: 'Two-character skit',
    description: 'One actor, two costumes, two angles, cutting on the end of each line.',
    prompt:
      'One side of a two-person conversation in {setting}: one person, someone you would find among {audience}, in a bathrobe, arms folded, looking doubtfully at someone just off camera. Flat indoor light, 35mm lens at eye level, slightly off-center so the reverse shot matches. Locked camera. {mood} mood. Vertical framing with clear space for text above the head.',
    camera: 'locked, shot and reverse shot',
    seconds: [1.5, 4],
    stock: ['couple talking kitchen', 'friends arguing funny', 'doubtful look', 'roommates apartment'],
  },

  // Screens, documents and words
  {
    id: 'screen-recording',
    name: 'Screen recording',
    description: 'A phone or laptop filling the frame, one task, cursor or thumb visible.',
    prompt:
      'Close-up of a hand holding a phone in {setting}, the thumb tapping once, the screen a soft blank glow so the real recording of {product} can be placed on it. Evening light, gentle reflections on the glass, 50mm lens, focus on the screen. The camera eases in slowly. {mood} mood. Vertical framing with clear space for text above the phone.',
    camera: 'slow ease-in on the screen',
    seconds: [2, 8],
    stock: ['hand holding phone blank screen', 'typing on laptop', 'phone green screen', 'scrolling phone'],
  },
  {
    id: 'review-scroll',
    name: 'Review scroll',
    description: 'A thumb flicks through real reviews and stops on one line.',
    prompt:
      'Over-the-shoulder close-up of a thumb scrolling fast on a phone and stopping suddenly, the screen a soft blank glow so real reviews of {product} can be placed on it. On a couch at home, evening lamp light, 50mm lens, shallow focus. The camera eases in as the thumb stops. {mood} mood. Vertical framing with clear space for text above the phone.',
    camera: 'ease-in as the scroll stops',
    seconds: [2, 4],
    stock: ['scrolling phone close up', 'reading phone couch', 'thumb scrolling', 'online shopping phone'],
  },
  {
    id: 'comment-reply',
    name: 'Comment reply',
    description: 'Someone reads a comment, looks up and starts doing the thing.',
    prompt:
      'One person, someone you would find among {audience}, looking down at a phone in {setting}, raising one eyebrow, then reaching for {product} to prove a point. Natural daylight, 28mm phone-style lens at chest distance, slightly messy background. Handheld. {mood} mood. Vertical framing with clear space for text in the upper left, where the comment sits.',
    camera: 'handheld, small reframe as they move',
    seconds: [2, 5],
    stock: ['reading phone reaction', 'looking up from phone', 'person grabbing item', 'casual home video'],
  },
  {
    id: 'green-screen',
    name: 'Green screen',
    description: 'Speaker in a lower corner, the document, listing or article filling the frame behind.',
    prompt:
      'One person, someone you would find among {audience}, in front of an evenly lit plain green backdrop, turning to point at something over their shoulder and then back to the lens. Soft frontal light, no green spill on the edges, chest-up, 35mm lens. Locked camera. {mood} mood. Vertical framing with clear space for text and a screenshot in the upper two thirds.',
    camera: 'locked, chest-up',
    seconds: [2, 8],
    stock: ['green screen person', 'person pointing up', 'presenter chroma key', 'pointing over shoulder'],
  },
  {
    id: 'receipt-closeup',
    name: 'Receipt close-up',
    description: 'A finger moves down a real receipt, tag or statement to one number.',
    prompt:
      'Macro view of a long paper receipt on a table in {setting}, a fingertip sliding down to the last line and stopping. Hard window light shows the curl of the paper, 60mm lens, shallow focus under the finger, printing kept too soft to read. The camera tilts down with the finger. {mood} mood. Vertical framing with clear space for text above the receipt.',
    camera: 'tilt down, following the finger',
    seconds: [1.5, 4],
    stock: ['receipt close up', 'calculator bills', 'price tag', 'paying bills table'],
  },
  {
    id: 'results-graph',
    name: 'Results graph',
    description: 'One line or two bars showing one real figure, drawn by hand or built in the editor.',
    prompt:
      'A hand drawing one simple line across plain paper on a wooden desk, pressing harder at the end. Warm desk light from one side, 50mm lens slightly above the page. No numbers or words on the page. The camera follows the tip of the pen. {mood} mood. Vertical framing with clear space for text above the paper.',
    camera: 'follow the pen tip',
    seconds: [2, 4],
    stock: ['drawing graph paper', 'hand drawing line', 'chart animation', 'notebook and pen'],
  },
  {
    id: 'whiteboard',
    name: 'Whiteboard',
    description: 'Marker in hand, one idea, one drawing, finished inside the shot.',
    prompt:
      'A hand with a thick black marker drawing one simple shape on a clean whiteboard in a plain bright room, then circling it. Even daylight, faint smudges on the board, 35mm lens at shoulder height, no lettering. The camera pushes in slowly toward the circle. {mood} mood. Vertical framing with clear space for text on the upper half of the board.',
    camera: 'slow push-in toward the drawing',
    seconds: [3, 7],
    stock: ['drawing on whiteboard', 'marker close up', 'teacher whiteboard', 'sketching diagram'],
  },
  {
    id: 'text-card',
    name: 'Text card',
    description: 'One still, quiet background that words can sit on.',
    prompt:
      'A plain, slightly textured surface from {setting}, such as paper, plaster or linen, with soft window light and the shadow of a plant moving gently. Nothing else in frame, no lettering. 50mm lens, straight-on, locked camera. {mood} mood. Vertical framing with clear space for text across the whole center.',
    camera: 'locked, straight-on',
    seconds: [1.5, 5],
    stock: ['paper texture background', 'plant shadow wall', 'plaster wall light', 'blurred neutral background'],
  },
  {
    id: 'archive-photo',
    name: 'Archive photo',
    description: 'A real old photo, email or sketch, held in the hand or moved across slowly.',
    prompt:
      'An old printed photograph on a wooden table in {setting}, corners worn, a hand sliding it into the light, the picture itself left soft and unreadable so the real one can be placed on it. Warm lamp light, 60mm lens. Slow push-in. {mood} mood. Vertical framing with clear space for text above the photo.',
    camera: 'slow push-in',
    seconds: [2, 4],
    stock: ['old photographs table', 'vintage photo hand', 'family album', 'old letters'],
  },

  // Where it comes from
  {
    id: 'founder-workspace',
    name: 'Founder workspace',
    description: 'The real desk, garage or kitchen where it gets made, with someone working.',
    prompt:
      'A small working space that looks used: sample parts, tape, sketches and early versions of {product} on a workbench, a pair of hands adjusting one of them. Daylight mixed with a desk lamp, dust in the light, 35mm lens. The camera pushes slowly past objects in the foreground. {mood} mood. Vertical framing with clear space for text on the wall above the bench.',
    camera: 'slow push past the foreground',
    seconds: [2, 5],
    stock: ['small workshop', 'garage startup', 'designer desk prototypes', 'sewing workshop'],
  },
  {
    id: 'factory-line',
    name: 'Factory line',
    description: 'One repeating step on the line, held long enough to become hypnotic.',
    prompt:
      'One repeating step in the making of {product} on a clean production line, units passing in steady rhythm, a gloved hand checking one. Cool overhead light with warm highlights on metal, 50mm lens, focus on the nearest unit. The camera tracks slowly alongside the belt. {mood} mood. Vertical framing with clear space for text above the line.',
    camera: 'slow tracking alongside the belt',
    seconds: [2, 5],
    stock: ['production line', 'factory conveyor', 'quality control gloves', 'bottling plant'],
  },
  {
    id: 'order-packing',
    name: 'Order packing',
    description: 'Boxes filled, taped and stacked at working speed.',
    prompt:
      'Hands packing {product} into a shipping box at a busy packing bench, tape pulled and pressed down in one move, finished boxes stacking up behind. Bright practical lights, 35mm lens just above the bench. Handheld, keeping up with the hands. {mood} mood. Vertical framing with clear space for text above the stack.',
    camera: 'handheld, following the hands',
    seconds: [2, 5],
    stock: ['packing orders', 'taping box', 'small business shipping', 'warehouse boxes'],
  },

  // Talk, stage and joins
  {
    id: 'podcast-close-up',
    name: 'Podcast close-up',
    description: 'Single speaker, chin to hairline, microphone at the edge of the frame.',
    prompt:
      'Close-up of one speaker behind a microphone in a quiet studio, leaning in, eyes on someone just off camera. Soft key light from the side, dark warm background, 85mm lens, eyes sharp and a third of the way down the frame. Locked camera. {mood} mood. Vertical framing with clear space for text above the head.',
    camera: 'locked close-up, punch in on the key word',
    seconds: [2, 10],
    stock: ['podcast microphone close up', 'person speaking into mic', 'podcast studio', 'interview close up'],
  },
  {
    id: 'podcast-two-shot',
    name: 'Podcast two-shot',
    description: "Both speakers in one frame, so the listener's face is part of the story.",
    prompt:
      'Two people facing each other across a small table with microphones on arms, one listening while the other is about to speak. Low warm lamps, dark background, 35mm lens at seated eye level, both faces sharp. Locked camera with a barely visible drift. {mood} mood. Vertical framing with clear space for text above them.',
    camera: 'locked two-shot, barely visible drift',
    seconds: [1.5, 6],
    stock: ['podcast two people', 'interview table', 'conversation studio', 'hosts talking microphones'],
  },
  {
    id: 'stage-clip',
    name: 'Stage clip',
    description: 'Speaker on stage seen from the audience, heads in the foreground, one gesture.',
    prompt:
      'A speaker on a dim stage seen from the audience, one hand raised mid-point, silhouettes of heads in the foreground. A single warm spotlight with haze in the air, 135mm lens, background falling to black. Very slight push-in. {mood} mood. Vertical framing with clear space for text in the dark above the speaker.',
    camera: 'very slight push-in',
    seconds: [2, 8],
    stock: ['conference speaker', 'keynote stage', 'audience silhouettes', 'spotlight speaker'],
  },
  {
    id: 'match-cut',
    name: 'Match cut',
    description: 'The same object, size and position in two places, joined on the movement.',
    prompt:
      '{product} moving left to right across the center of the frame in {setting}, leaving at the same spot where the next shot will pick it up. Clean background, crisp daylight, 35mm lens, motion blur only at the edges. Locked camera, constant speed. {mood} mood. Vertical framing with clear space for text at the top.',
    camera: 'locked, constant subject speed',
    seconds: [0.8, 2],
    stock: ['door opening transition', 'spin transition', 'person turning around', 'hand covering lens'],
  },
  {
    id: 'place-wide',
    name: 'Wide of the place',
    description: 'One wide view of where this happens, to ground the close shots around it.',
    prompt:
      'Wide establishing view of {setting} at the time of day this happens, one small sign of life such as a light coming on or a door closing. Natural light, 24mm lens at standing height, deep focus. The camera glides forward slowly. {mood} mood. Vertical framing with clear space for text in the upper third.',
    camera: 'slow forward glide',
    seconds: [1.5, 3],
    stock: ['apartment kitchen wide', 'quiet street morning', 'gym interior', 'office early morning'],
  },
];
