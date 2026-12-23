# 03 - Vendor API contracts (for plain-`fetch` TypeScript adapters)

Read date for every source below: **2026-12-22**. Nothing here was live-tested: no API key, and most vendor hosts are blocked from this container.

**How to read this file**

- **[A]** = taken from official code I read directly: the vendor's own SDK, CLI, OpenAPI spec or GitHub repo. The strongest evidence available here, though still not live-tested.
- **[B]** = taken from a WebSearch extract of the vendor's own page. I could not open the page itself. Good for dates and prices; re-check before you rely on an exact number.
- **INFERRED** = my deduction. **UNCONFIRMED** / **CONFLICT** = sources are silent or disagree.
- JSON examples have illustrative values; the keys are real. The main request bodies for OpenAI, Gemini and HeyGen were validated against the vendors' published schemas; unknown field names are rejected by that check. ElevenLabs, Hedra and Sync field names were compared by hand with their SDK source. The two TypeScript helpers were run and tested.

**Hosts blocked in this container** (allow them in the session's network settings to read the docs or test live): `elevenlabs.io`, `api.elevenlabs.io`, `ai.google.dev`, `aistudio.google.com`, `www.pexels.com`, `pixabay.com`, `docs.heygen.com`, `developers.heygen.com`. Not tried: `api.openai.com`, `generativelanguage.googleapis.com`, `api.pexels.com`, `api.heygen.com`, `api.hedra.com`, `api.sync.so`. Generated files also come from separate CDN and storage hosts.

## 0. Summary

### 0.1 What changed that most tutorials get wrong

| Common assumption | Reality on 2026-12-22 | Evidence |
|---|---|---|
| Use Sora for video | Sora API **shut down 2026-09-24**, no replacement | [A] OpenAI spec |
| Use OpenAI for voiceover | **Every** `/v1/audio/speech` model stops **2027-01-06** | [A] OpenAI spec |
| Use Whisper for word timings | `whisper-1` stops **2027-02-26** and no OpenAI successor returns word timings | [A] OpenAI spec |
| `gpt-image-1`, DALL-E 3 | Shut down 2026-10-23 and 2026-05-12 | [A] OpenAI spec |
| Use Veo or Imagen with a Gemini API key | Both are **gone from the Gemini API**. Use `gemini-omni-1.2-flash` and `gemini-nano-banana-3`, or reach Veo 3.1 through Hedra or ElevenLabs Flows | [A] Google cookbook and skills repo. Veo's exact date, 2026-10-22, is [B] |
| Read `output_video` / `output_image` from Gemini | The SDK computes those from `steps[]`. Read `steps[]` yourself | [A] Google SDK source |
| Gemini TTS returns raw PCM you must wrap | It now returns a finished WAV by default | [A] Google skills repo |
| Gemini TTS stays cheap | Its price doubles 2027-01-01 | [B] |
| Call HeyGen `/v2/video/generate` | v1/v2 are deprecated and v3 has different paths and bodies. Support ended **2026-10-31** | [A] deprecated: HeyGen skills repo. The date is [B], from the help centre. Whether the old URLs still answer was not tested |

### 0.2 Suggested vendor per capability (my recommendation, for the coordinator to accept or change)

| Capability | First choice | Why | Second |
|---|---|---|---|
| Voiceover with caption timings | ElevenLabs `/with-timestamps` | audio and timings in one call | HeyGen `/v3/voices/speech` (returns words directly) |
| Captions from real footage | ElevenLabs `scribe_v3` | words, speakers, SRT, 5 GB files, same key as the voiceover | `gemini-transcribe-1` (about the same price, has a free tier) |
| Product images, transparent cut-outs, composites | `gpt-image-2.6-flare` or `gemini-nano-banana-3` | both have real alpha | each other |
| AI B-roll | `gemini-omni-1.2-flash` | about $0.07/s at 720p, 9:16, first/last frame and product references | Hedra (`veo-31`, `kling-v4`, `seedance-25`) |
| Talking avatar | HeyGen v3 | stock avatars and voices, and a batch call for up to 100 hook variations | Hedra `hedra-avatar` (from one photo) |
| Lipsync onto footage | HeyGen `/v3/lipsyncs` | same key as the avatars and the lowest price here: $0.81-1.50 per minute | ElevenLabs `/v1/lipsync` ($3.30/min), Sync `sync-3` (a specialist, about $6.40-8/min). I could not compare quality |
| Video background removal | Hedra `veed-video-background-removal` | known price (about $1.35/min at 30 fps), WebM alpha, max 120 s | HeyGen `/v3/background-removals` |
| Music, sound effects, noise removal | ElevenLabs | one key | Lyria for music |
| Stock | Pexels | portrait filter, no key in the URL | Pixabay |

If only one extra adapter can be added tonight, make it **Hedra**: one submit/poll shape, over 100 models, JSON Schema per model for the form, and an exact price before running.

### 0.3 Cheat sheet

| | Auth | Create returns | Poll | Success / failure words | Durations |
|---|---|---|---|---|---|
| ElevenLabs TTS | `xi-api-key: K` | JSON + base64 (`/with-timestamps`), otherwise raw bytes | none | HTTP status | seconds |
| ElevenLabs Flows / Lipsync | `xi-api-key: K` | `{id}` / `{lipsync_id}` | `GET /v1/flows/video/{id}`, `/v1/lipsync/{id}` | `completed` / `failed`, `rejected` | `duration_secs` (number) |
| OpenAI images | `Authorization: Bearer K` | JSON + base64 | none | HTTP status | n/a |
| Gemini | `x-goog-api-key: K` | interaction | `GET /v1beta/interactions/{id}` | `completed` / `failed`, `cancelled`, `incomplete`, `budget_exceeded` | string `"6s"` |
| HeyGen | `x-api-key: K` | `data.video_id` | `GET /v3/videos/{id}` | `completed` / `failed` | seconds |
| Hedra | `Authorization: Bearer ID:SECRET` | `job_id` | `GET /v3/jobs/{id}/status`, then `/v3/jobs/{id}` | `COMPLETED` / `FAILED` | **milliseconds** |
| Sync | `x-api-key: K` | `id` | `GET /v2/generate/{id}` | `COMPLETED` / `FAILED`, `REJECTED`, `NO_OP` | seconds |
| Pexels | `Authorization: K` (**no Bearer**) | JSON | none | HTTP status | seconds |
| Pixabay | `?key=K` | JSON | none | HTTP status | seconds |


---

## 1. ElevenLabs

- Base: `https://api.elevenlabs.io` (US-only: `https://api.us.elevenlabs.io`; residency: `https://api.eu.residency.elevenlabs.io`, `api.in.residency...`, `api.sg.residency...`)
- Auth header: `xi-api-key: <key>`
- Primary sources [A]: npm `@elevenlabs/elevenlabs-js` 2.86.0 (published 2026-12-22), PyPI `elevenlabs` 2.86.0, `https://github.com/elevenlabs/elevenlabs-js` (reference and wire tests), `https://github.com/elevenlabs/skills` (commit 2026-12-15). Doc-site facts [B] are WebSearch extracts of `https://elevenlabs.io/docs/...` and `https://elevenlabs.io/pricing/api`.

### 1.1 List voices

`GET https://api.elevenlabs.io/v2/voices?page_size=100&sort=name&sort_direction=asc`

Headers: `xi-api-key`

Query (all optional): `next_page_token`, `page_size` (default 10, max 100), `search`, `sort` (`created_at_unix`|`name`), `sort_direction` (`asc`|`desc`), `voice_type` (`personal`|`community`|`default`|`workspace`|`non-default`|`non-community`|`saved`), `category` (`premade`|`cloned`|`generated`|`professional`), `gender`, `age`, `language`, `accent`, `use_cases`, `collection_id`, `voice_ids` (max 100), `include_total_count`.

```json
{
  "voices": [
    {
      "voice_id": "JBFqnCBsd6RMkjVDRZzb",
      "name": "George",
      "category": "premade",
      "labels": { "accent": "british", "gender": "male" },
      "description": "...",
      "preview_url": "https://...mp3",
      "available_for_tiers": [],
      "high_quality_base_model_ids": ["eleven_multilingual_v2"],
      "verified_languages": [{ "language": "en", "model_id": "...", "accent": "...", "locale": "en-GB", "preview_url": "..." }],
      "settings": null
    }
  ],
  "has_more": false,
  "total_count": 1,
  "next_page_token": null
}
```

- Page with `next_page_token` until `has_more` is false. `category` in responses can also be `famous` or `high_quality`.
- `GET /v1/voices` still exists and returns `{ "voices": [...] }`, but the SDK docs say it "Stops working once the user's workspace exceeds 500 voices". Use v2.
- One voice: `GET /v1/voices/{voice_id}`.
- Usable default ids (official skills repo): `JBFqnCBsd6RMkjVDRZzb` George, `EXAVITQu4vr4xnSDxMaL` Sarah, `onwK4e9ZLuTAKqWW03F9` Daniel. Older defaults (Rachel, Josh, Charlotte and similar) are retired: do not hard-code them.
- Free plans cannot use Voice Library voices through the API: HTTP 402, code `paid_plan_required`.

### 1.2 Text-to-speech with character timestamps (the main voiceover call)

`POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps?output_format=mp3_44100_128`

Headers: `xi-api-key`, `Content-Type: application/json`

```json
{
  "text": "Hello",
  "model_id": "eleven_multilingual_v2",
  "voice_settings": { "stability": 0.5, "similarity_boost": 0.75, "style": 0, "speed": 1.0, "use_speaker_boost": true }
}
```

Response 200, `application/json` (shape is from the official SDK wire test):

```json
{
  "audio_base64": "<base64 of the audio file in output_format>",
  "alignment": {
    "characters": ["H", "e", "l", "l", "o"],
    "character_start_times_seconds": [0, 0.1, 0.2, 0.3, 0.4],
    "character_end_times_seconds": [0.1, 0.2, 0.3, 0.4, 0.5]
  },
  "normalized_alignment": {
    "characters": ["H", "e", "l", "l", "o"],
    "character_start_times_seconds": [0, 0.1, 0.2, 0.3, 0.4],
    "character_end_times_seconds": [0.1, 0.2, 0.3, 0.4, 0.5]
  }
}
```

- The wire key is `audio_base64`. The JS SDK renames it `audioBase64`; do not copy SDK casing into a `fetch` adapter.
- `alignment` = the text you sent. `normalized_alignment` = text after number/date expansion ("$20" becomes "twenty dollars"). Use `alignment` for captions. Both can be missing or null.

Other body fields: `language_code` (ISO 639-1; not accepted by `eleven_multilingual_v2`), `seed` (0..4294967295), `previous_text`, `next_text`, `previous_request_ids` (max 3), `next_request_ids` (max 3), `pronunciation_dictionary_locators` (max 3), `apply_text_normalization` (`auto`|`on`|`off`), `apply_language_text_normalization` (Japanese), `audio_effects`.
`voice_settings` ranges: `stability` 0-1 (default 0.5), `similarity_boost` 0-1 (0.75), `style` 0-1 (0), `speed` 0.25-4.0 on the REST API (1.0; the official migration guide only carries over 0.7-1.2, so clamp the UI to that), `use_speaker_boost` (true). **`eleven_v4` honours only `stability` and `similarity_boost`**: no `style`, no `speed`. A speed control in the UI must therefore switch the model to `eleven_multilingual_v2`/v3 or time-stretch locally.
Other query params: `enable_logging`, `optimize_streaming_latency` (0-4).
Response headers: `request-id` (feed into `previous_request_ids` to keep prosody across chunks), `x-character-count` (billed characters).

**`output_format` values:**
`mp3_22050_32`, `mp3_24000_48`, `mp3_44100_32`, `mp3_44100_64`, `mp3_44100_96`, `mp3_44100_128` (default), `mp3_44100_192`, `opus_48000_32|64|96|128|192`, `pcm_8000|16000|22050|24000|32000|44100|48000`, `wav_8000|16000|22050|24000|32000|44100|48000`, `ulaw_8000`, `alaw_8000`.
`mp3_44100_192` needs Creator plan or above; 44.1 kHz PCM/WAV needs Pro or above. `pcm_*` is headerless.

**Characters to word timings** (algorithm is INFERRED from the shape; the API gives no words array here):

```ts
type Align = { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] };
export function toWords(a: Align) {
  const out: { text: string; start: number; end: number }[] = [];
  let cur = '', start = 0, end = 0, inTag = false;
  const flush = () => { if (cur) out.push({ text: cur, start, end }); cur = ''; };
  a.characters.forEach((c, i) => {
    if (inTag) { if (c === ']') inTag = false; return; }
    if (c === '[' && a.characters.indexOf(']', i) > -1) { flush(); inTag = true; return; } // audio tag such as [laughs]
    if (/^\s*$/.test(c)) { flush(); return; }
    if (!cur) start = a.character_start_times_seconds[i];
    cur += c; end = a.character_end_times_seconds[i];
  });
  flush();
  return out;
}
```

UNCONFIRMED: whether bracketed audio tags appear in `characters`. The function strips them either way. It also drops legitimate `[...]` text, which is correct for v3/v4 because those models treat brackets as directions. Languages without spaces (Chinese, Japanese, Thai) need `Intl.Segmenter`.

Related calls:

| Need | Call |
|---|---|
| Audio only (binary body) | `POST /v1/text-to-speech/{voice_id}?output_format=...` |
| Audio only, chunked | `POST /v1/text-to-speech/{voice_id}/stream` (no `wav_*` formats on the stream paths) |
| Timestamps, chunked | `POST /v1/text-to-speech/{voice_id}/stream/with-timestamps` (sequence of JSON objects, same shape as above) |
| Word timings for audio you already have plus its script | `POST /v1/forced-alignment` (multipart `file`, `text`) returns `{"characters":[{"text","start","end"}],"words":[{"text","start","end","loss"}],"loss":0.1}` |
| Two or more speakers | `POST /v1/text-to-dialogue/with-timestamps`, see below |

Dialogue body: `{"inputs":[{"text":"[excited] New drop!","voice_id":"..."},{"text":"No way.","voice_id":"..."}],"model_id":"eleven_v3","settings":{"stability":0.5}}`. Max 10 unique voices; keep the total under about 2,000 characters. The response adds `voice_segments:[{"voice_id","start_time_seconds","end_time_seconds","character_start_index","character_end_index","dialogue_input_index"}]` (`character_end_index` is exclusive).

### 1.3 TTS model ids

| `model_id` | Audio tags (`[whispers]`, `[laughs]`) | Notes |
|---|---|---|
| `eleven_v4` | Yes | Newest, highest quality, 90+ languages. No SSML, no `style`/`speed`. Docs say 100,000 characters per request, older pages say 10,000 (CONFLICT: read `maximum_text_length_per_request` from `/v1/models`) |
| `eleven_v4_turbo` | Yes | About 100 ms latency, meant for real-time dialogue |
| `eleven_v3` | Yes | 70+ languages, 5,000 characters. Default of the dialogue endpoint |
| `eleven_v3_conversational` | Not checked | Voice agents, about 280 ms, previous generation |
| `eleven_multilingual_v2` | No | 29 languages, most stable long-form, API docs default |
| `eleven_flash_v2_5` | No | 32 languages, about 75 ms, half price |
| `eleven_flash_v2` | No | English only |
| `eleven_turbo_v2_5`, `eleven_turbo_v2` | No | Superseded by Flash |

UNCONFIRMED: no page read states that `/with-timestamps` accepts `eleven_v4`. The SDK does not restrict it. Adapter rule: on a 400/422 for that combination, fall back to plain TTS plus `/v1/forced-alignment`.

`GET /v1/models` returns a JSON **array**: `[{"model_id","name","can_do_text_to_speech","maximum_text_length_per_request","languages":[{"language_id","name"}],"model_rates":{"character_cost_multiplier":1}}]`. Populate the model picker from it.

### 1.4 Speech-to-text (Scribe)

`POST https://api.elevenlabs.io/v1/speech-to-text`

Headers: `xi-api-key`; body `multipart/form-data` (let `fetch` set the boundary)

| Part | Value |
|---|---|
| `model_id` (required) | `scribe_v3` (current); `scribe_v2`, `scribe_v2_medical` older |
| `file` or `source_url` (exactly one) | Audio or video file, or a hosted URL (also YouTube/TikTok links). `cloud_storage_url` is deprecated |
| `timestamps_granularity` | `none` \| `word` (default) \| `character` |
| `diarize` | `true`/`false` (default false) |
| `num_speakers` | up to 32 |
| `diarization_threshold` | only with `diarize=true` and no `num_speakers` |
| `language_code` | ISO 639; omit to auto-detect |
| `tag_audio_events` | default true: adds `(laughter)` style entries |
| `no_verbatim` | removes filler words and false starts |
| `keyterms` | repeat the part per term (+20% cost). Limit CONFLICT: SDK says 1,000, skills doc says 100 |
| `additional_formats` | JSON string, for example `[{"format":"srt"}]`; also `docx`, `html`, `pdf`, `txt`, `segmented_json` |
| `webhook` | `true` returns immediately with `{"message","request_id","transcription_id"}` |
| `temperature` 0-2, `seed`, `use_multi_channel` (max 5 channels), `entity_detection`, `file_format` (`pcm_s16le_16`\|`other`) | optional |

Response (example from the official HTTP guide, `https://github.com/elevenlabs/skills/blob/main/migration/openai/references/http.md`):

```json
{
  "language_code": "eng",
  "language_probability": 0.99,
  "text": "Hello there. How are you today?",
  "audio_duration_secs": 2.1,
  "words": [
    { "text": "Hello", "start": 0.0, "end": 0.4, "type": "word", "speaker_id": "speaker_0", "logprob": -0.1 },
    { "text": " ", "start": 0.4, "end": 0.45, "type": "spacing", "speaker_id": "speaker_0", "logprob": 0 }
  ],
  "additional_formats": [
    { "requested_format": "srt", "file_extension": "srt", "content_type": "text/srt", "is_base64_encoded": false, "content": "1\n00:00:00,000 --> 00:00:02,100\nHello there. How are you today?\n" }
  ],
  "transcription_id": "..."
}
```

- `language_code` comes back as a **three-letter** code (`eng`), even though you may send `en`. `start`, `end`, `speaker_id` and `audio_duration_secs` can be `null`. `additional_formats` is present only when requested.
- Every form value is text: send `"true"` / `"false"`, and `additional_formats` as a JSON string.
- `words[].type` is `word` | `spacing` | `audio_event`. **Filter to `word`** before building captions or cutting silence, or you will get blank captions.
- There are no segments or sentences in the response: build caption lines from the words. Check `is_base64_encoded` before using an additional format (`docx`/`pdf` are base64, INFERRED).
- With `use_multi_channel=true` and separate output the top level is `{"transcripts":[...]}`.
- Re-read later: `GET /v1/speech-to-text/transcripts/{transcription_id}`.
- Limits: under 5 GB per upload. Max duration CONFLICT: 15 hours (current docs), 10 hours (skills doc).
- Price: $0.20 per audio hour batch, $0.22 real-time [B].

### 1.5 Sound effects

`POST https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128`

```json
{ "text": "fast whoosh transition", "duration_seconds": 1.5, "prompt_influence": 0.3, "loop": false, "model_id": "eleven_text_to_sound_v2" }
```

- Returns **binary audio**, not JSON. `duration_seconds` 0.5-30, or null to let the model choose. `prompt_influence` 0-1. `model_id` `eleven_text_to_sound_v2` (default) or `eleven_text_to_sound_v3`.
- Price: $0.12 per minute [B] (another ElevenLabs page describes it per generation: CONFLICT).

### 1.6 Music

`POST https://api.elevenlabs.io/v1/music?output_format=auto`

```json
{ "prompt": "Upbeat UGC ad bed, 120 bpm, claps and bass", "music_length_ms": 15000, "force_instrumental": true, "model_id": "music_v2_5" }
```

- Returns **binary audio**. `output_format=auto` gives `mp3_44100_128` for v1 and `mp3_48000_192` for v2 and later.
- `music_length_ms` 3,000-600,000, prompt mode only. `force_instrumental`, prompt mode only. `model_id` `music_v1` (**still the default if omitted**), `music_v2`, `music_v2_5`.
- Send `prompt` or `composition_plan`, never both. `seed` is not allowed with `prompt`.
- Section control: `POST /v1/music/plan` with `{"prompt","music_length_ms","model_id"}` (free) returns a plan to edit and send back as `composition_plan`. v2/v2.5 plan: `{"chunks":[{"text","duration_ms","positive_styles":[],"negative_styles":[],"context_adherence":"low|medium|high"}]}` (max 30 chunks, 3,000-120,000 ms each). v1 plan: `{"positive_global_styles","negative_global_styles","sections":[{"section_name","positive_local_styles","negative_local_styles","duration_ms","lines"}]}`. The two shapes are not interchangeable.
- Song id and metadata: `POST /v1/music/detailed` returns **`multipart/mixed`** (JSON part plus audio part) and a `song-id` header. Avoid it unless you need the song id: `Response.formData()` throws on `multipart/mixed` (tested on Node 22), so you would have to split the parts yourself.
- Score a cut: `POST /v1/music/video-to-music` multipart `videos` (repeat, max 10 files, 200 MB, 600 s), `description`, `tags`, `model_id`.
- Stems: `POST /v1/music/stem-separation` multipart `file`, `stem_variation_id` `two_stems_v1`|`six_stems_v1`, returns a ZIP.
- Price: $0.15 per minute [B]. `POST /v1/music/stream` (chunked) is documented as paid-plan only.

### 1.7 Voice isolator (noise removal)

`POST https://api.elevenlabs.io/v1/audio-isolation` multipart: `audio` (file), optional `file_format` (`other`|`pcm_s16le_16`).

- The part is named **`audio`**, not `file`. Returns binary MP3. Streaming variant: `/v1/audio-isolation/stream`.
- Price: $0.12 per minute [B].

### 1.8 Instant voice cloning

`POST https://api.elevenlabs.io/v1/voices/add` multipart: `name`, `files` (repeat the part per sample), optional `remove_background_noise`, `description`, `labels` (JSON **string**).

```json
{ "voice_id": "c38kUX8pkfYO2kHyqfFy", "requires_verification": false }
```

- Needs a plan with instant cloning; check `can_use_instant_voice_cloning` in `GET /v1/user/subscription`. Get and store consent for the voice before calling.

### 1.9 Lipsync (new, launched about 2026-12-17)

`POST https://api.elevenlabs.io/v1/lipsync` multipart: `video_file` or `video_url`; optional `audio_file` or `audio_url`; `model_id` = `eleven_lipsync_v1`; optional `reference`. Returns 202.

Poll `GET https://api.elevenlabs.io/v1/lipsync/{lipsync_id}` every 10-30 s:

```json
{
  "lipsync_id": "...", "status": "completed", "model_id": "eleven_lipsync_v1", "duration_s": 12.4,
  "outputs": { "synced_video": "https://signed-url" }, "error": null,
  "created_at": "...", "completed_at": "...", "expires_at": "..."
}
```

- `status`: `preparing` | `queued` | `processing` | `completed` | `failed` | `rejected`. On `failed` or `rejected`, `error: {"code","message","retryable"}`. The signed `synced_video` link (MP4) lasts at least one hour; re-read the job for a fresh one until `expires_at`, after which the job is gone.
- Limits: 3 GiB per file; 60 min up to 1080p, 15 min above; 2 concurrent jobs (5 on Enterprise). Price $3.30 per minute up to 1080p, $4.95 per minute 4K [B].

### 1.10 Flows: third-party video and image models on the ElevenLabs key

Useful because Veo 3.1 is no longer on the Gemini key (section 3) and one key then covers voice, music, lipsync and video. Needs Pro plan or above, and the API key must have the Image & Video / Flows permission.

`POST https://api.elevenlabs.io/v1/flows/video` JSON, shape depends on `model_id`:

```json
{
  "model_id": "veo-3.1-fast-generate-001",
  "prompt": "Slow push-in on a perfume bottle on wet stone",
  "duration_secs": 8, "aspect_ratio": "9:16", "resolution": "1080p", "generate_audio": false,
  "start_frame": { "type": "inline_base64", "content_base64": "<b64>", "mime_type": "image/png" }
}
```

Create response `{"id":"...","status":"pending"}`. Poll `GET /v1/flows/video/{id}` at most once per 10 s:

```json
{ "id": "...", "status": "completed", "content_url": "https://signed-url", "content_mime_type": "video/mp4" }
```

- `status`: `pending` | `generating` | `completed` | `failed` (`failure_reason`, `error_message`; failed jobs are not charged). `content_url` lasts about 1 hour.
- Video `model_id`: `veo-3.1-generate-001`, `veo-3.1-fast-generate-001` (4, 6 or 8 s; `16:9`|`9:16`; `720p`|`1080p`|`4K`; `start_frame`, `end_frame`, `images` up to 3 with `role` `subject`|`style`, which needs 8 s and no frames), `bytedance-seedance-v2`, `-v2-fast`, `-v2-mini`, `bytedance-seedance-v2.5` (disabled by default, needs approval), `creatify-aurora`, `creatify-aurora-2` (image plus audio talking head).
- Images: `POST /v1/flows/image`, poll `GET /v1/flows/image/{id}`; ids include `gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`, `gemini-3-pro-image`, `gemini-3.1-flash-image`, `bytedance-seedream-5-pro`.
- Media references: `{"type":"inline_base64","content_base64","mime_type"}` (max 25 MB), `{"type":"asset","asset_id"}`, `{"type":"generation","generation_id"}`. Upload with `POST /v1/assets` multipart `asset`, `name`.
- Price per video: **not found**.

### 1.11 Dubbing (brief)

1. `POST /v1/dubbing/project` multipart `file` or `source_url`, `source_language`, `target_language`, `model_id` (`dubbing_v2.5` SDK default; skills doc still shows `dubbing_v2`) returns a `project_id`; project `status` `queued`|`preparing`|`ready`|`failed`.
2. `POST /v1/dubbing/project/{id}/language` with `{"target_language":"es"}` for more languages.
3. Poll `GET /v1/dubbing/project/{id}/language/{language_id}` until `completed`, then read `outputs.lossless_audio` and `outputs.subtitles` (signed, about 1 hour).

Do not build on the legacy `/v1/dubbing` + `target_lang` flow that most tutorials show. Price $2.20 per minute [B].

### 1.12 Plan and credits

`GET /v1/user/subscription` returns `tier`, `character_count`, `character_limit`, `next_character_count_reset_unix`, `can_use_instant_voice_cloning`, `voice_limit` and more. Good for a "test my key" button.

### 1.13 Error body

Two object shapes are in circulation, so read `detail.code ?? detail.status`:

```json
{ "detail": { "status": "quota_exceeded", "message": "..." } }
```

```json
{ "detail": { "type": "authentication_error", "code": "invalid_api_key", "message": "...", "status": "...", "request_id": "...", "param": "..." } }
```

HTTP 422 has a third shape, where `detail` is an **array** (one entry per bad field): `{"detail":[{"loc":["body","text"],"msg":"...","type":"..."}]}`.
Any status other than 200 (202 for lipsync) carries JSON even on the binary endpoints: check the status before treating the body as audio.

401 bad key; 402 `paid_plan_required` / `payment_required`; 429 `rate_limit_exceeded`, `concurrent_limit_exceeded`, `system_busy`; `quota_exceeded` means out of credits (do not retry). Source: `https://elevenlabs.io/docs/eleven-api/resources/errors` [B].

### 1.14 Prices [B: https://elevenlabs.io/pricing/api]

| Item | Price |
|---|---|
| `eleven_v4`, `eleven_v3`, `eleven_multilingual_v2` | $0.08 per 1,000 characters |
| `eleven_v4_turbo`, `eleven_v3_conversational`, Flash, Turbo | $0.04 per 1,000 characters |
| Scribe | $0.20 per hour batch, $0.22 real-time |
| Music | $0.15 per minute |
| Sound effects, voice changer, isolator | $0.12 per minute |
| Dubbing | $2.20 per minute |
| Lipsync | $3.30 per minute (to 1080p), $4.95 (4K) |

---

## 2. OpenAI

- Base: `https://api.openai.com/v1`. Auth: `Authorization: Bearer <key>`.
- Primary sources [A]: `https://raw.githubusercontent.com/openai/openai-openapi/main/openapi.json` (official spec), npm `openai` 7.80.0 (2026-12-19), PyPI `openai` 3.74.1. Doc-site facts [B]: WebSearch extracts of `https://developers.openai.com/api/docs/deprecations`, `/api/docs/pricing`, `/api/docs/guides/image-generation`, `/api/docs/guides/text-to-speech`, `https://platform.openai.com/docs/guides/speech-to-text`.

**Shutdown calendar (check before building anything on OpenAI):**

| Thing | Status on 2026-12-22 |
|---|---|
| Sora / Videos API | **Shut down 2026-09-24**. "No one-to-one replacement" |
| `dall-e-2`, `dall-e-3`, `/images/variations` | Retired 2026-05-12 (HTTP 410) |
| `gpt-image-1` | Shut down 2026-10-23 |
| `gpt-image-1.5`, `gpt-image-1-mini`, `chatgpt-image-latest` | Shutdown date 2026-12-01 has passed |
| `gpt-image-2` | Shuts down 2027-02-10 |
| **All** `/audio/speech` models (`tts-1`, `tts-1-hd`, `gpt-4o-mini-tts`) | **Shut down 2027-01-06** (15 days from now) |
| `whisper-1`, `gpt-4o-transcribe`, `-mini-transcribe`, `-transcribe-diarize` | **Shut down 2027-02-26** |
| `gpt-audio-mini` | Shuts down 2027-01-20 |

### 2.1 Image generation

`POST https://api.openai.com/v1/images/generations`

Headers: `Authorization: Bearer <key>`, `Content-Type: application/json`

```json
{
  "model": "gpt-image-2.6-flare",
  "prompt": "Studio product photo of a glass serum bottle, isolated subject",
  "size": "1008x1792",
  "quality": "medium",
  "background": "transparent",
  "output_format": "png",
  "n": 1
}
```

Response:

```json
{
  "created": 1797897600,
  "data": [{ "b64_json": "<base64 image>" }],
  "background": "transparent", "output_format": "png", "size": "1008x1792", "quality": "medium",
  "usage": { "total_tokens": 900, "input_tokens": 76, "output_tokens": 824, "input_tokens_details": { "text_tokens": 76, "image_tokens": 0 } }
}
```

- Images always come back as base64 in `data[i].b64_json`. There is no `url`. **Do not send `response_format`** (DALL-E only).
- `model` and `prompt` are both required. Prompt max 32,000 characters.
- `model`: `gpt-image-2.6-flare` (fast iterations) or `gpt-image-2.6-sunburst` (fine detail). `gpt-image-2.5-flare`, `gpt-image-2.5-sunburst` (dated `-2026-09-08`) are still live.
- `quality`: `auto` | `low` | `medium` | `high` | `xhigh` | `max` (`standard`/`hd` were DALL-E only).
- `background`: `auto` | `opaque` | `transparent`. Transparent needs `output_format` `png` or `webp`, and a 2.6 or 2.5 model.
- `output_format`: `png` (default) | `webp` | `jpeg`; `output_compression` 0-100 for webp/jpeg. `n` 1-10. `moderation`: `auto` | `low`. `stream` + `partial_images` 0-3 for progressive previews.
- `size`: `auto`, `1024x1024`, `1536x1024`, `1024x1536`, or custom `WIDTHxHEIGHT` on 2.5/2.6 models: both edges multiples of 16, each edge at most 3840, aspect between 1:3 and 3:1, total pixels 655,360 to 8,294,400.

**`1080x1920` is invalid** (1080 is not a multiple of 16). Valid ad sizes (arithmetic INFERRED from the rules above):

| Aspect | Size to request | Then |
|---|---|---|
| 9:16 | `1008x1792`, `1152x2048` or `1440x2560` | scale to 1080x1920 |
| 4:5 | `1024x1280` | scale to 1080x1350 |
| 1:1 | `1024x1024` | scale to 1080x1080 |
| 16:9 | `1536x864` or `2048x1152` | scale to 1920x1080 |

### 2.2 Image edit and multiple reference images

`POST https://api.openai.com/v1/images/edits`

Option A, JSON (simplest from a server):

```json
{
  "model": "gpt-image-2.6-sunburst",
  "prompt": "Put the product from image 1 on the marble counter from image 2. Keep the label text unchanged.",
  "images": [
    { "image_url": "data:image/png;base64,<b64>" },
    { "image_url": "https://example.com/kitchen.png" }
  ],
  "size": "1024x1280", "output_format": "png"
}
```

Each item is `{"image_url": "<https or data URL>"}` or `{"file_id": "file-..."}`. Optional `mask` has the same item shape.

Option B, `multipart/form-data`: `model`, `prompt`, `image` (one file) or repeated **`image[]`** (several files), optional `mask`, plus the same string fields as generation. Do not set `Content-Type` by hand.

- Up to 16 input images, PNG/WebP/JPEG, under 50 MB each. `mask`: PNG under 4 MB, same dimensions as the **first** image, transparent pixels = area to change.
- Omit `input_fidelity` on 2.5/2.6 models.
- **Background removal:** same call with `background:"transparent"`, `output_format:"png"` and a prompt such as "Remove the background. Keep the product exactly as it is." This **re-draws** the product, so label text can drift (INFERRED). For exact pixels use a matting model instead and keep this as the generative option.
- Response is the same as 2.1.

### 2.3 Image price [B: https://developers.openai.com/api/docs/pricing]

`gpt-image-2.6-sunburst` and `-flare`: image tokens $8.00 in, $2.00 cached in, $30.00 out per 1M; text tokens $5.00 in, $1.25 cached. Batch is half.
Cost = `usage.output_tokens * 30 / 1e6` plus input. Worked example from the pricing calculator: 824 output tokens = $0.02472. No official per-image table for 2.6 was found: show the real cost from `usage` after the call, and an estimate before it.

### 2.4 Text-to-speech: ends 2027-01-06

`POST https://api.openai.com/v1/audio/speech` with `{"model":"gpt-4o-mini-tts","input":"...","voice":"marin","instructions":"warm, quick, conversational","response_format":"mp3"}` returns **binary audio**, no timestamps.

- `input` max 4,096 characters; `instructions` max 4,096 (not on `tts-1*`); `voice`: `alloy`, `ash`, `ballad`, `coral`, `echo`, `fable`, `onyx`, `nova`, `sage`, `shimmer`, `verse`, `marin`, `cedar`, or `{"id":"voice_..."}`; `response_format`: `mp3` | `opus` | `aac` | `flac` | `wav` | `pcm` (24 kHz 16-bit mono, headerless); `speed` 0.25-4.0; `stream_format` `audio` | `sse`.
- **Every model on this endpoint shuts down on 2027-01-06.** The named replacement, `gpt-realtime-2.1-mini`, works only on the Realtime API (WebSocket/WebRTC), not here. **Do not build a new adapter on it.**

The plain-HTTP speech route that remains is `POST https://api.openai.com/v1/chat/completions`:

```json
{
  "model": "gpt-audio-1.5",
  "modalities": ["text", "audio"],
  "audio": { "voice": "marin", "format": "wav" },
  "messages": [
    { "role": "system", "content": "Read the user's text aloud word for word. Add nothing. Tone: energetic ad read." },
    { "role": "user", "content": "Your skin barrier called. It wants a break." }
  ]
}
```

Response: `choices[0].message.audio = {"id":"audio_...","expires_at":1797901200,"data":"<base64>","transcript":"Your skin barrier called..."}`.
`format`: `wav` | `aac` | `mp3` | `flac` | `opus` | `pcm16`. It is a conversational model and may not read verbatim, so compare `transcript` with the script and retry on mismatch (INFERRED safeguard). Prefer ElevenLabs or Gemini for voiceover.

### 2.5 Transcription with word timestamps

`POST https://api.openai.com/v1/audio/transcriptions`, `multipart/form-data`

Only `whisper-1` supports word timestamps: `file`, `model=whisper-1`, `response_format=verbose_json`, `timestamp_granularities[]=word` (the brackets are part of the field name; repeat with `segment` for both).

```json
{
  "task": "transcribe", "language": "english", "duration": 0.5, "text": "Hello.",
  "words": [{ "word": "Hello", "start": 0.0, "end": 0.5 }],
  "usage": { "type": "duration", "seconds": 1 }
}
```

- `whisper-1` shuts down **2027-02-26**, and no OpenAI replacement returns word timestamps, diarization or SRT. `gpt-transcribe` (current) accepts `response_format=json` only and gives text without times (extra fields `languages[]`, `keywords[]`, `prompt`).
- **Use ElevenLabs Scribe or `gemini-transcribe-1` for captions**; keep `whisper-1` only as a stop-gap.
- 25 MB file limit: confirmed. HTTP 413 above it. Formats: `flac`, `mp3`, `mp4`, `mpeg`, `mpga`, `m4a`, `ogg`, `wav`, `webm`. Extract mono 16 kHz audio with ffmpeg first; do not upload the video.
- Price: no official transcription price found today ($0.006 per minute for Whisper is from community posts only).

### 2.6 Video (Sora): discontinued, do not build

Spec text: "The Videos API and Sora models shut down on September 24, 2026." The Sora app and site ended 2026-04-26 (`https://help.openai.com/en/articles/20001152-what-to-know-about-the-sora-discontinuation`). The SDK still contains `client.videos` types, so finding them there does not mean the API works. The old flow, for recognising outdated tutorials: `POST /videos`, `GET /videos/{id}`, `GET /videos/{id}/content`.

### 2.7 Errors (from the official spec)

```json
{ "error": { "message": "Your request rate increased too quickly. Please reduce the request rate and gradually increase it again.", "type": "rate_limit_error", "param": null, "code": "slow_down" } }
```

| HTTP | Meaning |
|---|---|
| 400 | Invalid parameter or input. Moderation blocks are expected here too (INFERRED; the spec has a `moderation_blocked` error code) |
| 401 | Bad key |
| 403 | The **project has no access to the requested model**. Show the message: it is a setting in the user's OpenAI project, not a bug |
| 410 | Retired model or endpoint |
| 429 | Rate limit. `Retry-After` (seconds) is optional. Out-of-credit accounts have historically also returned 429 with `code: "insufficient_quota"`: do not retry that one (INFERRED, not in the spec) |
| 500, 503 | Retry with backoff. 503 `server_is_overloaded` may carry `Retry-After` |

---

## 3. Google Gemini API (Developer API, API key)

- Base: `https://generativelanguage.googleapis.com`. Auth header: `x-goog-api-key: <key>`. Body: `Content-Type: application/json`.
- Primary sources [A]: `https://github.com/google-gemini/gemini-api-cli` (official CLI, 2026-12-21: request presets, polling, wire fixtures, JSON schemas), `https://github.com/google-gemini/cookbook` (2026-12-22), `https://github.com/google-gemini/gemini-skills` (2026-12-18), npm `@google/genai` 3.12.0 (2026-12-18). [B]: WebSearch extracts of the deprecations and pricing pages (`https://ai.google.dev/gemini-api/docs/...`, now moving to `https://aistudio.google.com/docs`), and `https://blog.google/innovation-and-ai/technology/developers-tools/introducing-gemini-omni-1-2-flash/`.

### 3.0 Two facts that change the design

1. **Veo is no longer on the Gemini Developer API.** `veo-3.1-generate-preview`, `veo-3.1-fast-generate-preview` and `veo-3.1-lite-generate-preview` shut down **2026-10-22**; Veo 2 and 3.0 went earlier. The replacement is **`gemini-omni-1.2-flash`**. Veo 3.1 GA (`veo-3.1-generate-001`) exists only on Google Cloud (Vertex / "Gemini Enterprise Agent Platform", OAuth project auth, not an API key), through ElevenLabs Flows (section 1.10) or through Hedra (section 5.2).
2. **New models use the Interactions API** (`POST /v1beta/interactions`), not `generateContent` or `predictLongRunning`. `output_text`, `output_image`, `output_audio` and `output_video`, which appear in every SDK example, **are computed by the SDK from `steps[]`**. A `fetch` adapter must walk `steps[].content[]` itself. (Google's own CLI also reads `steps[]`; it still tolerates a top-level `output_text` and calls it "legacy", so do not be surprised by that one, but do not depend on it.)

Dead ids to reject: every `veo-*` and `imagen-*` on this API, `gemini-omni-flash-preview`, `gemini-3.1-flash-image-preview`, `gemini-2.5-flash-image-preview`, `gemini-2.5-*-preview-tts`, `gemini-3.1-flash-tts-preview` (both TTS previews ended 2026-12-18), `lyria-realtime-exp`. `gemini-2.5-flash-image` ends 2027-03-15.

### 3.1 Interactions API: shared envelope

| Call | Purpose |
|---|---|
| `POST /v1beta/interactions` | create (synchronous, or background job with `"background": true`) |
| `GET /v1beta/interactions/{id}?stream=false` | poll |
| `POST /v1beta/interactions/{id}/cancel` | cancel |
| `DELETE /v1beta/interactions/{id}` | delete stored data |

Use `v1beta`: `v1` returns 404/400 for the newest models and fields. A header `Api-Revision: 2026-05-20` is mentioned for REST in the migration guide, but the official CLI does not send it by default, so omit it.

Request fields: `model`, `input` (string or array of content blocks), `response_format` (object or array), `generation_config`, `system_instruction`, `previous_interaction_id` (multi-turn), `background`, `store` (default `true`; `false` disables background and multi-turn), `stream`, `safety_settings`, `webhook_config`, `labels`, `service_tier`. `generation_config`, `tools` and `system_instruction` are **per turn**: resend them.

Content blocks: `{"type":"text","text":"..."}`; `{"type":"image"|"video"|"audio","data":"<base64>","mime_type":"image/png"}`, or `"uri"` instead of `"data"`. Note snake_case `mime_type` here, but camelCase `inlineData.mimeType` in `generateContent`.

Responses (from the official CLI's contract fixtures):

```json
{ "id": "int-vid", "object": "interaction", "status": "in_progress", "model": "gemini-omni-1.2-flash" }
```
```json
{ "id": "int-vid", "object": "interaction", "status": "completed", "model": "gemini-omni-1.2-flash",
  "steps": [ { "type": "model_output", "content": [ { "type": "video", "data": "<base64>", "mime_type": "video/mp4" } ] } ] }
```
```json
{ "id": "int-vid", "status": "failed", "error": { "message": "generation rejected" } }
```

- `status`: `queued`, `in_progress` (keep polling); `completed`; `failed`, `cancelled`, `incomplete`, `budget_exceeded` (failure); `requires_action`, `requires_continuation`, `idle` (agents only).
- Error can be `error`, or `errors: [{code,message}]`, or `error` on a step. Check all three. `usage` has `total_tokens`, `total_input_tokens`, `total_output_tokens`, `total_thought_tokens`: compute cost from it.
- Official CLI polling: first 5 s, multiply by 1.5, cap at 30 s, give up at 15 min.

```ts
export function pickMedia(it: any, type: 'video' | 'image' | 'audio' | 'text') {
  const out: any[] = [];
  for (const step of it.steps ?? []) {
    if (step.type !== 'model_output') continue;   // skip thought steps: they can hold draft images
    for (const c of step.content ?? []) if (c.type === type) out.push(c);
  }
  return out;                                      // [] with status "completed" = blocked or empty: treat as an error
}
```

HTTP errors use the Google shape `{"error":{"code":400,"message":"...","status":"INVALID_ARGUMENT"}}` (INFERRED from the standard Google API error model). The SDK retries 408, 409, 429 and 5xx, 0.5 s to 8 s, 4 times.

### 3.2 Video: `gemini-omni-1.2-flash`

`POST https://generativelanguage.googleapis.com/v1beta/interactions`

```json
{
  "model": "gemini-omni-1.2-flash",
  "input": [
    { "type": "image", "data": "<base64>", "mime_type": "image/png" },
    { "type": "text", "text": "Use this image as the starting frame. Slow push-in on the bottle, water beads forming. Single continuous shot, no scene cuts. No dialogue." }
  ],
  "response_format": { "type": "video", "aspect_ratio": "9:16", "duration": "6s", "resolution": "1080p", "delivery": "uri" },
  "background": true,
  "stream": false
}
```

Text-to-video: make `input` a plain string. Then poll `GET /v1beta/interactions/{id}?stream=false` and read the `video` block.

| `response_format` field | Values |
|---|---|
| `type` | `"video"` |
| `aspect_ratio` | `"16:9"` (default) \| `"9:16"`. **No 1:1 and no 4:5**: crop locally |
| `duration` | **string with unit**, whole seconds, `"3s"` to `"15s"`, default `"10s"` |
| `resolution` | `"360p"` \| `"720p"` (default) \| `"1080p"` \| `"4k"` (1080p and 4k are upscaled). 24 fps |
| `delivery` | `"inline"` (default, base64) \| `"uri"` |

Downloading with `delivery:"uri"`: the block has `uri` such as `https://generativelanguage.googleapis.com/v1beta/files/<id>:download?alt=media`. `GET` it **with the `x-goog-api-key` header** and store it yourself: files expire after 48 h.

| Task | How |
|---|---|
| First frame | one image + "Use this image as the starting frame." |
| First and last frame | two images in order, 3-10 s only. The same image twice gives a loop |
| Product or character reference | up to 6 images, described in plain language, plus "Do not use the reference images as literal starting frames." |
| Reference videos | new generation only: up to 3 for 3-10 s output, 1 for 11-15 s, about 3 s each |
| Edit an uploaded clip | video (**max 10 s**) + instruction + "Keep everything else the same." Do **not** send `aspect_ratio` (reported 400). Google's own script first trims to 10 s and scales to at most 1280x720 or 720x1280 |
| Extend | 3-10 s per turn, up to 30 s total |
| Refine the last result | `previous_interaction_id` + new text |

- Sound is always generated: there is no mute flag. Prompt "No dialogue. No music." or drop the track locally.
- The default output has several shots. For B-roll add "single continuous shot, no scene cuts".
- Input containing the user's own video is **not available in the EEA, Switzerland, the UK and some US states**. It may return `completed` with empty output: surface that as a region error.
- Known report: video-to-video with `delivery:"uri"` plus `background` gave a 400 on download (`https://discuss.ai.google.dev/t/gemini-interactions-api-video-to-video-blobstore-400-bug-report/188709`). Fall back to `inline`.
- UNCONFIRMED: one older doc page says `background` is for agents only. The official CLI sends exactly the body above for video, so use it; fallback is `"background": false` with a 600-900 s timeout.

Price [B]: $12 per 1M video output tokens, about **$0.023/s at 360p, $0.07/s at 720p, $0.104/s at 1080p, $0.209/s at 4K** (10 s at 720p is about $0.70); input $1.50 per 1M tokens.

Legacy reference only (Veo on Google Cloud): `POST .../models/{model}:predictLongRunning` with `{"instances":[{"prompt","image","lastFrame","referenceImages"}],"parameters":{"aspectRatio","durationSeconds","resolution","generateAudio","negativePrompt","sampleCount"}}`, poll `:fetchPredictOperation`. Do not build it for an API-key product.

### 3.3 Images ("Nano Banana")

| Model id | Notes |
|---|---|
| `gemini-nano-banana-3` | Current best. Paid tier only. Up to 8K, **real transparency**, masks, layers, upscale |
| `gemini-nano-banana-2.1` | Up to 4K, no transparency |
| `gemini-3-pro-image`, `gemini-3.1-flash-image` | Older, still active |
| `gemini-3.1-flash-lite-image` | 1K, fastest |

`POST /v1beta/interactions`

```json
{
  "model": "gemini-nano-banana-3",
  "input": [
    { "type": "text", "text": "Isolate this product on a transparent background. Keep label text and colours unchanged." },
    { "type": "image", "data": "<base64>", "mime_type": "image/png" }
  ],
  "response_format": { "type": "image", "background": "transparent", "mime_type": "image/png", "aspect_ratio": "4:5", "image_size": "2K" }
}
```

Read the last `image` block in `steps` (`data` base64, `mime_type`). Edits, multi-image composites and generation are the same call with 0-14 input images.

- `aspect_ratio`: `1:1`, `2:3`, `3:2`, `3:4`, `4:3`, `4:5`, `5:4`, `9:16`, `16:9`, `21:9`, `1:4`, `4:1`, `1:8`, `8:1`.
- `image_size`: `"1K"`, `"2K"`, `"4K"`, `"8K"` with a **capital K** (`"512"` exists on older models, not on Nano Banana 3).
- `background`: `auto` | `transparent` | `opaque`. `transparent` with a JPEG `mime_type` is a 400.
- Real pixels are not exact ad sizes: 9:16 is 756x1344 at 1K and 1530x2720 at 2K; 4:5 is 895x1120 and 1817x2272; 16:9 is 1344x756 and 2720x1530. Always scale and crop to 1080x1920 / 1080x1350.
- Transparent output: treat alpha below 16 as empty, and do not write "white background" or "checkerboard" in the prompt.
- `generation_config.thinking_level`: `minimal` | `medium` | `high` (`low` is a 400). Do not send `max_output_tokens`.
- Upscale: `"generation_config":{"image_config":{"task":"upscale"}}`, image only, no text, no `aspect_ratio`; 8K needs an input of 2K or more.
- Mask edit: add `"annotations":[{"type":"image_metadata","reference_type":"base_image"}]` and `"mask"` on the two image blocks; the mask is a same-size PNG where white is editable.
- Timeout at least 300 s for 4K and 8K.
- Price [B]: $30 per 1M image tokens: $0.0336 (1K), $0.0504 (2K), $0.113 (4K), $0.3402 (8K).

`generateContent` still works for images:
`POST /v1beta/models/gemini-3.1-flash-image:generateContent`

```json
{
  "contents": [{ "role": "user", "parts": [ { "text": "..." }, { "inlineData": { "mimeType": "image/png", "data": "<base64>" } } ] }],
  "generationConfig": { "responseModalities": ["TEXT", "IMAGE"], "imageConfig": { "aspectRatio": "9:16", "imageSize": "2K" } }
}
```

Response: `candidates[0].content.parts[]`, where image parts are `{"inlineData":{"mimeType":"image/png","data":"<base64>"}}`. No image plus `finishReason` `IMAGE_SAFETY`, `SAFETY`, `PROHIBITED_CONTENT`, `NO_IMAGE` and so on, or `promptFeedback.blockReason`, is a refusal returned with **HTTP 200**.

### 3.4 Text-to-speech

`POST /v1beta/interactions`, models `gemini-3.8-flash-tts` and `gemini-3.8-flash-lite-tts`

```json
{
  "model": "gemini-3.8-flash-tts",
  "input": [
    { "type": "text", "text": "Okay, stop scrolling. <short pause> This one is worth it.",
      "annotations": [{ "type": "speech_metadata", "style": "energetic, conversational ad read" }] }
  ],
  "response_format": { "type": "audio" },
  "generation_config": { "speech_config": [{ "voice": "Kore" }] }
}
```

- **Every word in `text` is spoken.** Never put directions ("Say cheerfully:") there, as older guides do. Put them in the `style` annotation.
- Inline sounds use angle brackets: `<laugh>`, `<chuckle>`, `<sigh>`, `<gasp>`, `<cough>`, `<breath>`, `<short pause>`, `<long pause>`. ElevenLabs uses square brackets: convert when switching vendor.
- Two speakers: name them, `"annotations":[{"type":"speech_metadata","speaker":"Joe","style":"dry"}]` and `"speech_config":[{"speaker":"Joe","voice":"Kore"},{"speaker":"Ana","voice":"Puck"}]`.
- Output: an `audio` block. **Without streaming the default is a complete WAV** (`audio/wav`, 24 kHz mono 16-bit, with RIFF header). With `stream:true` it is raw `audio/l16` PCM, 24 kHz mono. Older guides wrap everything in a WAV header; doing that now corrupts the file. Check for the bytes `RIFF` first. `response_format.mime_type` can be `audio/mp3`, `audio/ogg_opus`, `audio/l16`, `audio/wav`, `audio/alaw`, `audio/mulaw`.
- **No timestamps.** Run the result through a transcriber (3.5 or 1.4) or ElevenLabs forced alignment to get caption timings.
- Voices: Zephyr, Puck, Charon, Kore, Fenrir, Leda, Orus, Aoede, Callirrhoe, Autonoe, Enceladus, Iapetus, Umbriel, Algieba, Despina, Erinome, Algenib, Rasalgethi, Laomedeia, Achernar, Alnilam, Schedar, Gacrux, Pulcherrima, Achird, Zubenelgenubi, Vindemiatrix, Sadachbia, Sadaltager, Sulafat. List: `GET /v1beta/voices?page_size=50` returns `{"voices":[...],"next_page_token":"..."}`.
- Input limit 8,192 tokens.
- Price [B]: audio output $9 (flash) / $6 (lite) per 1M tokens until 2026-12-31, then **$18 / $12 from 2027-01-01**; text input $0.50 then $1.00. At 25 tokens per second that is about $0.0135 / $0.009 per minute now, doubling in ten days.

### 3.5 Transcription with word times: `gemini-transcribe-1`

```json
{
  "model": "gemini-transcribe-1",
  "input": [{ "type": "audio", "uri": "https://generativelanguage.googleapis.com/v1beta/files/abc", "mime_type": "audio/mp3" }],
  "generation_config": { "transcription_config": {
    "mode": { "type": "verbatim", "timestamp_granularities": ["word"], "diarization_mode": "speaker" },
    "language_codes": ["en-US"], "custom_vocabulary": [] } }
}
```

Text blocks carry annotations: `{"type":"word_info","text":"Hello","start_offset":"0.400s","end_offset":"1.100s","speaker":"spk:0","start_index":0,"end_index":5}`.

- Offsets are **strings with an `s` suffix** (`parseFloat` works). `start_index`/`end_index` are **UTF-8 byte** offsets, not JavaScript string indexes: use the annotation's own `text`.
- Up to 8 h (use `background:true` above 1 h); diarization up to 15 min and 8 speakers.
- Price [B]: about $0.0032 per minute. Free tier exists.

### 3.6 Music: `lyria-4`

`POST /v1beta/interactions` with `{"model":"lyria-4","input":"Upbeat ad bed, 120 bpm, claps, bass, 45 seconds. Instrumental only.","response_format":{"type":"audio"}}` returns text blocks (plan, lyrics) and an `audio` block (`audio/mpeg` by default, or `"mime_type":"audio/wav"`; 48 kHz stereo). Duration (about 45 s to 5 min) and "Instrumental only." go **in the prompt**: there are no fields for them. `lyria-3-clip-preview` makes 30 s clips. Price [B]: $0.10 per song (`lyria-3-clip-preview` $0.04). Timeout 300 s.

### 3.7 Files API (inputs over about 14 MB)

1. `POST https://generativelanguage.googleapis.com/upload/v1beta/files`, headers `x-goog-api-key`, `X-Goog-Upload-Protocol: resumable`, `X-Goog-Upload-Command: start`, `X-Goog-Upload-Header-Content-Length: <bytes>`, `X-Goog-Upload-Header-Content-Type: video/mp4`, body `{"file":{"display_name":"clip"}}`. Read the **response header** `x-goog-upload-url`.
2. `POST` the bytes to that URL with `X-Goog-Upload-Offset: 0` and `X-Goog-Upload-Command: upload, finalize`. Returns `{"file":{"name":"files/abc","uri":"https://...","mimeType":"video/mp4","state":"PROCESSING"}}`.
3. Poll `GET /v1beta/files/abc` until `state` is `ACTIVE` (`FAILED` is terminal) **before** using the `uri`.

2 GB per file, 20 GB per project, deleted after 48 h. Inline requests must stay under 20 MB in total, about 14 MB of raw media once base64-encoded.

---

## 4. Stock footage

### 4.1 Pexels

- Auth header: `Authorization: <API_KEY>`. The raw key, **no `Bearer`**.
- Sources: [A] npm `pexels` 1.4.0, the official SDK (2022: request code and response types). [B] `https://www.pexels.com/api/documentation/` and `https://help.pexels.com` (articles 900005852323, 900005368726, 900006470063).

**Videos:** `GET https://api.pexels.com/v1/videos/search?query=skincare&orientation=portrait&size=medium&per_page=20&page=1`

The older path `https://api.pexels.com/videos/search` (used by the SDK and most tutorials) still exists but the docs say it "will be deprecated in the future". Popular: `GET /v1/videos/popular`. One item: `GET /v1/videos/videos/{id}` (old path `/videos/videos/{id}`; the new form is INFERRED).

**Photos:** `GET https://api.pexels.com/v1/search?query=marble+counter&orientation=portrait&per_page=20`. Curated: `GET /v1/curated`. One item: `GET /v1/photos/{id}`.

| Param | Values |
|---|---|
| `query` | required |
| `orientation` | `landscape` \| `portrait` \| `square` |
| `size` | `large` (4K video) \| `medium` (Full HD) \| `small` (HD) |
| `locale` | default `en-US` |
| `page`, `per_page` | default 1 and 15, `per_page` max 80 |
| `min_duration`, `max_duration` | documented for **popular** only; the SDK type also allows them on search. Filter on the client to be safe |

Video response (shape from SDK types, values illustrative):

```json
{
  "page": 1, "per_page": 20, "total_results": 8000, "url": "https://www.pexels.com/videos/", "next_page": "https://api.pexels.com/v1/videos/search?page=2",
  "videos": [{
    "id": 2499611, "width": 1080, "height": 1920, "duration": 22,
    "url": "https://www.pexels.com/video/2499611/", "image": "https://images.pexels.com/videos/2499611/poster.jpg",
    "user": { "id": 680589, "name": "Joey Farina", "url": "https://www.pexels.com/@joey" },
    "video_files": [
      { "id": 125004, "quality": "hd", "file_type": "video/mp4", "width": 1080, "height": 1920, "fps": 23.976, "link": "https://videos.pexels.com/...mp4" },
      { "id": 125005, "quality": "sd", "file_type": "video/mp4", "width": 540, "height": 960, "fps": 23.976, "link": "https://videos.pexels.com/...mp4" }
    ],
    "video_pictures": [{ "id": 308178, "nr": 0, "picture": "https://images.pexels.com/..." }]
  }]
}
```

Photo response: `{"page","per_page","total_results","next_page","photos":[{"id","width","height","url","alt","avg_color","photographer","photographer_url","photographer_id","liked","src":{"original","large2x","large","medium","small","portrait","landscape","tiny"}}]}`.

- Pick a file by `width`/`height`, not by `quality`: several files share `"hd"`, and `width`, `height` and `fps` can be `null`. **Skip `"hls"` entries** (playlist, not an MP4).
- Error body: `{"error":"..."}`.
- Limits: 200 requests per hour, 20,000 per month; increases are paused at the moment [B]. Headers on **successful** responses only: `X-Ratelimit-Limit`, `X-Ratelimit-Remaining`, `X-Ratelimit-Reset` (UNIX seconds, monthly window). A 429 has none, so save the last values you saw.
- Attribution: show a link to Pexels, and credit creators when possible ("Video by NAME on Pexels", linked). Store `user.name`, `user.url` and `url` with each imported asset.
- Price: free.

### 4.2 Pixabay

- Auth: **query parameter `key`**, no header. Source: [B] `https://pixabay.com/api/docs/`. The search index's copy of this page is old, so re-check it in a browser. No official SDK exists to cross-check.

**Videos:** `GET https://pixabay.com/api/videos/?key=<KEY>&q=yellow+flowers&video_type=film&per_page=20&page=1&safesearch=true`
**Images:** `GET https://pixabay.com/api/?key=<KEY>&q=yellow+flowers&image_type=photo&orientation=vertical&per_page=20&safesearch=true`

| Param | Values |
|---|---|
| `q` | URL-encoded, max 100 characters |
| `image_type` | `all` \| `photo` \| `illustration` \| `vector` |
| `video_type` | `all` \| `film` \| `animation` |
| `orientation` (images) | `all` \| `horizontal` \| `vertical`. **Not the Pexels words** |
| `order` | `popular` \| `latest` |
| `per_page` | **3**-200, default 20 (values below 3 are out of range) |
| `category`, `min_width`, `min_height`, `colors`, `editors_choice`, `safesearch`, `page` | optional |

```json
{
  "total": 42, "totalHits": 42,
  "hits": [{
    "id": 125, "duration": 12, "tags": "flowers, yellow", "user": "Coverr-Free-Footage", "pageURL": "https://pixabay.com/videos/id-125/",
    "videos": {
      "large":  { "url": "https://cdn.pixabay.com/...mp4", "width": 1920, "height": 1080, "size": 6615235, "thumbnail": "https://..." },
      "medium": { "url": "...", "width": 1280, "height": 720, "size": 3562083, "thumbnail": "..." },
      "small":  { "url": "...", "width": 960, "height": 540, "size": 1030736, "thumbnail": "..." },
      "tiny":   { "url": "...", "width": 640, "height": 360, "size": 426799, "thumbnail": "..." }
    }
  }]
}
```

(`id`, `duration`, `tags`, `user`, `pageURL` in that example are INFERRED; the `videos` block and totals are from the docs extract.) Image hits carry `previewURL`, `webformatURL` (max 640 px, **valid 24 hours**), `largeImageURL` (max 1280 px), and `fullHDURL`/`imageURL` for approved accounts (approval INFERRED).

- `videos.large` can be empty (`url: ""`, `size: 0`): fall back to `medium` (INFERRED).
- There is no orientation filter for videos in what I read: filter by `width < height`.
- At most 500 results per query. 100 requests per 60 s per key, HTTP 429 beyond. **Results must be cached for 24 hours**; mass downloads are not allowed. Show that media comes from Pixabay wherever results are displayed.
- Copy files to your own storage; do not hotlink (hotlinking wording not found today; INFERRED from the 24 h URL lifetime).

---

## 5. Avatars and lipsync

### 5.1 HeyGen (API v3)

**v1 and v2 are deprecated; support ended 2026-10-31** (date [B], help centre; the official skills repo says "never call v1 or v2 endpoints" [A]). Almost every tutorial still shows `/v2/video/generate` and `/v1/video_status.get`. Do not copy them. The help centre kept Studio multi-scene and Template calls on v2 until v3 had them; v3 now has both (`"type":"studio"` and `/v3/templates`) [A].

- Base `https://api.heygen.com`. Auth header `x-api-key: <key>`.
- Success envelope `{"data": ...}`; lists add `"has_more"` and `"next_token"` (send back as `?token=`). Error envelope `{"error":{"code":"unauthorized","message":"invalid API key","param":null,"doc_url":null}}`.
- Sources: [A] `https://github.com/heygen-com/heygen-cli` (official, 2026-12-18; every request and response schema is embedded in `gen/*.go`) and `https://github.com/heygen-com/skills` (2026-12-08). [B] `https://help.heygen.com/en/articles/10060327-heygen-api-pricing-explained`, `https://developers.heygen.com/docs/usage-limits`, `/docs/models/avatar-6`, `/docs/pricing-estimate`.

**List avatars:** `GET /v3/avatars/looks?ownership=public&limit=50`

```json
{
  "data": [{
    "id": "<look id>", "name": "...", "avatar_type": "studio_avatar", "group_id": "...", "default_voice_id": "...",
    "gender": "female", "preferred_orientation": "portrait", "image_width": 1080, "image_height": 1920,
    "preview_image_url": "https://...", "preview_video_url": "https://...",
    "supported_api_engines": ["avatar_iv", "heygen-avatar-6-turbo"], "tags": [], "status": null, "error": null
  }],
  "has_more": true, "next_token": "..."
}
```

- The **look** `id` is what you send as `avatar_id`. `GET /v3/avatars` lists **groups** (people); a group id is not a valid `avatar_id`.
- `limit` 1-50. Filters: `group_id`, `avatar_type` (`studio_avatar`|`digital_twin`|`photo_avatar`), `ownership` (`public`|`private`).

**List voices:** `GET /v3/voices?type=public&language=English&limit=100` returns `data[]` of `{"voice_id","name","language","gender","type","preview_audio_url","support_pause","support_locale","default_engine","available_engines"}`. (`GET /v3/models/audio/voices?type=public&language=en` lists only HeyGen Voice 1 voices; note the language **code** there, the language **name** here.)

**Create a talking avatar:** `POST /v3/videos`, headers `x-api-key`, `Content-Type: application/json`, optional `Idempotency-Key` (24 h replay)

```json
{
  "type": "avatar",
  "avatar_id": "<look id>",
  "script": "Three reasons this serum sold out.",
  "voice_id": "<voice id>",
  "engine": { "type": "heygen-avatar-6-turbo" },
  "aspect_ratio": "9:16",
  "resolution": "1080p",
  "caption": { "file_format": "srt" }
}
```

```json
{ "data": { "video_id": "...", "status": "waiting", "resolution": "1080p", "output_format": "mp4" } }
```

- From a photo instead: `"type":"image"` and `"image":{"type":"url","url":"https://..."}` or `{"type":"asset_id","asset_id":"..."}` or `{"type":"base64","media_type":"image/png","data":"..."}`. The face must be detectable or you get a 400.
- Own voiceover: replace `script`/`voice_id` with `audio_url` or `audio_asset_id` (mutually exclusive with `script`). This is how to use an ElevenLabs voice.
- **`engine`: always send it.** `heygen-avatar-6` (best) or `heygen-avatar-6-turbo` (faster), 1080p or `2k` only; `avatar_v`; `avatar_iv`; `avatar_iii`. If it is missing, the API uses **Avatar IV** [A], but requests from HeyGen's own CLI default to `heygen-avatar-6-turbo` [A]: a body copied from a CLI example renders on a different engine, at a different price, when sent by `fetch`. (UNCONFIRMED: one extract says the API default becomes Avatar 6 on 2027-01-01.) Only request an engine listed in the look's `supported_api_engines`, otherwise 400/404. The CLI's embedded schema does not list the Avatar 6 ids yet; the CLI's help text and the skills repo do.
- Avatar 6 extras: `engine.motion_expressiveness` `default`|`less`, top-level `motion_prompt` (plain-language gestures), `service_tier` `default`|`fast` (twice the price). The older top-level `expressiveness` is not accepted with Avatar 6.
- Other `type` values: `studio` (several scenes in one video, scene types `avatar_video`|`image`|`video`) and `cinematic_avatar`.
- A plan limit comes back as HTTP 400, for example `{"error":{"code":"resolution_not_allowed","message":"Your current plan does not support 1080p video."}}`: offer 720p on an older engine.
- `aspect_ratio`: `16:9` (default), `9:16`, `4:5`, `5:4`, `1:1`, `auto`. `resolution`: `720p` (default on older engines), `1080p`, `2k` (Avatar 6), `4k` (Avatar III only).
- **Transparent presenter:** `"output_format":"webm"` returns alpha video. The avatar must support matting, and any `background` is then rejected. Otherwise `"background":{"type":"color","value":"#00ff00"}` or `{"type":"image","url":"..."}`.
- Script max 5,000 characters; 30 min per scene.

**Poll:** `GET /v3/videos/{video_id}`

```json
{ "data": { "id": "...", "status": "completed", "duration": 14.2, "video_url": "https://presigned", "subtitle_url": "https://presigned.srt", "captioned_video_url": null, "thumbnail_url": "https://...", "failure_code": null, "failure_message": null } }
```

- `status`: `pending` | `processing` | `completed` | `failed`. The **create** response says `waiting`: treat unknown values as "still running". The id field is `video_id` on create but `id` on get.
- Official cadence: every 10 s for 2 min, 30 s to 5 min, 60 s after that, give up at 15 min. URLs are presigned and expire: download at once, or call again for a new one.
- Webhooks: `POST /v3/webhooks/endpoints` with `{"url","events":["avatar_video.success","avatar_video.fail"]}` (signed). Per-request `callback_url` calls are **not signed**.

**Upload:** `POST /v3/assets` multipart `file` (max 50 MB, images 32 MB; png, jpeg, mp4, webm, mp3, wav, m4a, pdf, srt) returns `{"data":{"asset_id","url","mime_type","size_bytes"}}`. Up to 2 GiB: `POST /v3/assets/direct-uploads` `{"filename","content_type","size_bytes"}` returns `upload_url`, `upload_headers`, `asset_id`; `PUT` the bytes with exactly those headers; then `POST /v3/assets/{asset_id}/complete`.

**Other v3 endpoints that fit a clips-and-ads editor:**

| Call | Body | Result |
|---|---|---|
| **Hook variations:** `POST /v3/videos/batches`, `GET /v3/videos/batches/{batch_id}` | `{"title":"Hook test","videos":[{"type":"avatar",...},{"type":"avatar",...}]}`. Up to 100 items, each a normal `POST /v3/videos` body | Create returns `data.batch_id`. Poll returns `data.items[]` with `item_index`, `status` (`queued`\|`processing`\|`completed`\|`failed`), `video_id`, `error`. Then `GET /v3/videos/{video_id}` for the file |
| **Same layout, new text:** `POST /v3/templates/{template_id}` | `{"variables":{...},"scene_ids":[...]}`. The variable shape is not in the published schema: copy it from `GET /v3/templates/{template_id}`, which returns the variables in the form this call accepts. **Fill every text variable:** one you leave out is spoken or shown as the literal `{{variable_name}}` | `data.id`, then poll `GET /v3/videos/{id}` |
| `POST /v3/background-removals`, `GET /v3/background-removals/{id}` | `{"video":{"type":"asset_id","asset_id":"..."},"layers":["foreground","mask"]}` | `data.layers.foreground` (transparent), `.mask`, `.background`. For idempotency use `request_id` **in the body** here |
| `POST /v3/ai-clipping`, `GET /v3/ai-clipping/{job_id}` | `{"video":{...},"output_settings":{"aspect_ratio":"portrait","duration_types":["30","60"],"captions":false,"prompt":"..."}}` | `data.clips[]` with `video_url`, `title`, `virality_score` 0-100. Speech only; clips are 20 s or longer |
| `POST /v3/filler-word-removals`, `GET .../{id}` | `{"video":{...}}` | `data.video_url`, `num_cuts`, `reduction_pct` (rendered file, not a cut list) |
| `POST /v3/lipsyncs`, `GET /v3/lipsyncs/{id}` | `{"video":{...},"audio":{...},"mode":"speed"}` or `"precision"` | `data.video_url` |
| `POST /v3/voices/speech` | `{"text":"...","voice_id":"..."}` (max 5,000 characters) | `data.audio_url`, `duration`, and **`word_timestamps:[{"word","start","end"}]`**, ready-made caption timings |
| `POST /v3/models/videos`, `GET /v3/models/videos/{video_id}` | `{"model":"heygen-video-1","mode":"text_to_video","prompt":"...","duration":8,"aspect_ratio":"9:16","resolution":"1080p"}` | B-roll clip with sound, 5-30 s |

Status words differ: videos use `processing`; clipping, filler removal and lipsync use `running`; background removal uses `processing`.

**Limits [B]:** 10 concurrent jobs on pay-as-you-go (429 with `Retry-After` above it); `POST /v3/videos` 10 per second; status polling 500 per minute.

**Prices [B], prepaid USD balance, separate from web-plan credits, $5 minimum, no free API credits since February 2026:**

| Item | Per minute |
|---|---|
| Avatar 6 | $3.00 (1080p Turbo) up to $8.70 (2K). `"service_tier":"fast"` doubles it |
| Avatar V digital twin | $7.20 |
| Avatar IV | $2.31 photo, $4.83 studio or digital twin |
| Avatar III | $0.60 digital twin, $0.99 studio or photo |
| Lipsync | $0.81 speed, $1.50 precision |
| AI clipping | $0.70 per input minute |
| Filler-word removal | $0.30 per input minute |
| Background removal | not found |

HeyGen's blog posts show other Avatar V figures; the help-centre table above is the newest source. `POST /v3/pricing/estimate` with `{"type":"POST /v3/lipsyncs","body":{...}}` returns `data.estimated_cost` and `data.cost_unit` [B], but it does **not** price `POST /v3/videos`.

### 5.2 Hedra (API v3): one key, over 100 models

Hedra is now a **gateway**: its own avatar model plus Veo 3.1, Kling V4, Seedance 2.5, Gemini Omni, Nano Banana, GPT Image, ElevenLabs, HeyGen Photo Avatar IV, Topaz upscalers and VEED video background removal, all with the same job envelope and a real price-estimate call. One adapter covers all 112 model ids in the current SDK, and it is one of two routes found here to Veo 3.1 with a plain API key (the other is ElevenLabs Flows).

- Base `https://api.hedra.com/v3`. Auth `Authorization: Bearer <key_id>:<secret>` (the key itself contains a colon). The SDK also sends `X-Hedra-Spec-Version: 3.26.9` and a random `Idempotency-Key`; send the second, the first is optional (INFERRED).
- Source: [A] npm `@hedra/sdk` 10.0.0 (2026-12-05, `https://github.com/hedra-labs/hedra-node`). Prices [B]: `https://www.hedra.com/develop/models/...`.

| Step | Call |
|---|---|
| Catalogue | `GET /models` returns `{"data":[{"id","modality","name","description","price_description"}],"next_cursor":null}` |
| Input form for one model | `GET /models/{id}` adds `input_schema` (JSON Schema): the UI can be generated from it |
| Exact price first | `POST /models/{id}/estimate` with `{"input":{...}}` returns `{"model","cost":0.4,"currency":"USD"}`. Creates no job, charges nothing, and validates the input |
| Upload | `POST /files` multipart `file` returns `{"url","content_type","expires_at"}`. Pass `url` back **unchanged, query string included**. External URLs are rejected |
| Submit | `POST /models/{id}` with `{"input":{...},"webhook":"https://..."}` returns 202 `{"job_id","model","status":"IN_QUEUE","status_url","result_url","estimated_completion_at"}` |
| Poll | `GET /jobs/{job_id}/status` returns `{"job_id","status","progress":0.4,"estimated_completion_at"}` |
| Result | `GET /jobs/{job_id}` returns `outputs[]` and `cost` |
| Voices | `GET /models/{id}/voices` returns `{"data":[{"id":"voice_...","name","preview_url","labels"}]}` |
| Balance | `GET /balance` returns `{"balance":12.5,"currency":"USD"}` |

Talking avatar, `POST https://api.hedra.com/v3/models/hedra-avatar`:

```json
{
  "input": {
    "prompt": "A woman talking to camera in a bright kitchen, natural gestures",
    "aspect_ratio": "9:16", "resolution": "720p",
    "start_image": { "source": "url", "url": "<url from POST /files>" },
    "audio": { "source": "url", "url": "<url from POST /files>" }
  }
}
```

B-roll with Veo 3.1, `POST https://api.hedra.com/v3/models/veo-31`: `{"input":{"prompt":"...","aspect_ratio":"9:16","resolution":"1080p","duration_ms":8000,"generate_audio":false,"quality":"fast","start_image":{"source":"url","url":"..."}}}`.

Result:

```json
{
  "job_id": "...", "model": "hedra-avatar", "status": "COMPLETED", "cost": 0.7, "currency": "USD", "error": null,
  "outputs": [{ "asset_id": "asset_...", "url": "https://presigned", "expires_at": "2026-12-29T00:00:00Z", "content_type": "video/mp4", "width": 720, "height": 1280, "duration_ms": 14000, "fps": 25, "error": null }]
}
```

- `status`: `IN_QUEUE` | `IN_PROGRESS` | `COMPLETED` | `FAILED`. **Durations are milliseconds (`duration_ms`)**, unlike every other vendor here.
- Media inputs are `{"source":"url","url"}` or `{"source":"asset","asset_id"}` (reuse an earlier output). No base64.
- Useful ids: `hedra-avatar`, `heygen-photo-avatar-4`, `omnihuman-20`, `veo-31`, `kling-v4`, `kling-v4-flash`, `seedance-25`, `gemini-omni-flash-12`, `nano-banana-2.1`, `gpt-image-2.5-flare`, `elevenlabs-v3`, `elevenlabs-music`, `elevenlabs-sound-effects`, `veed-video-background-removal` (video in, transparent WebM out, max 120 s), `topaz-video-upscaler`, `topaz-image-upscaler-transparency`.
- Errors: `{"error":{"code":"INVALID_ARGUMENT","message","retryable":false,"retry_after":null,"param","details":[{"field":"input.resolution","message","reason":"enum","allowed":["720p"]}],"replaced_by":null,"billing":null},"trace_id"}`. 402 `INSUFFICIENT_BALANCE` carries `billing.balance`, `billing.required`, `billing.funding_url`. A retired model returns `GONE` with `replaced_by`.
- Prices [B]: `hedra-avatar` $0.025/s at 540p, $0.05/s at 720p, $0.0625/s at 1080p. `veo-31` $0.393/s with audio, $0.196/s without; fast $0.143/s with audio. Background removal $0.0225 per 30 frames. Use `/estimate`, do not hard-code.

### 5.3 Sync (lipsync onto existing footage), brief

- Base `https://api.sync.so`. Auth header `x-api-key`. Source: [A] npm `@sync.so/sdk` 0.5.0 and PyPI `syncsdk` 0.5.0 (2026-11-17). Prices [B]: `https://sync.so/docs/models/lipsync`, `https://sync.so/pricing`.

`POST https://api.sync.so/v2/generate`, headers `x-api-key`, `Content-Type: application/json`, `Idempotency-Key`

```json
{
  "model": "sync-3",
  "input": [
    { "type": "video", "url": "https://assets.sync.so/docs/example-video.mp4" },
    { "type": "audio", "url": "https://assets.sync.so/docs/example-audio.wav" }
  ],
  "options": { "sync_mode": "cut_off" }
}
```

Poll `GET https://api.sync.so/v2/generate/{id}?include=progress`: `{"id","status","model","outputUrl","outputDuration","error","errorCode","progress":{"stage","percent"}}`.

- `status` is **upper case**: `PENDING` | `PROCESSING` | `COMPLETED` | `NO_OP` | `FAILED` | `REJECTED`. **`NO_OP` is final and is not a success**: no face was found and `outputUrl` is the unchanged input.
- `model`: `sync-3` (also accepts `{"type":"image"}`), `lipsync-2-pro`, `lipsync-2`, `react-1`. `sync_mode`: `bounce` | `loop` | `cut_off` | `silence` | `remap`.
- Mixed casing: top level is camelCase (`outputUrl`, `webhookUrl`), `options` is snake_case (`sync_mode`).
- An identical request within 60 s without `Idempotency-Key` returns 409 `DUPLICATE_SUBMISSION`.
- Local files: multipart to the same URL with file parts `video` and `audio`; or `POST /v2/assets/upload` `{"fileName","contentType","size"}`, `PUT` to `uploadUrl`, then `POST /v2/assets` `{"url","type"}` and use `assetId`.
- Errors: `{"statusCode","errorCode","message","suggestion","field"}`; `message` may be a string **or an array**. 429 `concurrency_limit_reached` has `Retry-After`. Full list without a key: `GET /v2/errors`.
- Price [B] per second at 25 fps: `lipsync-2` $0.04-0.05, `lipsync-2-pro` $0.067-0.083, `sync-3` $0.107-0.133, plus a monthly plan from $5. Billed per frame, so 60 fps footage costs more than double. Estimate: `POST /v2/generations/estimate` `{"model","duration","fps"}`.

---

## 6. Gotchas: what would break a naive adapter

### Dead or dying

1. **Keep model ids in config, with an end date.** OpenAI speech ends 2027-01-06, `gpt-audio-mini` 2027-01-20, `gpt-image-2` 2027-02-10, `whisper-1` 2027-02-26, `gemini-2.5-flash-image` 2027-03-15.
2. **An id or method in an SDK is not proof that it works.** The OpenAI SDK still ships `client.videos` and `gpt-image-1.5`; the Google SDK still ships `generateVideos`.
3. **Treat 404 and 410 as "model retired"** and show a clear message with the replacement, not a retry.

### Reading responses

4. **Gemini `output_video`, `output_image`, `output_audio` and `output_text` are computed by the SDK.** With `fetch`, walk `steps[]` where `type` is `model_output`, then `content[]`. Skip `thought` steps: they can contain draft images.
5. **Success with nothing in it.** Gemini can return HTTP 200 and `completed` with no media (safety block, or a region where editing uploaded video is not allowed). `generateContent` returns 200 with a `finishReason` such as `IMAGE_SAFETY`. Sync returns `NO_OP` with your unchanged video. Fail the job when no media comes back.
6. **Audio arrives in four forms:** base64 in JSON (ElevenLabs `/with-timestamps`, Gemini, OpenAI chat audio), raw bytes (ElevenLabs plain TTS, music, sound effects, isolation; OpenAI speech), a URL (HeyGen, Hedra), or `multipart/mixed` (ElevenLabs `/music/detailed`, which `Response.formData()` cannot parse).
7. **Binary endpoints return JSON on error.** Check `res.ok` and `content-type` before saving, or you will store an error message as `voice.mp3`.
8. **Do not add a WAV header to Gemini TTS output** unless it is `audio/l16`. Check for `RIFF` first.
9. **Word objects differ:** ElevenLabs Scribe `{text,start,end,type}` including `spacing` and `audio_event` entries to filter out; OpenAI and HeyGen `{word,start,end}`; ElevenLabs forced alignment `{text,start,end}`; Gemini `{text,start_offset:"0.400s"}`; ElevenLabs TTS gives characters only. Normalise to one `{text,startMs,endMs}` type at the adapter edge.
10. **Gemini word indexes are UTF-8 byte offsets,** so slicing a JavaScript string with them breaks on accents and emoji.
11. **ElevenLabs errors have three shapes:** `detail.status`, `detail.code`, or `detail` as an array (422). Sync's `message` can be a string or an array. Gemini jobs can carry `error`, `errors[]`, or an error on a step.
12. **Status words differ in spelling and case:** `completed` and `COMPLETED`; `processing`, `running`, `in_progress`, `IN_PROGRESS`, `generating`. HeyGen's create call says `waiting`, which its poll never returns. Treat unknown values as still running, with an overall time limit.
13. **HeyGen's id is `video_id` on create but `id` on get.**

### Sending requests

14. **Never set `Content-Type` yourself on a multipart upload.** With `FormData`, a manual `multipart/form-data` header loses the boundary (tested on Node 22) and the vendor rejects the body.
15. **File field names differ:** ElevenLabs isolation `audio`, cloning `files`, Scribe `file`, lipsync `video_file` / `audio_file`; OpenAI edits `image[]`, transcription `timestamp_granularities[]`; HeyGen and Hedra `file`; Sync `video` / `audio`.
16. **Sizes:** `1080x1920` is rejected by GPT Image (both edges must be multiples of 16). Gemini images come back at odd sizes such as 756x1344. Gemini Omni video has only 16:9 and 9:16. Always conform to the exact canvas locally.
17. **Duration units:** Gemini `"6s"` (string), Hedra `duration_ms: 6000`, ElevenLabs `duration_secs: 6` (Flows), `duration_seconds` (sound effects) and `music_length_ms` (music), HeyGen `duration: 6`.
18. **Transparent WebM turns into a black box in ffmpeg unless you pick the decoder.** HeyGen avatars and Hedra/VEED cut-outs arrive as WebM with alpha, and ffmpeg's default VP8 and VP9 decoders silently drop the alpha. **Tested here** on the system ffmpeg 6.1.1 and on the project's bundled `@ffmpeg-installer` binary (a 2018 build), same result on both:

    | Input codec | Default decoder | Put this **before** that `-i` |
    |---|---|---|
    | `vp9` | transparent pixels become solid black | `-c:v libvpx-vp9` keeps the alpha |
    | `vp8` | transparent pixels become solid black | `-c:v libvpx` keeps the alpha |

    Detect these files with `ffprobe`: `codec_name` plus the stream tag `alpha_mode=1`. Do not trust `pix_fmt`, which says `yuv420p` even when alpha is present. For images, ask for PNG or WebP: transparent JPEG is an error. Safari's support for WebM alpha is limited (INFERRED).
19. **ElevenLabs `output_format` goes in the query string,** not the body. `eleven_v4` ignores `speed` and `style`. Music still defaults to the old `music_v1` when `model_id` is missing.
20. **Audio tags are not portable:** ElevenLabs `[laughs]`, Gemini `<laugh>`. Send the wrong style and it may be read aloud (INFERRED). Strip both from captions.
21. **Gemini TTS speaks everything in `text`.** Directions go in the `style` annotation.
22. **HeyGen:** send the **look** id, not the group id; always send `engine`, because the default differs between the API and HeyGen's CLI; only use engines in `supported_api_engines`.
23. **Pexels takes the raw key.** `Bearer` in front of it fails. Pixabay puts the key in the URL, so keep it out of logs and proxy it.
24. **Hedra rejects outside URLs.** Upload to `/v3/files` first and pass the returned URL unmodified.

### Running it

25. **Node's `fetch` gives up after 300 s without response headers** (default in Node 22, checked). Synchronous Gemini video can take longer. Use `background: true` and poll, or pass an `undici` Agent with a longer `headersTimeout`.
26. **Do not retry a create call blindly.** A timeout may still have started a paid job. HeyGen, Hedra and Sync accept `Idempotency-Key` (HeyGen background removal uses `request_id` in the body). I found none for ElevenLabs generation, OpenAI images or Gemini: save the job id at once, and ask before re-running.
27. **Result links expire.** ElevenLabs Flows and lipsync last about 1 hour, Gemini files 48 hours, HeyGen, Hedra and Sync links are signed. Copy every result into the project's own storage as soon as the job finishes. Gemini file downloads also need the API key header.
28. **Inline video is heavy.** A 4K clip as base64 is a very large JSON string. Use `delivery: "uri"` above 720p.
29. **Upload limits differ widely:** OpenAI transcription 25 MB; HeyGen simple upload 50 MB (32 MB for images); Gemini inline about 14 MB; ElevenLabs Scribe 5 GB. Extract audio before transcribing.
30. **Queue the variations.** Ten hook variations at once exceed ElevenLabs lipsync's 2 concurrent jobs and use all of HeyGen's 10. HeyGen's batch call takes up to 100 in one request. Respect `Retry-After`.
31. **Out of credit is not a rate limit:** ElevenLabs `quota_exceeded` or 402, Hedra 402 with a `funding_url`, HeyGen 402. Show it to the user and do not retry.
32. **Show the cost first.** Hedra, HeyGen (not avatar videos) and Sync have estimate calls. For ElevenLabs, OpenAI and Gemini, compute from the price tables here, then correct with `x-character-count` or `usage`.
33. **Keep keys on the server.** Do not call vendors from the browser: keys leak, and cross-origin rules are not documented in anything I read.
34. **Rules to build in:** consent record before cloning a voice; Pexels credit and link; Pixabay results cached 24 h and its name shown; no editing of uploaded video with Gemini Omni in the EEA, Switzerland, the UK and some US states.

---

## 7. Open points to test first with real keys

| Test | Why |
|---|---|
| `eleven_v4` on `/with-timestamps`, and whether `[tags]` appear in `characters` | Not stated anywhere I read; decides the default voice model |
| Gemini Omni with `background: true` and `delivery: "uri"` | One forum report of a 400 on download |
| HeyGen `engine: {"type":"heygen-avatar-6-turbo"}` on a normal key | Rollout is by workspace; fall back to `avatar_iv` |
| Hedra key and `/estimate` | Free smoke test: checks the key and the input without creating a job |
| Prices marked [B] | Read from search extracts, not the live pages |

## 8. Sources (all read 2026-12-22)

**[A] Official code, read directly**
- ElevenLabs: npm `@elevenlabs/elevenlabs-js` 2.86.0; PyPI `elevenlabs` 2.86.0; https://github.com/elevenlabs/elevenlabs-js ; https://github.com/elevenlabs/skills
- OpenAI: https://raw.githubusercontent.com/openai/openai-openapi/main/openapi.json ; npm `openai` 7.80.0; PyPI `openai` 3.74.1
- Google: https://github.com/google-gemini/gemini-api-cli ; https://github.com/google-gemini/cookbook ; https://github.com/google-gemini/gemini-skills ; npm `@google/genai` 3.12.0
- Pexels: npm `pexels` 1.4.0
- HeyGen: https://github.com/heygen-com/heygen-cli ; https://github.com/heygen-com/skills
- Hedra: npm `@hedra/sdk` 10.0.0
- Sync: npm `@sync.so/sdk` 0.5.0; PyPI `syncsdk` 0.5.0

**[B] Official pages, read through search extracts only**
- https://elevenlabs.io/pricing/api ; https://elevenlabs.io/docs/eleven-api/resources/errors
- https://developers.openai.com/api/docs/deprecations ; https://developers.openai.com/api/docs/pricing ; https://developers.openai.com/api/docs/guides/image-generation ; https://developers.openai.com/api/docs/guides/text-to-speech ; https://platform.openai.com/docs/guides/speech-to-text ; https://help.openai.com/en/articles/20001152-what-to-know-about-the-sora-discontinuation
- https://ai.google.dev/gemini-api/docs/deprecations ; https://ai.google.dev/gemini-api/docs/pricing ; https://blog.google/innovation-and-ai/technology/developers-tools/introducing-gemini-omni-1-2-flash/ ; https://cloud.google.com/text-to-speech/pricing
- https://www.pexels.com/api/documentation/ ; https://help.pexels.com ; https://pixabay.com/api/docs/
- https://help.heygen.com/en/articles/10060327-heygen-api-pricing-explained ; https://developers.heygen.com/docs/usage-limits ; https://developers.heygen.com/docs/models/avatar-6 ; https://developers.heygen.com/docs/pricing-estimate
- https://www.hedra.com/develop/models/video/hedra-avatar ; https://www.hedra.com/develop/models/video/veo-31 ; https://www.hedra.com/develop/models/video/veed-video-background-removal
- https://sync.so/docs/models/lipsync ; https://sync.so/pricing ; https://sync.so/docs/product/billing

## 9. fal.ai: more of the scene around a video, and something taken out of it

Read 2026-12-23. **Everything here is [B], from search excerpts; the pages themselves could not be opened.** Nothing was tried with a real key. The queue, uploads and errors of fal, and Kling 4 Edit, which does everything longer than 5 seconds, are in `fal-api.md`.

### 9.1 Around it, told what to paint: Luma Ray 3.2 Reframe, `luma/agent/ray/v3.2/reframe`

| Field | |
|---|---|
| `prompt` | string, required: "describes the content to paint into the newly exposed canvas area" |
| `video_url` | string, required, 10 seconds or less |
| `aspect_ratio` | required: `3:4`, `4:3`, `1:1`, `9:16`, `16:9`, `21:9`. No `4:5` |
| `resolution` | `540p` (default), `720p`, `1080p` |
| `duration` | left out, it is as long as the source; `5s` or `10s` override that. We leave it out |
| `source_position` | optional `{x_norm, y_norm, w_norm, h_norm}`, all four or none, as fractions of the new picture. Which corner x and y mean is not said, so we leave it out and the source is fitted in |
| `exr_export` | not needed |

- Answer: `video`, a file.
- **Price, for every source second that has begun:** $0.06 at 540p, $0.12 at 720p, $0.36 at 1080p. fal's own example: 10 s cost $0.60, $1.20 and $3.60. An overview page of fal says $0.03; the page of the model counts.
- fal says that it keeps "the original footage frame-for-frame while controlling resolution and outpainting the surrounding canvas".
- UNCONFIRMED: what becomes of the sound. Luma says of its own product that Reframe preserves the audio, fal says nothing. We send the film without sound and put its own sound back under the result.
- Ray 2 Reframe is gone since 2026-11-05.
- https://fal.ai/models/luma/agent/ray/v3.2/reframe ; the same address with `/api`, `/playground` and `/llms.txt` ; https://lumalabs.ai/ray

### 9.2 Around it, without words: LTX 2.3 Reframe, `fal-ai/ltx-2.3/reframe`

| Field | |
|---|---|
| `video_url` | required, at most 60 seconds; mp4, mov, webm, m4v, gif |
| `aspect_ratio` | `1:1`, `4:5`, `5:4`, `9:16`, `16:9` (default) |
| `resolution` | `720p`, `1080p` (default) |

- Answer: `video`, a file. There is no field for words.
- **Price, for the length of the source:** $0.10 per second at 720p, $0.20 at 1080p.
- LTX says of the same call in its own API: at most 60 seconds and 1,800 pictures, and the source stands in the middle at the largest size that fits. INFERRED: the same holds at fal.
- UNCONFIRMED: what becomes of the sound. Handled as in 9.1.
- LTX 2.5 Reframe exists at the same prices. Its fields could not be established in full, so it is left out.
- https://fal.ai/models/fal-ai/ltx-2.3/reframe ; the same with `/api` ; https://fal.ai/ltx-vfx ; https://docs.ltx.io/api-documentation/api-reference/async-video-generation/submit-video-to-video-reframe

### 9.3 Something out of it: Bria video eraser, `bria/bria_video_eraser/erase/prompt` and `…/erase/keypoints`

| Field | |
|---|---|
| `video_url` | required, shorter than 5 seconds |
| `prompt` | only for `prompt`, required: one short noun ("women"), without a place, a colour or an action |
| `keypoints` | only for `keypoints`, required: a list of **strings**, `["{'x': 765, 'y': 344, 'type': 'positive'}", "{'x': 200, 'y': 200, 'type': 'negative'}"]`, in pixels of the video. `positive` goes, `negative` stays |
| `auto_trim` | default true: cuts to 5 seconds. We send false, except for a film that has 5 seconds to the hair |
| `preserve_audio` | default true |
| `output_container_and_codec` | default `mp4_h264` |

- Answer: `video`, a file.
- **Price:** $0.14 per second of video, for both. The same models also stand under `bria/video/erase/prompt` and `bria/video/erase/keypoints`; we use the two addresses for which the price is given.
- UNCONFIRMED: **which picture the places count in.** We take the first. Bria's own page about masks has a `frame_index` for that, fal does not offer it. This is the first thing to try with a real key.
- UNCONFIRMED at fal: how large a film may be. Bria says elsewhere that at most 750 lines are worked on and that larger ones are made smaller. So fine detail can come back softer, and for a click we send at most 1,280 pixels on the long side, so that the places still fit.
- Left out: `…/erase/mask`, which wants the mask as a film (`mask_video_url`).
- https://fal.ai/models/bria/bria_video_eraser/erase/prompt/llms.txt ; https://fal.ai/models/bria/bria_video_eraser/erase/keypoints/llms.txt ; both with `/api` instead of `/llms.txt` ; https://fal.ai/models/bria/bria_video_eraser/erase/mask/api ; https://fal.ai/models/bria/video/erase/prompt/api ; https://fal.ai/models/bria/video/erase/keypoints/api ; https://fal.ai/learn/devs/bria-video-eraser-prompt-guide ; https://replicate.com/bria/video-erase-object ; https://docs.bria.ai/video-editing/masking-endpoints/mask-by-key-points

### 9.4 What would settle the open points

The type file of fal that `fal-api.md` was made from (`endpoints.ts`, commit `0bc79319`) should hold the fields of all of these. It was not opened for this section.

## 10. Another voice for a recording, and a recording taken apart

Read 2026-12-23. **[B], from search excerpts of the vendors' own pages; the pages themselves could not be opened.** Nothing was tried with a real key.

### 10.1 ElevenLabs Voice Changer, `POST /v1/voice-changer/{voice_id}`

| Field | |
|---|---|
| `audio` | the recording, as a file in a form. At most 300 seconds and under 50 MB |
| `model_id` | `eleven_voice_changer_v2`. Must be sent |
| `voice_settings` | JSON as a string: `stability`, `similarity_boost` |
| `seed` | whole number |
| `remove_background_noise` | default false. Otherwise music and noise are taken for a part of the voice |
| `output_format` | in the address, not in the form |

- Answer: the sound itself. **Price:** $0.12 per minute.
- New since 2026-10-26. The old address `/v1/speech-to-speech/{voice_id}` is on its way out.
- https://elevenlabs.io/docs/api-reference/speech-to-speech/convert ; https://elevenlabs.io/docs/overview/capabilities/voice-changer ; https://elevenlabs.io/pricing/api ; https://elevenlabs.io/docs/changelog/2026/10/26 ; https://elevenlabs.io/docs/changelog/2026/12/14

### 10.2 The same through fal

| Endpoint | Fields | Price |
|---|---|---|
| `fal-ai/elevenlabs/voice-changer` | `audio_url`, `voice` (a name, default "Rachel"), `remove_background_noise`, `output_format` | $0.30 per minute |
| `resemble-ai/chatterboxhd/speech-to-speech` | `source_audio_url`, `target_voice` (Aurora, Blade, Britney, Carl, Cliff, Richard, Rico, Siobhan, Vicky) or `target_voice_audio_url`, `high_quality_audio` | $0.02 per minute |

- Answer of both: `audio`, a file. UNCONFIRMED: how long a recording Chatterbox takes.
- https://fal.ai/models/fal-ai/elevenlabs/voice-changer/api ; https://fal.ai/models/resemble-ai/chatterboxhd/speech-to-speech/api

### 10.3 Into parts: Seed Audio 1.5, `bytedance/seed-audio-1.5/stem-separation`

| Field | |
|---|---|
| `audio_url` | required, 2 to 360 seconds, at most 90 MB |
| `prompt` | optional: which parts to look for, in words |

- Answer: `stems`, a list of `{audio, type, description}`. `type` is `speaker`, `bgm` or `sfx`. How many come back depends on the recording.
- **Price:** $0.05 per minute **for each part that comes back**. The price is therefore known only afterwards. Before, we count three parts, or as many as were named.
- UNCONFIRMED: whether all parts begin at the same moment as the recording. We compare how loud both are from moment to moment and keep the difference with the files (`late`), for every service that gives a sound back. A result that is half a second shorter or longer than what was sent is mentioned in the task list.
- https://fal.ai/models/bytedance/seed-audio-1.5/stem-separation ; https://fal.ai/learn/tools/how-to-use-seed-audio-1-5 ; https://fal.ai/seed-audio-1.5

---

## 11. Free music and sounds: Openverse

Openverse (openverse.org, run by the WordPress project) searches works under open licences. For sound it covers mainly Jamendo (music), Freesound (sounds) and Wikimedia
Commons. **Never tried from here:** the network this was built on refuses `api.openverse.org` and the mirrors of its documentation, so everything below comes from search excerpts and
from what is generally known about it. The code reads every field as optional and says so in plain words when the service does not answer.

- No key. Without an account a page has at most 20 entries and a search ends after 240 of them; too many questions a minute are answered with 429.
- Search: `GET https://api.openverse.org/v1/audio/?q=calm+piano&category=music&license=by,cc0,pdm&page=1&page_size=20`. `category` is `music` or `sound_effect`.
- Answer: `{ result_count, page_count, page_size, page, results: [...] }`. Of each result the code uses `id`, `title`, `creator`, `url` (the file itself), `foreign_landing_url` (its page), `license`, `license_version`,
  `source`, `duration` (**thousandths** of a second) and `genres`.
- One entry: `GET /v1/audio/{id}/`. It is asked for again when something is taken, so that the address and the licence never come from the browser.
- Licences: only `by`, `cc0` and `pdm` are asked for, and anything else in an answer is dropped. `nc` rules out ads, `nd` rules out cutting, and `sa` would put the whole video under the same licence.
- `by` asks for title, maker, licence and the note that it was changed. The check offers to add that line to the post texts or to the picture.
- Nobody checks who uploads there, so a licence can be wrong. The panel says so.

What would settle the open points: one search and one file from a computer that may reach the service. `CUTROOM_OPENVERSE_URL` sends the requests somewhere else.

Sources (search excerpts, 23 December 2026): https://apis.io/apis/openverse/openverse-audio-api/, https://github.com/survos/openverse-client, https://apify.com/logiover/openverse-scraper,
https://make.wordpress.org/openverse/2022/08/11/openverse-api-results-constrained-to-20-pages/, https://make.wordpress.org/openverse/2022/11/16/openverse-now-includes-over-1-million-audio-records/,
https://agentapilist.com/agent-tools/openverse-api/.
