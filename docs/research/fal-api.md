# fal.ai API notes for TypeScript adapters

**Contents, by line number:** Rules that prevent most adapter bugs 21; A. Queue REST protocol 50; B1. Text-to-video and image-to-video 386; B2. Images: text-to-image and editing with reference images 1153; B3. Background removal 1639; B4. Upscaling 1765; B5. Lip-sync and talking avatars 1907; B6. Speech-to-text and caption timing 2077; B7. Text-to-speech 2148; B8. Music 2268; B9. Sound effects 2372; B10. Media utilities 2470; C. Platform rules 2498; D. What I could not confirm 2552; E. Recommended defaults 2586

Read on 2026-12-22. **Nothing here was tested with a live call.** This session's network settings block `fal.ai` and `docs.fal.ai`, so I could not open a raw documentation page either. Every fact below carries one of these tags:

| Tag | Source | How far to trust it |
|---|---|---|
| [TYPES] | `endpoints.ts`, the schema types fal generates from its own OpenAPI, in fal's GitHub repo: branch `chore/update-endpoint-types-2026-12-02`, commit `0bc79319`. Holds 1,338 public, non-deprecated endpoints. | Raw source. Field names, types, enums and required flags are reliable. Some defaults are not (rule 3). |
| [CODE] | Published client code: `@fal-ai/client` 1.11.0, `fal-client` 1.1.1 (Python), `fal` 1.87.0 (Python). | Raw source. |
| [OAS] | A third party's capture of each endpoint's OpenAPI schema and price text on 2026-10-14: `github.com/egocen-vivideo/fal-model-atlas`, commit `7b796c1`. | Raw, but ten weeks old. |
| [WEB] | fal.ai and docs.fal.ai pages, read through web search on 2026-12-22. | I got summaries with short quotes, not the page itself. |
| **INFERRED** | Not read anywhere. My deduction. | Test it before you rely on it. |

- Schema tables are generated from the type file by script, not typed by hand: <https://github.com/fal-ai/fal-js/blob/0bc79319e393c16eb52da33c08f4e9cce1b23c3b/libs/client/src/types/endpoints.ts>
- Everything was read on 2026-12-22. [TYPES] and [OAS] are older snapshots, dated above.
- Each model has a **Source** line naming what I read for it. "Page not read" means fal's page for that endpoint never came up in my searches, so its schema comes from the type file. Use the link to check it.
- Example responses are built from the output types with made-up values. I did not capture them from fal.
- **Before the first paid run**, fetch the live schema of each endpoint you ship and compare it with these tables. No key is needed for this [WEB]: `GET https://api.fal.ai/v1/models?endpoint_id=<id>&expand=openapi-3.0`. The app does this for every model and every setting: Settings, Models, "Compare now" (`apps/server/src/ai/published`).

## Rules that prevent most adapter bugs

1. **Use the `status_url`, `response_url` and `cancel_url` that submit returns.** URLs built from the full model id fail (section A3).
2. **`COMPLETED` does not mean success.** Failed and cancelled requests also end as `COMPLETED`. Check `error` in the status body, then treat a non-2xx from `response_url` as the model's error (A4, A5).
3. **Send every value explicitly.** fal's type file merges endpoints that share a shape and keeps one set of descriptions, so a default can belong to a different model. I compared 96 merged endpoints with the December 2025 version of the file, when they were still separate. 44 now show a different default, for example 28 inference steps instead of 4 on FLUX schnell. None shows a different type or required flag. Doubtful defaults are marked † below.
4. **Some real defaults will surprise you.** Send these yourself:

   | Endpoint | Default | Send |
   |---|---|---|
   | `fal-ai/minimax/speech-2.8-hd`, `-turbo` | `output_format: "hex"` | `"url"` |
   | `bria/video/background-removal/v3` | `background_color: "Black"` | `"Transparent"` |
   | `pixelcut/background-removal`, `pixelcut/product-photo` | `sync_mode: true` (returns a data URI) | `false` |
   | `topaz/upscale/video/precision` | H.265 output | `H264_output: true` for browser playback |
   | `mirelo-ai/sfx2.0/video-to-audio` | `num_samples: 2`, billed per sample | `1` |
   | `fal-ai/sync-lipsync/v3` | `sync_mode: "cut_off"` | the behaviour you want |
   | `fal-ai/heygen/v3/lipsync/speed`, `/precision` | `enable_dynamic_duration: true` (clip length can change) | `false` |
   | `fal-ai/bytedance-upscaler/upscale/video` | `target_fps: 30` | the source frame rate |
   | `sonilo/v1.1/text-to-music` | `duration: 90`, billed per second | the length you need |

5. **`sync_mode` has two meanings.** On sync.so lip-sync it is an enum for audio and video of different lengths. Everywhere else it is a boolean that returns a data URI instead of a URL.
6. **Field names and types for the same idea differ by family.** Duration can be any number, a whole number from a fixed list, `"5"` or `"5s"`. The table in B1 lists the first-frame field, last-frame field, duration type and audio switch for each video endpoint.
7. **Mask colours are not consistent.** White means "edit here" on GPT Image 2.6 and Nano Banana 3. Black means "edit here" on Ideogram 4.6.
8. **Read only `url` as guaranteed on returned files.** Everything else on `File`, `Image` and `VideoFile` is optional. The type file also has name collisions, so do not require the extra fields it lists for `Video` and `Audio` objects.
9. **Save `request_id` before you do anything else.** There is no idempotency key, so a blind resubmit can be billed twice (A8).
10. **Copy output files to your own storage straight away.** fal's pages disagree on how long they last (section C).


---

## A. Queue REST protocol

Sources: [CODE] `queue.js`, `request.js`, `storage.js`, `retry.js`, `response.js` in `@fal-ai/client` 1.11.0 and `client.py` in `fal-client` 1.1.1. [WEB] <https://fal.ai/docs/documentation/model-apis/inference/queue>, <https://fal.ai/docs/api-reference/inference-api>, and the pages named in each part.

### A1. Hosts and authentication

| Purpose | Base URL |
|---|---|
| Queue (use this one) | `https://queue.fal.run` |
| Synchronous calls | `https://fal.run` |
| File uploads | `https://rest.fal.ai` (older code uses `rest.alpha.fal.ai`) |
| Catalogue and prices | `https://api.fal.ai/v1` |
| Returned media | hosts under `fal.media`, such as `v3.fal.media` and `v3b.fal.media` |

- Send `Authorization: Key <FAL_KEY>`. The word is `Key`, not `Bearer` [CODE].
- The key is one string. If it was issued as an id and a secret, join them as `id:secret` [CODE].
- Keep the key on the server. fal's client warns when it finds credentials in a browser [CODE].
- If `queue.fal.run` or `fal.run` cannot be reached at DNS or connect level, fal's clients try once on `queue.falrun.com` or `falrun.com` [CODE]. They do this only when no connection was made, so a job is never sent twice. This is optional.

### A2. Submit

```http
POST https://queue.fal.run/minimax/h3-max-turbo/text-to-video?fal_webhook=https%3A%2F%2Fapp.example.com%2Fhooks%2Ffal
Authorization: Key <FAL_KEY>
Content-Type: application/json
Accept: application/json

{"prompt":"A water bottle on wet slate","prompt_expansion_mode":"balanced","duration":5,"resolution":"768P","aspect_ratio":"9:16"}
```

- The path is the full endpoint id. The body is the model input itself, with no `input` wrapper [CODE].
- `fal_webhook` is optional and goes in the query string, URL-encoded [CODE].

Response [CODE, WEB]:

```json
{
  "status": "IN_QUEUE",
  "request_id": "764cabcf-b745-4b3e-ae38-1200304cf45b",
  "response_url": "https://queue.fal.run/minimax/h3-max-turbo/requests/764cabcf-b745-4b3e-ae38-1200304cf45b",
  "status_url": "https://queue.fal.run/minimax/h3-max-turbo/requests/764cabcf-b745-4b3e-ae38-1200304cf45b/status",
  "cancel_url": "https://queue.fal.run/minimax/h3-max-turbo/requests/764cabcf-b745-4b3e-ae38-1200304cf45b/cancel",
  "queue_position": 0
}
```

Treat `status` as optional here: the sample in fal's queue guide leaves it out [WEB].

Optional request headers:

| Header | Value | Effect | Source |
|---|---|---|---|
| `X-Fal-Request-Start-Timeout` | seconds, more than 1 | Gives up if work has not **started** in time. It does not limit run time. Older name: `X-Fal-Request-Timeout`. | [CODE, WEB] |
| `X-Fal-Queue-Priority` | `normal` or `low` | Can only lower priority. | [CODE, WEB] |
| `X-Fal-No-Retry` | `1` | Turns off the queue's own retries. | [WEB] |
| `X-Fal-Store-IO` | `0` | Does not store the request and response. Results then expire much sooner (A5). | [WEB] |
| `X-Fal-Object-Lifecycle-Preference` | `{"expiration_duration_seconds":604800}` | How long the generated files live. Can also carry `initial_acl`. | [CODE, WEB] |
| `X-Fal-Tags` | `project=abc,env=prod` | Labels usage and cost. At most 10 pairs and 1,024 bytes. Keys match `[a-z0-9._-]`, up to 64 characters. Values are printable ASCII without commas, up to 256 characters. | [CODE] |

`X-Fal-Retry-Config` also exists, but it is ignored on fal's shared model APIs [WEB].

### A3. Follow-up URLs: the sub-path trap

Submit uses the full id. Status, result and cancel use only the first two segments, `{owner}/{alias}` [CODE: `parseEndpointId` in `utils.js`].

| Submit to | Follow-up base |
|---|---|
| `kling/v4/text-to-video` | `kling/v4/requests/{request_id}` |
| `fal-ai/veo3.1/fast/image-to-video` | `fal-ai/veo3.1/requests/{request_id}` |
| `bytedance/seedance-2.5/flash/text-to-video` | `bytedance/seedance-2.5/requests/{request_id}` |
| `fal-ai/z-image/turbo` | `fal-ai/z-image/requests/{request_id}` |
| `workflows/{user}/{name}` | `workflows/{user}/{name}/requests/{request_id}` (prefix kept; same for `comfy/`) |

Using the full id here returns HTTP 405 [WEB]. fal's docs say: "Do not build these URLs yourself. Use the status_url, response_url, and cancel_url fields" [WEB]. Store all three with the job.

| Action | Request |
|---|---|
| Status | `GET {status_url}?logs=1` (`logs=0` for none) |
| Status as server-sent events | `GET {status_url}/stream?logs=1` |
| Result | `GET {response_url}` |
| Cancel | `PUT {cancel_url}` |

### A4. Status

HTTP is 202 while the request waits or runs, and 200 once it has finished [WEB]. Both are normal.

```json
{"status":"IN_QUEUE","request_id":"764cabcf-...","queue_position":2,"response_url":"...","status_url":"...","cancel_url":"..."}
```

```json
{"status":"IN_PROGRESS","request_id":"764cabcf-...","logs":[{"message":"Denoising 40%","level":"INFO","source":"USER","timestamp":"2026-12-22T15:04:05.123Z"}],"response_url":"...","status_url":"...","cancel_url":"..."}
```

```json
{"status":"COMPLETED","request_id":"764cabcf-...","logs":[],"metrics":{"inference_time":1.54},"response_url":"...","status_url":"...","cancel_url":"..."}
```

| Status | Extra fields |
|---|---|
| `IN_QUEUE` | `queue_position`, counting from 0. Only sent in this state. |
| `IN_PROGRESS` | `logs` |
| `COMPLETED` | `logs`, `metrics.inference_time` (may be `null` or missing), and `error` plus `error_type` **only if it failed** |

- There are only three statuses [CODE]. There is no `FAILED` or `CANCELLED`. The docs say: "COMPLETED is the final state. A failed or cancelled request also has the status COMPLETED." [WEB]
- Log `level` is one of `STDERR`, `STDOUT`, `ERROR`, `INFO`, `WARN`, `DEBUG` [CODE].
- fal's client polls after 250 ms, multiplies the wait by 1.05 each time up to 10 s, adds up to 20% jitter either way, and starts again from 250 ms when the status changes [CODE].

### A5. Result

`GET {response_url}` returns the model's output as the whole body, with no wrapper. The id is in the `x-fal-request-id` response header [CODE].

- If the model failed, this call returns the model's own HTTP status and error body (A7).
- If you call too early, the body is `{"detail":"Request is still in progress"}`. I could not read the HTTP code for this case; 202 is **INFERRED**. Poll the status first, and do not treat this body as output.
- `X-Fal-Billable-Units` may be present. It is the number of units charged, not dollars, and only some models report it [WEB].
- How long the result can be fetched [WEB]: with storage on (the default), for the storage period, which one page gives as 90 days and another as 30. With `X-Fal-Store-IO: 0`, 1 hour, or 6 minutes for larger results (one page says from 10 KB, another says from 1 MB). After that it returns 404.

### A6. Cancel

`PUT {cancel_url}` with no body [WEB: <https://fal.ai/docs/api-reference/inference-api/queue/cancel>].

| HTTP | Body | Meaning |
|---|---|---|
| 200 | `{"status":"OK"}` | It was still queued. It will never run. |
| 202 | `{"status":"CANCELLATION_REQUESTED"}` | It was running. It may still finish. |
| 400 | `{"status":"ALREADY_COMPLETED"}` | It finished before the cancel arrived. |
| 404 | `{"status":"NOT_FOUND"}` | Unknown id, or it belongs to another account. |

After a 202, keep polling until `COMPLETED`, then check whether a result exists. Whether a cancelled run is billed is not documented.

### A7. Errors: three body shapes

**Shape 1: platform error.** Something went wrong around the model [WEB: <https://fal.ai/docs/documentation/model-apis/request-errors>].

```json
{"detail":"Request timed out before a runner picked it up","error_type":"request_timeout"}
```

| HTTP | `error_type` | Retry? |
|---|---|---|
| 504 | `request_timeout`, `startup_timeout` | Yes, unless you set the start timeout yourself |
| 503 | `runner_scheduling_failure`, `runner_connection_timeout`, `runner_disconnected`, `runner_connection_refused`, `runner_connection_error` | Yes |
| 502 | `runner_incomplete_response` | Yes |
| 500 | `runner_server_error`, `internal_error` | Yes, with care |
| 499 | `client_disconnected`, `client_cancelled` | No |
| 400 | `bad_request` | No |

- The same value is repeated in the `X-Fal-Error-Type` header [CODE, WEB].
- `X-Fal-Needs-Retry: 1` marks a failure that a retry can fix [WEB].
- A 504 with `x-fal-request-timeout-type: user` means your own start timeout ran out. Do not retry it [CODE].

**Shape 2: model error.** `detail` is an array, usually with HTTP 422 [WEB: <https://fal.ai/docs/documentation/model-apis/errors>; field list confirmed in CODE].

```json
{
  "detail": [
    {
      "loc": ["body", "prompt"],
      "msg": "The content could not be processed because it was flagged by a content checker.",
      "type": "content_policy_violation",
      "url": "https://docs.fal.ai/errors#content_policy_violation",
      "input": {"prompt": "..."},
      "categories": ["violence"]
    }
  ]
}
```

**Shape 3: older bodies.** `detail` can be a plain string on a 422, or the whole body can be a bare array [CODE, WEB]. Handle both.

Branch on `type`, never on `msg`. Treat a `type` you do not know as a 422 that must not be retried [WEB].

| `type` | HTTP | Retry? | Show the user |
|---|---|---|---|
| `content_policy_violation` | 422 | No | Change the prompt or the image |
| `no_media_generated` | 422 | No | The model returned nothing; change the prompt |
| `missing`, `value_error`, `one_of`, `greater_than`, `greater_than_equal`, `less_than`, `less_than_equal`, `multiple_of`, `sequence_too_short`, `sequence_too_long`, `feature_not_supported` | 422 | No | Adapter bug or a limit; log `loc` and `ctx` |
| `image_too_small`, `image_too_large`, `image_load_error`, `unsupported_image_format`, `face_detection_error` | 422 | No | Problem with the image |
| `file_download_error` | 422 | No | fal could not fetch the URL you sent |
| `file_too_large` | 422 | No | `ctx.max_size` is the limit in bytes |
| `audio_duration_too_long`, `audio_duration_too_short`, `unsupported_audio_format` | 422 | No | Problem with the audio |
| `video_duration_too_long`, `video_duration_too_short`, `unsupported_video_format` | 422 | No | Problem with the video |
| `generation_timeout` | 504 | Sometimes | Took too long |
| `internal_server_error` | 500 | Sometimes | Try again |
| `downstream_service_error`, `downstream_service_unavailable` | 500 | Sometimes | The model's own provider failed |

This is not every type. The page lists about 40 and I could not read them all [WEB].

### A8. Retries, billing and idempotency

- **The queue retries for you.** It retries connection errors, 503 and 504, up to 10 attempts. One fal page adds 429. It does not retry other 4xx, 500 or 502 by default, though one FAQ says otherwise [WEB].
- **fal's client retries** 429, 502, 503 and 504 up to 3 times, starting at 1 s and doubling. For status checks it allows 5 retries and also retries 500 [CODE].
- **Billing on failure:** 5xx failures are not charged. A 422 may be charged if the model had already used GPU time. Time in the queue is free [WEB].
- **No idempotency key.** Submit has none in the docs or in either client. `Idempotency-Key` exists only on the endpoint that deletes stored payloads [WEB]. So:
  - Write the job row first, submit once, then store `request_id` and the three URLs in the same step.
  - If submit times out without a response, you cannot know whether the job started. To find out, tag each submit with your job id (`X-Fal-Tags`) and look it up with `GET https://api.fal.ai/v1/models/requests/by-endpoint`, which filters by endpoint, status and time and covers the last 24 hours by default [WEB]. Whether it returns tags is **INFERRED**.

### A9. Webhooks

Source [WEB]: <https://docs.fal.ai/model-apis/model-endpoints/webhooks>, <https://fal.ai/docs/documentation/model-apis/inference/webhooks>.

Success:

```json
{"request_id":"764cabcf-...","gateway_request_id":"764cabcf-...","status":"OK","payload":{"video":{"url":"https://v3.fal.media/files/example/clip.mp4"}}}
```

Failure (`payload` holds the model's error body when there is one):

```json
{"request_id":"764cabcf-...","gateway_request_id":"764cabcf-...","status":"ERROR","error":"Invalid status code: 422","payload":{"detail":[{"loc":["body","prompt"],"msg":"...","type":"content_policy_violation"}]}}
```

Finished, but the output could not be put in the webhook. Fetch it from `response_url`:

```json
{"request_id":"764cabcf-...","gateway_request_id":"764cabcf-...","status":"OK","payload":null,"payload_error":"..."}
```

- Reply 2xx within 15 seconds and do the work afterwards. Later attempts are given 120 seconds.
- fal retries on a timeout, a network error, 4xx or 5xx. A 3xx counts as a permanent failure. The webhooks page says up to 31 retries while the result is stored, about an hour. Another fal guide says 10 retries over 2 hours.
- The same event can arrive twice. Deduplicate on `request_id`.
- Keep a slow poll running as a backup for lost webhooks.

**Verify the signature.** Four headers are required: `X-Fal-Webhook-Request-Id`, `X-Fal-Webhook-User-Id`, `X-Fal-Webhook-Timestamp` (Unix seconds) and `X-Fal-Webhook-Signature` (hex). The signature is Ed25519 over these four lines joined by `\n`: request id, user id, timestamp, and the SHA-256 of the **raw** body in hex. Public keys are at `https://rest.fal.ai/.well-known/jwks.json`. Accept the request if any key verifies it, reject timestamps more than 5 minutes off, and cache the keys for at most 24 hours.

I ran this function in Node 22 against keys I generated, not against a real fal webhook:

```ts
import { createHash, createPublicKey, verify } from "node:crypto";

const JWKS_URL = "https://rest.fal.ai/.well-known/jwks.json";
let cache: { keys: { x: string }[]; at: number } | undefined;

async function falKeys(): Promise<{ x: string }[]> {
  if (!cache || Date.now() - cache.at > 24 * 3_600_000) {
    const res = await fetch(JWKS_URL);
    if (!res.ok) throw new Error(`Could not load fal webhook keys: HTTP ${res.status}`);
    cache = { keys: (await res.json()).keys, at: Date.now() };
  }
  return cache.keys;
}

/** rawBody must be the exact bytes received, before any JSON parsing. */
export async function isFalWebhook(headers: Headers, rawBody: Uint8Array): Promise<boolean> {
  const id = headers.get("x-fal-webhook-request-id");
  const user = headers.get("x-fal-webhook-user-id");
  const time = headers.get("x-fal-webhook-timestamp");
  const signature = headers.get("x-fal-webhook-signature");
  if (!id || !user || !time || !signature) return false;
  // Written this way round so that a non-numeric timestamp is rejected too.
  if (!(Math.abs(Date.now() / 1000 - Number(time)) <= 300)) return false;

  const bodyHash = createHash("sha256").update(rawBody).digest("hex");
  const message = Buffer.from([id, user, time, bodyHash].join("\n"), "utf8");
  return (await falKeys()).some(({ x }) => {
    const key = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x }, format: "jwk" });
    return verify(null, message, key, Buffer.from(signature, "hex"));
  });
}
```

Do not confuse this with `X-Fal-Signature`, an HMAC that belongs to fal's log drains [WEB].

### A10. Upload a file without fal's client

**Files up to about 90 MB: two calls** [CODE: `storage.js`].

```http
POST https://rest.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3
Authorization: Key <FAL_KEY>
Content-Type: application/json
Accept: application/json

{"content_type":"image/png","file_name":"bottle.png"}
```

```json
{"upload_url":"https://...signed...","file_url":"https://v3.fal.media/files/example/bottle.png"}
```

```http
PUT <upload_url>
Content-Type: image/png

<raw bytes>
```

- Do **not** send the `Authorization` header on the `PUT`. The URL is already signed.
- Pass `file_url` to the model.
- To make the file expire, add this header to the first call: `X-Fal-Object-Lifecycle: {"expiration_duration_seconds":604800}`. This name differs from the one used on submit (`X-Fal-Object-Lifecycle-Preference`).
- The browser can do the `PUT` itself if your server makes the first call. That storage allows cross-origin uploads is **INFERRED**.

**Larger files: multipart** [CODE]. fal's JavaScript client switches above 90 MiB, its Python client above 100 MiB.

1. `POST https://rest.fal.ai/storage/upload/initiate-multipart?storage_type=fal-cdn-v3` with the same headers and body. It returns the same two fields.
2. Split the file into 10 MiB parts. For part `n`, counting from 1, `PUT` the bytes to the `upload_url` with `/{n}` added to its **path**, before the query string. Read `etag` from the JSON body, or from the `etag` header if the body has none.
3. `POST` to the `upload_url` with `/complete` added to its path, `Content-Type: application/json`, and this body:

```json
{"parts":[{"partNumber":1,"etag":"\"abc\""},{"partNumber":2,"etag":"\"def\""}]}
```

**Size limits.** I found no documented maximum for this upload route. Each model has its own input limit, listed in section B.

### A11. Base64 data URIs

Accepted in place of a file URL, for example `data:image/png;base64,...`. The docs advise uploading anything above a few KB instead, and I found no documented cap [WEB: <https://fal.ai/docs/documentation/model-apis/fal-cdn>]. Some models set their own: `mirelo-ai/sfx2.0/video-to-audio` takes at most 8 MB [TYPES]. Upload everything in practice.

If you send your own URL instead, it must be reachable without login or custom headers [WEB].


---

## B. Models

How to read the tables:

- "On" says which endpoint has the field, when a table covers several.
- `string (URL)` also accepts a data URI (A11).
- A `*` marks a required field in nested types and outputs.
- † marks a default I could not confirm for that endpoint. Send the value yourself.
- "Speed" is fal's own published figure. Where I write "not published", I found none.

**Shared output types** [TYPES]

| Type | Guaranteed | Optional |
|---|---|---|
| `File` | `url` | `content_type`, `file_name`, `file_size` (bytes), `file_data` |
| `Image`, `ImageFile` | `url` | the same without `file_data`, plus `width`, `height` |
| `VideoFile` | `url` | `content_type`, `file_name`, `file_size`, plus `duration`, `fps`, `width`, `height`, `num_frames` |

**`image_size`** takes a preset name or `{"width": 1080, "height": 1920}`. The presets are `square_hd` (1024x1024), `square`, `portrait_4_3`, `portrait_16_9`, `landscape_4_3` and `landscape_16_9`. I read the pixel size of `square_hd` only, so send width and height when exact pixels matter.

---

### B1. Text-to-video and image-to-video

Prices are US dollars per second of output.

| Family | About 720p | 1080p | Length | Largest size | Native audio | Speed, 10 s clip |
|---|---|---|---|---|---|---|
| Kling 4.0 | $0.157 | $0.235 | 3-30 s | 4K ($0.549) | Always on, stereo | 244 s |
| Kling 4.0 Flash | $0.094 | - | 3-20 s | 720p | Always on (**INFERRED** for Flash) | not published |
| MiniMax H3 Max | $0.08 (768P) | $0.16 | 0.92-15 s | 1080P | Always on | 2.46 s of inference for a 5 s 768P clip |
| MiniMax H3 Max Turbo | $0.04 (768P) | $0.08 | 0.92-15 s | 1080P | Always on | 1.54 s of inference for a 5 s 768P clip |
| HappyWan | $0.10 | $0.20 | 2-45 s | 1080p | On by default, can be turned off | not published |
| Wan 3.0 | $0.10 | $0.20 | 2-30 s | 1080p | On by default, can be turned off | 180 s |
| FLUX 3 Max | $0.17 | $0.29 | 5-20 s | 4K (upscaled) | On by default, can be turned off | 12.45 s of inference |
| Seedance 2.6 | about $0.49 | about $1.21 | 4-30 s | 4K | On by default, can be turned off | not published (2.5: 278 s) |
| Seedance 2.5 Flash | about $0.30 | - | 4-30 s | 720p | On by default, can be turned off | not published |
| LTX-2.5 Fast | $0.09 | $0.13 | 6-20 s | 2160p ($0.30) | On by default, can be turned off | not published |
| LTX-2.5 Pro | $0.12 | $0.17 | 6-10 s | 1080p | On by default, can be turned off | not published |
| Grok Imagine 1.5 Lite | $0.03 | $0.14 | 1-15 s | 1080p | On unless turned off | not published |
| Grok Imagine 1.5 | $0.14 | $0.25 | 1-15 s | 1080p | On unless turned off | not published |
| Gemini Omni Flash 1.2 | $0.082 | $0.123 | 3-10 s | 4K ($0.246) | Always on | 47 s (version 1.1) |
| PixVerse V7 | $0.071 | $0.142 | 3-60 s | 2K ($0.266) | Optional, same price | not published |
| Luma Ray 3.2 | $0.20 t2v, $0.06 i2v | $0.40 t2v, $0.24 i2v | 5 or 10 s | 1080p | None | not published |
| Veo 3.1 | $0.20, $0.40 with audio | same | 4, 6 or 8 s | 4K | On by default, can be turned off | not published |

Sources: prices from fal's model pages and guides [WEB], except Grok and Luma [OAS]. Wan 3.0, LTX and Veo appear in both. Lengths from [TYPES] and [OAS], or [WEB] for models newer than those files. Speeds from <https://fal.ai/learn/tools/fastest-ai-video-generation-models> [WEB].

**Not available:** Sora 2 is gone. OpenAI shut it down on 2026-09-24, and fal's ids returned 404 on 2026-11-04 according to a third-party repository. fal's documentation pages for it are still up. Runway has no endpoint on fal [TYPES]. Hailuo is still callable as `fal-ai/minimax/hailuo-2.3/{standard,pro}/...`, but it has no audio field and MiniMax's newer line is H3.

#### Field differences between video endpoints

Generated from [TYPES]. Build one mapping per row.

| Family | First frame (i2v) | Last frame (i2v) | `duration` in JSON | `resolution` values | `aspect_ratio` on i2v | Audio switch | `seed` input |
|---|---|---|---|---|---|---|---|
| Kling 4.0 | `start_image_url`\* | `end_image_url` | number, 3-30 | `"720p"`, `"1080p"`, `"4k"` | none | none | none |
| Kling 4.0 Flash | `start_image_url`\* | none | number, 3-20 | only `"720p"` | none | none | none |
| H3 Max, H3 Max Turbo | `image_url` | `end_image_url` | number, 0.92-15 | `"480P"`, `"768P"`, `"1080P"` | none | none | t2v and i2v |
| Wan 3.0 | `start_image_url`\* | `end_image_url` | number, 2-30, or `null` | `"480p"`, `"720p"`, `"1080p"` | `"adaptive"`, `"16:9"`, `"4:3"`, `"1:1"`, `"3:4"`, `"9:16"` | `audio` | t2v and i2v |
| FLUX 3 Max | `image_url`\* | `end_image_url` | integer, `5` to `20` | `"720p"`, `"1080p"`, `"2K"`, `"4K"` | yes, 8 values | `generate_audio` | t2v and i2v |
| LTX-2.5 Fast | `image_url`\* | `end_image_url` | integer, `6` to `20` (even only), or `"auto"` | `"720p"`, `"1080p"`, `"1440p"`, `"2160p"` | `"auto"`, `"16:9"`, `"9:16"` | `generate_audio` | none |
| LTX-2.5 Pro | `image_url`\* | `end_image_url` | integer, `6`, `8`, `10`, or `"auto"` | `"720p"`, `"1080p"` | `"auto"`, `"16:9"`, `"9:16"` | `generate_audio` | none |
| Grok Imagine 1.5 | `image_url`\* | `end_image_url` | number, 1-15 | `"480p"`, `"720p"`, `"1080p"` | none | `generate_audio` | none |
| Gemini Omni Flash 1.2 | `image_url`\* | `end_image_url` | number, 3-10 (**INFERRED** from 1.1) | `"360p"`, `"720p"`, `"1080p"`, `"4k"` | `"16:9"`, `"9:16"` | none | none |
| Seedance 2.5 Flash | `image_url`\* | `end_image_url` | string, `"4"` to `"30"`, or `"auto"` | `"480p"`, `"720p"` | only `"auto"` | `generate_audio` | none |
| PixVerse V6 | `image_url`\* | none | number, 1-15 | `"360p"`, `"540p"`, `"720p"`, `"1080p"` | none | `generate_audio_switch` | t2v and i2v |
| Luma Ray 3.2 | `image_url` | `end_image_url` | string, `"5s"`, `"10s"` | `"540p"`, `"720p"`, `"1080p"` | `"3:4"`, `"4:3"`, `"1:1"`, `"9:16"`, `"16:9"`, `"21:9"` | none | none |
| Veo 3.1 | `image_url`\* | none | string, `"4s"`, `"6s"`, `"8s"` | `"720p"`, `"1080p"`, `"4k"` | `"auto"`, `"16:9"`, `"9:16"` | `generate_audio` | t2v and i2v |
| Kling 3 (older) | `start_image_url`\* | `end_image_url` | string, `"3"` to `"15"` | no field | none | `generate_audio` | none |
| Hailuo 2.3 (older) | `image_url`\* | none | string, `"6"`, `"10"` | no field | none | none | none |

Kling 4.5 preview, Seedance 2.6, HappyWan and PixVerse V7 are newer than the type file. Their fields are in their own sections.

---

#### Kling 4.0

- **Endpoints:** `kling/v4/text-to-video`, `kling/v4/image-to-video`
- **Price:** $0.157/s at 720p, $0.235/s at 1080p, $0.549/s at 4K. HDR costs extra: fal's example is $2.745 for 5 s of 4K, or $3.135 with HDR [WEB].
- **Audio:** two-channel stereo, with lip sync. There is no field to turn it off [WEB, TYPES].
- **Speed:** 244 s for a 10 s clip [WEB].
- **Source:** [TYPES], [WEB] <https://fal.ai/models/kling/v4/text-to-video>, <https://fal.ai/models/kling/v4/image-to-video>, <https://fal.ai/learn/tools/kling-api>. Read 2026-12-22.

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `start_image_url` | i2v | string (URL) | **yes** | - | First frame. At most 30 MB, at least 300 px per side, width/height between 0.4 and 2.5. |
| `aspect_ratio` | t2v | `"16:9"`, `"9:16"`, `"1:1"`, `"4:3"`, `"3:4"`, `"21:9"` | no | `"16:9"` | Aspect ratio of the generated video. |
| `duration` | all | number | no | `5` | Video duration in seconds (3-30). |
| `hdr` | all | boolean | no | - | Whether to output 10-bit HDR instead of SDR. Supported at 1080p and 4k only, and billed on top of the base rate. |
| `multi_prompt` | all | KlingV4Shot[] | no | - | Per-shot prompts for multi-shot generation. The video duration is the sum of the shot durations. |
| `prompt` | all | string | no | - | t2v: Send `prompt` or `multi_prompt`. i2v: Optional. Leave both out to animate the frames without a prompt. |
| `resolution` | all | `"720p"`, `"1080p"`, `"4k"` | no | `"1080p"` | Output resolution. |
| `end_image_url` | i2v | string (URL) | no | - | Image to use as the last frame of the video. |
| `middle_image_urls` | i2v | string[] | no | - | Ordered keyframes between the first and last frames (max 8). |

Nested types:
- `KlingV4Shot`: `duration`: number = `5` (Shot duration in seconds.); `prompt`\*: string (The prompt for this shot.)

The image-to-video output follows the input image, so there is no `aspect_ratio`. Send whole seconds; whether fractions are accepted was not read.

Output: `video`\*: File

Request to `kling/v4/text-to-video`:

```json
{"prompt":"Slow push-in on a matte black water bottle on wet slate, soft morning light","duration":5,"resolution":"1080p","aspect_ratio":"9:16"}
```

Request to `kling/v4/image-to-video`:

```json
{"start_image_url":"https://example.com/bottle.png","prompt":"The camera circles the bottle as mist drifts past","duration":5,"resolution":"1080p"}
```

Response from `kling/v4/image-to-video`:

```json
{"video":{"url":"https://v3.fal.media/files/example/clip.mp4","content_type":"video/mp4","file_name":"clip.mp4","file_size":9812345}}
```

**Flash** (`kling/v4/flash/text-to-video`, `kling/v4/flash/image-to-video`): $0.094/s, 720p only, 3-20 s. `prompt` is required for text-to-video and optional for image-to-video. There is no `end_image_url`, `multi_prompt` or `hdr`.

**Keeping a product consistent** (`kling/v4/reference-to-video`): pass up to 10 `image_urls` and up to 7 `elements`, and name them in the prompt as `@Image1` or `@Element1`. With images only, the price is the same as above. With a video input it is $0.094/s at 720p and $0.141/s at 1080p, but fal counts input plus output seconds and applies a minimum: 10 s at 1080p costs at least $2.82 [WEB].

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `aspect_ratio` | `"auto"`, `"16:9"`, `"9:16"`, `"1:1"`, `"4:3"`, `"3:4"`, `"21:9"` | no | `"16:9"` | Aspect ratio of the generated video. 'auto' adapts it to the references. |
| `duration` | number | no | `5` | Video duration in seconds (3-30). |
| `elements` | KlingV4Element[] | no | - | Characters/objects, referenced as @Element1, @Element2, ... (max 7). Up to 3 elements may carry a voice_id and up to 3 may be video elements. |
| `end_image_url` | string (URL) | no | - | Optional image to use as the last frame. Counts toward the image reference limit. |
| `hdr` | boolean | no | - | Whether to output 10-bit HDR instead of SDR. Supported at 1080p and 4k only, and billed on top of the base rate. |
| `image_urls` | string[] | no | - | Reference images, referenced as @Image1, @Image2, ... (max 10). |
| `keep_audio` | boolean | no | - | Keep the original audio of the first reference video (@Video1) instead of generating new audio. Cannot be combined with voices. |
| `middle_image_urls` | string[] | no | - | Optional ordered keyframes between the first and last frames (max 8). Count toward the image reference limit. |
| `multi_prompt` | KlingV4Shot[] | no | - | Per-shot prompts for multi-shot generation. The video duration is the sum of the shot durations. |
| `prompt` | string | no | - | Text prompt. Reference inputs as @Image1, @Video1, @Element1, etc. Either prompt or multi_prompt must be provided. |
| `resolution` | `"720p"`, `"1080p"`, `"4k"` | no | `"1080p"` | Output resolution. |
| `start_image_url` | string (URL) | no | - | Optional image to use as the first frame. Counts toward the image reference limit. |
| `video_urls` | string[] | no | - | Reference videos (3-30s each, 30s combined with element videos), referenced as @Video1, @Video2, ... (max 5). |
| `voice_ids` | string[] | no | - | Voices referenced in the prompt as @Voice1, @Voice2, ... (max 3, including voices bound to elements). Create one with https://fal.ai/models/fal-ai/kling-video/create-voice |

Nested types:
- `KlingV4Element`: `frontal_image_url`: string (URL) (The frontal image of the element (main view).); `reference_image_urls`: string[] (Additional views of the element from different angles (1-3).); `video_url`: string (URL) (A video of the element, used instead of images (3-8s).); `voice_id`: string (Voice bound to this element. Create one with https://fal.ai/models/fal-ai/kling-video/create-voice)
- `KlingV4Shot`: `duration`: number = `5` (Shot duration in seconds.); `prompt`\*: string (The prompt for this shot.)

Request to `kling/v4/reference-to-video`:

```json
{"prompt":"A runner grabs @Element1 from a gym bench and drinks","elements":[{"frontal_image_url":"https://example.com/bottle-front.png","reference_image_urls":["https://example.com/bottle-side.png"]}],"duration":5,"resolution":"1080p","aspect_ratio":"9:16"}
```

The response has the same shape as image-to-video.

**Editing existing footage with a prompt** (`kling/v4/video-to-video/edit`): `prompt` and `video_url` are required. The source must be 3-30 s, at most 300 MB, and at least 700 px on each side. `keep_audio: true` keeps the original sound. The price is the video-input rate above. The response has the same shape as image-to-video.

Request to `kling/v4/video-to-video/edit`:

```json
{"prompt":"Turn the plain wall behind the speaker in @Video1 into a sunlit cafe","video_url":"https://example.com/founder.mp4","resolution":"1080p","keep_audio":true}
```

---

#### MiniMax H3 Max and H3 Max Turbo

- **Endpoints:** `minimax/h3-max/text-to-video`, `minimax/h3-max/image-to-video`, `minimax/h3-max-turbo/text-to-video`, `minimax/h3-max-turbo/image-to-video`
- **Price per second (480P / 768P / 1080P):** H3 Max $0.05 / $0.08 / $0.16. Turbo $0.025 / $0.04 / $0.08 [WEB].
- **Length:** the October schema accepts 0.92 to 15 s [OAS]; the model page advertises 5 to 15 s [WEB]. Test short clips before you offer them. The file can run up to about 0.7 s longer than you asked [TYPES], so trim it on the timeline.
- **Audio:** always generated. `target_audio_url` swaps in your own track.
- **Speed:** 1.54 s of inference for a 5 s 768P Turbo clip, 2.46 s for H3 Max [WEB]. Queue time is extra.
- **Source:** [TYPES], [OAS], [WEB] <https://fal.ai/models/minimax/h3-max-turbo/image-to-video>, <https://fal.ai/minimax-h3-max>. Read 2026-12-22. Page not read: <https://fal.ai/models/minimax/h3-max-turbo/text-to-video>.

All four endpoints have the same field names, types and enums. The Turbo defaults for `duration` and `resolution` are confirmed [OAS].

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | all | string | **yes** | - | Text prompt for video generation |
| `prompt_expansion_mode` | all | string | **yes** | `"balanced"` | How much effort to spend rewriting the prompt before generation. 'disabled' skips prompt expansion. 'balanced' returns in about a second. 'quality' spends up to ~30s on a richer prompt. |
| `aspect_ratio` | t2v | `"21:9"`, `"16:9"`, `"4:3"`, `"1:1"`, `"3:4"`, `"9:16"` | no | `"16:9"` | The aspect ratio of the generated video. |
| `duration` | all | number | no | `5` | Video length in seconds. The output can run up to about 0.7 s longer than requested. Use at least 2 s with target_audio_url. |
| `enable_safety_checker` | all | boolean | no | `true` | Leave on. |
| `resolution` | all | `"480P"`, `"768P"`, `"1080P"` | no | `"768P"` | The native generation resolution, or 1080P latent refinement from a native 768P source. |
| `seed` | all | number | no | - | Integer for repeatable output. |
| `sync_mode` | all | boolean | no | - | `true` returns the file as a data URI and keeps it out of request history. Send `false`. |
| `target_audio_url` | all | string (URL) | no | - | Audio of at least 2 s and at most 15 MB that replaces the generated soundtrack. Longer clips lose their end; shorter ones are padded with silence. |
| `end_image_url` | i2v | string (URL) | no | - | Optional URL of the image to use as the last frame. It may be provided alone for end-only keyframe generation; in that case the output canvas follows this image. |
| `image_url` | i2v | string (URL) | no | - | First frame. The output takes this image's shape. With no image at all, the request runs as 16:9 text-to-video. |

- Resolutions use a **capital P**: `"768P"`. Every other family uses a small `p`.
- fal's types mark `prompt_expansion_mode` as required although it has a default. Always send it.

Output: `expanded_prompt`: string; `timings`: unknown; `video`\*: File

Request to `minimax/h3-max-turbo/text-to-video`:

```json
{"prompt":"Hand drops ice into a glass, macro, bright studio","prompt_expansion_mode":"balanced","duration":5,"resolution":"768P","aspect_ratio":"9:16"}
```

Request to `minimax/h3-max-turbo/image-to-video`:

```json
{"prompt":"Steam rises and the label catches the light","prompt_expansion_mode":"balanced","image_url":"https://example.com/mug.png","duration":5,"resolution":"768P"}
```

Response from `minimax/h3-max-turbo/image-to-video`:

```json
{"video":{"url":"https://v3.fal.media/files/example/clip.mp4","content_type":"video/mp4","file_name":"clip.mp4","file_size":3812345},"expanded_prompt":"Macro shot of steam rising from a ceramic mug...","timings":{"inference":1.54}}
```

**Keeping a product consistent** (`minimax/h3-max/reference-to-video`): the same price per second as H3 Max. The first 4,096 reference tokens are free and more cost $0.02 per 1,000. A square image is 1,024 tokens, so four square product photos add nothing [OAS]. Source: [TYPES], [OAS], [WEB] <https://fal.ai/models/minimax/h3-max/reference-to-video>. Read 2026-12-22.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `prompt` | string | **yes** | - | Refer to the files by type and order: `Image 1`, `Video 1`, `Audio 1`. |
| `prompt_expansion_mode` | string | **yes** | `"balanced"` | How much effort to spend rewriting the prompt before generation. 'disabled' skips prompt expansion. 'balanced' returns in about a second. 'quality' spends up to ~30s on a richer prompt. |
| `aspect_ratio` | `"adaptive"`, `"21:9"`, `"16:9"`, `"4:3"`, `"1:1"`, `"3:4"`, `"9:16"` | no | `"adaptive"` | The aspect ratio of the generated video. |
| `duration` | number | no | `5` | Video length in seconds. The output can run up to about 0.7 s longer than requested. Use at least 2 s with target_audio_url. |
| `enable_safety_checker` | boolean | no | `true` | Leave on. |
| `end_image_url` | string (URL) | no | - | Last frame. The video ends on it. |
| `image_url` | string (URL) | no | - | First frame. The video opens on it, and the output takes its shape. |
| `middle_frame_time` | number | no | - | Seconds from the start for the middle image. |
| `middle_image_url` | string (URL) | no | - | Image to pass through at `middle_frame_time`. Needs first and last images, and 480P or 768P. |
| `reference_audio_urls` | string[] | no | - | Audio clips: `Audio 1`, `Audio 2` in the prompt. 2 to 15 s each, 15 s in total. |
| `reference_conditions` | ReferenceCondition[] | no | - | The same references as one ordered list. Do not combine with the `reference_*_urls` fields. |
| `reference_image_urls` | string[] | no | - | Subject or style images: `Image 1`, `Image 2` in the prompt. At most 12 files across images, videos and audio. |
| `reference_video_urls` | string[] | no | - | Motion clips: `Video 1`, `Video 2` in the prompt. 2 to 15 s each, 15 s in total. |
| `resolution` | `"480P"`, `"768P"`, `"1080P"` | no | `"768P"` | 1080P is refined from a 768P render. |
| `seed` | number | no | - | Integer for repeatable output. |
| `sync_mode` | boolean | no | - | `true` returns the file as a data URI and keeps it out of request history. Send `false`. |
| `target_audio_url` | string (URL) | no | - | Audio of at least 2 s and at most 15 MB that replaces the generated soundtrack. Not with reference audio. |

Nested types:
- `ReferenceCondition`: `type`\*: `"image"`, `"video"`, `"audio"` (Reference modality. Cross-modality list order is semantic.); `url`\*: string (URL of the reference media.)

Output: the same as above, plus `seed`\*: number and `reference_tokens`: number.

Request to `minimax/h3-max/reference-to-video`:

```json
{"prompt":"A hand lifts the bottle from Image 1 out of an ice bucket, macro","prompt_expansion_mode":"balanced","reference_image_urls":["https://example.com/bottle-front.png","https://example.com/bottle-side.png"],"duration":5,"resolution":"768P","aspect_ratio":"9:16"}
```

Response from `minimax/h3-max/reference-to-video`:

```json
{"video":{"url":"https://v3.fal.media/files/example/clip.mp4","content_type":"video/mp4"},"seed":42,"reference_tokens":2048}
```

The Turbo version, `minimax/h3-max-turbo/reference-to-video`, costs the same [WEB] and has no first, middle or last frame fields [TYPES].

---

#### HappyWan (Alibaba) [WEB only]

- **Endpoints:** `alibaba/happy-wan/text-to-video`, `alibaba/happy-wan/image-to-video`. Also `/reference-to-video`, `/edit-video`, `/extend-video`, `/prime/text-to-video` and `/prime/reference-to-video`.
- **Price per second (480p / 720p / 1080p):** $0.05 / $0.10 / $0.20. Prime, the faster tier: $0.068 / $0.14 / $0.28.
- **Speed:** not published.
- **Source:** [WEB] <https://fal.ai/models/alibaba/happy-wan/text-to-video/api>, <https://fal.ai/models/alibaba/happy-wan/text-to-video/llms.txt>, <https://fal.ai/models/alibaba/happy-wan/image-to-video/llms.txt>. Read 2026-12-22.

This family launched after the type file was made. I read the fields below through search. The llms.txt and API pages agree with each other.

| Field | On | Type / allowed values | Required | Default |
|---|---|---|---|---|
| `prompt` | all | string | **yes** | - |
| `start_image_url` | i2v | string (URL) | no | - |
| `end_image_url` | i2v | string (URL) | no | - |
| `resolution` | all | `"480p"`, `"720p"`, `"1080p"` | no | `"1080p"` |
| `duration` | all | integer 2-45, or `null` to let the model choose | no | `5` |
| `aspect_ratio` | all | `"adaptive"`, `"21:9"`, `"16:9"`, `"4:3"`, `"1:1"`, `"3:4"`, `"9:16"` | no | `"adaptive"` |
| `audio` | all | boolean | no | `true` |
| `enable_safety_checker` | all | boolean | no | `true` |

- Both image fields are optional, but text-to-video is the endpoint for no image at all.
- One fal guide says the maximum is 720p. The API page lists 1080p as the default, and the model page prices it, so I used that.
- The schema lists no `seed` and no `actual_prompt`, unlike Wan 3.0.

Output: `video`\*: file object; `duration`\*: number.

Request to `alibaba/happy-wan/image-to-video`:

```json
{"prompt":"She lifts the serum to the light and smiles","start_image_url":"https://example.com/model.png","resolution":"1080p","duration":5,"aspect_ratio":"adaptive","audio":true}
```

Response from `alibaba/happy-wan/image-to-video`:

```json
{"video":{"url":"https://v3.fal.media/files/example/clip.mp4","content_type":"video/mp4"},"duration":5.0}
```

---

#### Wan 3.0

- **Endpoints:** `alibaba/wan-3.0/text-to-video`, `alibaba/wan-3.0/image-to-video`
- **Price per second (480p / 720p / 1080p):** $0.05 / $0.10 / $0.20 [OAS, WEB].
- **Length:** 2-30 s [OAS]. **Speed:** 180 s for a 10 s clip [WEB].
- **Source:** [TYPES], [OAS], [WEB] <https://fal.ai/models/alibaba/wan-3.0/text-to-video/api>, <https://fal.ai/models/alibaba/wan-3.0/image-to-video/api>. Read 2026-12-22.

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | t2v | string | **yes** | - | Text prompt for the generated video. |
| `start_image_url` | i2v | string (URL) | **yes** | - | First frame of the generated video. |
| `aspect_ratio` | all | `"adaptive"`, `"16:9"`, `"4:3"`, `"1:1"`, `"3:4"`, `"9:16"` | no | `"adaptive"` | Output aspect ratio, or adaptive selection. |
| `audio` | all | boolean | no | `true` | Include generated audio. |
| `duration` | all | number | no | `5` | Output duration in seconds. Set to null for smart duration, which lets the model pick a length from the prompt and reference media. |
| `enable_prompt_expansion` | all | boolean | no | `true` | Enable intelligent prompt rewriting. Disabling it can save roughly 20-60 seconds of latency but is likely to degrade generation quality. |
| `enable_safety_checker` | all | boolean | no | `true` | Leave on. Relaxing it needs account authorization. |
| `enable_thinking` | all | boolean | no | - | Enable enhanced reasoning before generation. |
| `resolution` | all | `"480p"`, `"720p"`, `"1080p"` | no | `"1080p"` | Output video resolution tier. |
| `seed` | all | number | no | - | Integer for repeatable output. |
| `end_image_url` | i2v | string (URL) | no | - | Last frame of the generated video. Requires start_image_url. |
| `prompt` | i2v | string | no | - | Text prompt describing the motion to generate. |

Output: `actual_prompt`: string; `duration`\*: number; `seed`\*: number; `video`\*: VideoFile

Request to `alibaba/wan-3.0/text-to-video`:

```json
{"prompt":"Drone shot over a surfboard on empty sand at dawn","aspect_ratio":"9:16","resolution":"720p","duration":5,"audio":true}
```

Request to `alibaba/wan-3.0/image-to-video`:

```json
{"start_image_url":"https://example.com/board.png","prompt":"The tide reaches the board","aspect_ratio":"adaptive","resolution":"720p","duration":5,"audio":false}
```

Response from `alibaba/wan-3.0/image-to-video`:

```json
{"video":{"url":"https://v3.fal.media/files/example/clip.mp4","content_type":"video/mp4","width":720,"height":1280,"fps":24,"duration":5.0},"duration":5.0,"seed":184467,"actual_prompt":"Gentle waves roll in..."}
```

---

#### FLUX 3 Max

- **Endpoints:** `blackforestlabs/flux-3-max/text-to-video`, `blackforestlabs/flux-3-max/image-to-video`
- **Price:** $0.17/s at 720p, $0.29/s at 1080p [WEB]. I did not read the 2K and 4K prices.
- **Speed:** 12.45 s of inference for a 10 s clip [WEB]. That excludes prompt expansion, decoding and upload.
- **Source:** [TYPES], [WEB] <https://fal.ai/models/blackforestlabs/flux-3-max/text-to-video>, <https://fal.ai/models/blackforestlabs/flux-3-max/image-to-video>. Read 2026-12-22.

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | all | string | **yes** | - | What should happen in the video. |
| `image_url` | i2v | string (URL) | **yes** | - | URL of the image the video starts from (PNG, JPEG, or WebP). |
| `aspect_ratio` | all | `"auto"`, `"21:9"`, `"2:1"`, `"16:9"`, `"4:3"`, `"1:1"`, `"3:4"`, `"9:16"` | no | `"auto"` | Aspect ratio of the generated video. `auto` uses 16:9 for text prompts and follows the first image otherwise. |
| `duration` | all | `5`, `6`, `7`, `8`, `9`, `10`, `11`, `12`, `13`, `14`, `15`, `16`, `17`, `18`, `19`, `20` | no | `5` | Duration of the generated video in seconds. |
| `generate_audio` | all | boolean | no | `true` | Whether to generate audio for the video. |
| `reasoning_level` | all | `"low"`, `"high"` | no | `"high"` | How much effort the harness spends reasoning about the given prompt. Higher reasoning effort means slower generation time. |
| `resolution` | all | `"720p"`, `"1080p"`, `"2K"`, `"4K"` | no | `"720p"` | Resolution of the generated video. `1080p`, `2K` (1440p) and `4K` (2160p) are upscaled from the 720p generation; exact dimensions depend on the aspect ratio. |
| `seed` | all | number | no | - | Integer for repeatable output. |
| `end_image_url` | i2v | string (URL) | no | - | Optional URL of the image used as the last frame of the video (PNG, JPEG, or WebP). |

Output: `seed`\*: number; `timings`: unknown; `video`\*: VideoFile

Request to `blackforestlabs/flux-3-max/text-to-video`:

```json
{"prompt":"Sneaker lands in a puddle, slow motion, splash freezes","duration":5,"resolution":"720p","aspect_ratio":"9:16","generate_audio":true}
```

Request to `blackforestlabs/flux-3-max/image-to-video`:

```json
{"prompt":"The laces tighten by themselves","image_url":"https://example.com/sneaker.png","duration":5,"resolution":"720p","aspect_ratio":"auto","generate_audio":true}
```

Response from `blackforestlabs/flux-3-max/image-to-video`:

```json
{"video":{"url":"https://v3.fal.media/files/example/clip.mp4","content_type":"video/mp4","duration":5.0,"fps":24,"width":720,"height":1280,"num_frames":120},"seed":42,"timings":{"inference":6.2}}
```

---

#### LTX-2.5 (Lightricks)

- **Endpoints:** `lightricks/ltx-2.5/{text,image}-to-video/{fast,pro}`. The tier comes last.
- **Price per second:** Fast $0.09 at 720p, $0.13 at 1080p, $0.19 at 1440p, $0.30 at 2160p. Pro $0.12 at 720p, $0.17 at 1080p. Audio included [OAS]. A current fal guide gives the same prices [WEB].
- **Speed:** not published.
- **Source:** [TYPES], [OAS]. Read 2026-12-22. Pages not read: <https://fal.ai/models/lightricks/ltx-2.5/text-to-video/fast>, <https://fal.ai/models/lightricks/ltx-2.5/image-to-video/fast>.

Fast tier:

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | all | string | **yes** | - | The prompt to use for the generated video |
| `image_url` | i2v | string (URL) | **yes** | - | The URL of the start image to use for the generated video. |
| `aspect_ratio` | t2v | `"16:9"`, `"9:16"` | no | `"16:9"` | The aspect ratio of the generated video |
| `camera_motion` | all | `"dolly_in"`, `"dolly_out"`, `"dolly_left"`, `"dolly_right"`, `"jib_up"`, `"jib_down"`, `"static"`, `"focus_shift"` | no | - | Optional camera motion applied to the generated video. |
| `duration` | all | `6`, `8`, `10`, `12`, `14`, `16`, `18`, `20`, `"auto"` | no | `"auto"` | More than 10 s only at 720p or 1080p with 24 or 25 fps. `"auto"` lets the model choose. |
| `fps` | all | `24`, `25`, `48`, `50` | no | `25` | The frames per second of the generated video. |
| `generate_audio` | all | boolean | no | `true` | Whether to generate audio for the generated video |
| `resolution` | all | `"720p"`, `"1080p"`, `"1440p"`, `"2160p"` | no | `"1080p"` | The resolution of the generated video. |
| `aspect_ratio` | i2v | `"auto"`, `"16:9"`, `"9:16"` | no | `"auto"` | The aspect ratio of the generated video. If 'auto', the aspect ratio will be determined automatically based on the input image. |
| `end_image_url` | i2v | string (URL) | no | - | The URL of the end image to use for the generated video. When provided, generates a transition video between start and end frames. |

Pro differs in three fields: `duration` is `6`, `8`, `10` or `"auto"`; `fps` is `24`, `25` or `50`; `resolution` is `"720p"` or `"1080p"`.

- The shortest clip is 6 s, and only even lengths are allowed. Durations are JSON numbers.
- `"auto"` leaves the length, and so the price, to the model. Send a number.

Output: `video`\*: VideoFile

Request to `lightricks/ltx-2.5/text-to-video/fast`:

```json
{"prompt":"Barista pours latte art, close up, handheld","duration":6,"resolution":"1080p","aspect_ratio":"9:16","fps":25,"generate_audio":true}
```

Request to `lightricks/ltx-2.5/image-to-video/fast`:

```json
{"image_url":"https://example.com/latte.png","prompt":"The foam settles and steam curls up","duration":6,"resolution":"1080p","aspect_ratio":"auto","fps":25,"generate_audio":true}
```

Response from `lightricks/ltx-2.5/image-to-video/fast`:

```json
{"video":{"url":"https://v3.fal.media/files/example/clip.mp4","content_type":"video/mp4","duration":6.0,"fps":25,"width":1080,"height":1920,"num_frames":150}}
```

---

#### Grok Imagine Video 1.5 and Lite (xAI)

- **Endpoints:** `xai/grok-imagine-video/v1.5/lite/text-to-video`, `xai/grok-imagine-video/v1.5/lite/image-to-video`. Drop `/lite` for the full model.
- **Price per second (480p / 720p / 1080p):** Lite $0.02 / $0.03 / $0.14. Full $0.08 / $0.14 / $0.25. Each input image adds $0.01 [OAS].
- **Length:** 1-15 s [OAS]. **Speed:** not published.
- **Source:** [TYPES], [OAS], [WEB] <https://fal.ai/models/xai/grok-imagine-video/v1.5/lite/image-to-video>. Read 2026-12-22. Page not read: <https://fal.ai/models/xai/grok-imagine-video/v1.5/lite/text-to-video>.

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | all | string | **yes** | - | What should happen in the video. |
| `image_url` | i2v | string (URL) | **yes** | - | URL of the input image for video generation. |
| `aspect_ratio` | t2v | `"16:9"`, `"4:3"`, `"3:2"`, `"1:1"`, `"2:3"`, `"3:4"`, `"9:16"`, `"21:9"`, `"5:2"` | no | `"16:9"`† | Aspect ratio of the generated video. |
| `duration` | all | number | no | `6` | Video duration in seconds. |
| `enable_safety_checker` | all | boolean | no | `true`† | Leave on. Relaxing it needs account authorization. |
| `generate_audio` | all | boolean | no | - | Whether to generate audio. When unset, xAI's default applies (audio included). |
| `resolution` | all | `"480p"`, `"720p"`, `"1080p"` | no | `"720p"` | Resolution of the output video. |
| `end_image_url` | i2v | string (URL) | no | - | URL of an image to pin as the exact last frame. Supported on Grok Imagine Video 1.5 (not Lite). Billed as an additional input image. |
| `keyframes` | i2v | XAIVideoKeyframe[] | no | - | Up to 4 images pinned at exact times strictly inside the clip. Supported on Grok Imagine Video 1.5 (not Lite). Each is billed as an additional input image. |

Nested types:
- `XAIVideoKeyframe`: `image_url`\*: string (URL) (URL of the image to pin at `timestamp`.); `timestamp`\*: number (Time in seconds at which the image is pinned. Must be strictly between 0 and the video duration.)

† Default copied from a sibling model in fal's type file, not confirmed for this endpoint. Send the value yourself.

`end_image_url` and `keyframes` are in the Lite type but work only on the full model.

Output: `video`\*: VideoFile

Request to `xai/grok-imagine-video/v1.5/lite/text-to-video`:

```json
{"prompt":"Cat knocks a snack bag off a counter, phone footage","duration":5,"resolution":"720p","aspect_ratio":"9:16","generate_audio":true}
```

Request to `xai/grok-imagine-video/v1.5/lite/image-to-video`:

```json
{"prompt":"The bag tips and spills","image_url":"https://example.com/snack.png","duration":5,"resolution":"720p","generate_audio":true}
```

Response from `xai/grok-imagine-video/v1.5/lite/image-to-video`:

```json
{"video":{"url":"https://v3.fal.media/files/example/clip.mp4","content_type":"video/mp4","duration":5.0,"fps":24,"width":720,"height":1280}}
```

---

#### Gemini Omni Flash 1.2 (Google)

- **Endpoints:** `google/gemini-omni-flash/v1.2/text-to-video`, `google/gemini-omni-flash/v1.2/image-to-video`. Also `/reference-to-video`, `/edit`, `/extend` and `/upscale`.
- **Price per second:** $0.0273 at 360p, $0.0819 at 720p, $0.1229 at 1080p, $0.2457 at 4K, plus small token charges. Audio included [WEB].
- **Length:** 3-10 s, read on version 1.1 [OAS]; **INFERRED** for 1.2. **Speed:** 47 s for a 10 s clip on version 1.1 [WEB].
- **Source:** [TYPES], [WEB] <https://fal.ai/models/google/gemini-omni-flash/v1.2/reference-to-video>. Read 2026-12-22. Pages not read: <https://fal.ai/models/google/gemini-omni-flash/v1.2/text-to-video>, <https://fal.ai/models/google/gemini-omni-flash/v1.2/image-to-video>.

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | all | string | **yes** | - | What should happen in the video. |
| `image_url` | i2v | string (URL) | **yes** | - | URL of the first frame to animate. |
| `aspect_ratio` | all | `"16:9"`, `"9:16"` | no | `"16:9"`† | The aspect ratio of the generated video. |
| `duration` | all | number | no | `8`† | The duration of the generated video, in seconds. |
| `resolution` | all | `"360p"`, `"720p"`, `"1080p"`, `"4k"` | no | `"720p"`† | The resolution of the generated video. |
| `end_image_url` | i2v | string (URL) | no | - | Optional URL of the end frame. When provided, the model interpolates between the two images in their listed order. |

† Default copied from a sibling model in fal's type file, not confirmed for this endpoint. Send the value yourself.

There is no audio field, no seed and no square format.

Output: `video`\*: File

Request to `google/gemini-omni-flash/v1.2/text-to-video`:

```json
{"prompt":"Founder talks to camera in a bakery, warm light","duration":8,"resolution":"720p","aspect_ratio":"9:16"}
```

Request to `google/gemini-omni-flash/v1.2/image-to-video`:

```json
{"prompt":"She breaks the loaf open and steam escapes","image_url":"https://example.com/baker.png","duration":8,"resolution":"720p","aspect_ratio":"9:16"}
```

Response from `google/gemini-omni-flash/v1.2/image-to-video`:

```json
{"video":{"url":"https://v3.fal.media/files/example/clip.mp4","content_type":"video/mp4","file_name":"clip.mp4","file_size":5812345}}
```

---

#### Seedance 2.5 Flash and Seedance 2.6 (ByteDance)

**Seedance 2.5 Flash**

- **Endpoints:** `bytedance/seedance-2.5/flash/text-to-video`, `bytedance/seedance-2.5/flash/image-to-video`, `bytedance/seedance-2.5/flash/reference-to-video`
- **Price:** about $0.1345/s at 480p and $0.3024/s at 720p [WEB: <https://fal.ai/seedance-2.5>]. Audio does not change the price [TYPES].
- **Speed:** not published for Flash. Seedance 2.5 took 278 s for a 10 s clip [WEB].
- **Source:** [TYPES]. Read 2026-12-22. Pages not read: <https://fal.ai/models/bytedance/seedance-2.5/flash/text-to-video>, <https://fal.ai/models/bytedance/seedance-2.5/flash/image-to-video>.

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | t2v | string | **yes** | - | The text prompt used to generate the video |
| `image_url` | i2v | string (URL) | **yes** | - | The URL of the starting frame image to animate. Supported formats: JPEG, PNG, WebP, BMP, TIFF, GIF, HEIC, HEIF. Max 30 MB. |
| `aspect_ratio` | t2v | `"auto"`, `"21:9"`, `"16:9"`, `"4:3"`, `"1:1"`, `"3:4"`, `"9:16"` | no | `"auto"` | The aspect ratio of the generated video. Use 16:9 for landscape, 9:16 for portrait/vertical, 1:1 for square, 21:9 for ultrawide cinematic, or auto to let the model decide. |
| `bitrate_mode` | all | `"standard"`, `"high"` | no | `"standard"` | Output bitrate mode. 'high' requests a higher-quality, larger-file encode from the model; 'standard' uses the default bitrate. |
| `codec` | all | `"auto"`, `"H264"`, `"H265"` | no | `"auto"` | `"H264"` is the safe choice for browser playback. |
| `duration` | all | `"auto"`, `"4"`, `"5"`, `"6"`, `"7"`, `"8"`, `"9"`, `"10"`, `"11"`, `"12"`, `"13"`, `"14"`, `"15"`, `"16"`, `"17"`, `"18"`, `"19"`, `"20"`, `"21"`, `"22"`, `"23"`, `"24"`, `"25"`, `"26"`, `"27"`, `"28"`, `"29"`, `"30"` | no | `"auto"` | Duration of the video in seconds. Supports 4 to 30 seconds, or auto to let the model decide based on the prompt. |
| `end_user_id` | all | string | no | - | The unique user ID of the end user. |
| `generate_audio` | all | boolean | no | `true` | Whether to generate synchronized audio for the video, including sound effects, ambient sounds, and lip-synced speech. The cost of video generation is the same regardless of whether audio is generated or not. |
| `output_format` | all | `"mp4"`, `"mov"` | no | `"mp4"` | Output video format. 'mp4' is broadly compatible with browsers, mobile devices and media players. 'mov' targets professional post-production such as color grading, keying and compositing, but may not be supported by all players. |
| `resolution` | all | `"480p"`, `"720p"` | no | `"720p"` | Video resolution - 480p for faster generation, 720p for quality. |
| `return_last_frame` | all | boolean | no | - | If true, also return the last frame of the generated video as an image. |
| `aspect_ratio` | i2v | string | no | `"auto"` | The aspect ratio of the generated video. Always "auto" for image-to-video |
| `end_image_url` | i2v | string (URL) | no | - | Last frame. JPEG, PNG, WebP, BMP, TIFF, GIF, HEIC or HEIF, up to 30 MB. |
| `prompt` | i2v | string | no | - | The text prompt describing the desired motion and action for the video. |

- `duration` is a **string**: `"5"`, not `5`.
- `"auto"` lets the model choose up to 30 s, which you pay for. Send a number as a string.
- `seed` comes back in the output, but neither endpoint accepts one.

Output: `draft_id`: string; `last_frame`: File; `seed`\*: number; `video`\*: File

Request to `bytedance/seedance-2.5/flash/text-to-video`:

```json
{"prompt":"Three quick cuts of a jacket shedding rain","duration":"5","resolution":"720p","aspect_ratio":"9:16","generate_audio":true,"output_format":"mp4"}
```

Request to `bytedance/seedance-2.5/flash/image-to-video`:

```json
{"image_url":"https://example.com/jacket.png","prompt":"Rain beads and rolls off the shoulder","duration":"5","resolution":"720p","aspect_ratio":"auto","generate_audio":true,"output_format":"mp4"}
```

Response from `bytedance/seedance-2.5/flash/image-to-video`:

```json
{"video":{"url":"https://v3.fal.media/files/example/clip.mp4","content_type":"video/mp4"},"seed":90210}
```

**Seedance 2.6** [WEB only]

- **Endpoints:** `bytedance/seedance-2.6/text-to-video`, `/image-to-video`, `/reference-to-video`, plus `/flash/...` versions at 720p and 1080p.
- **Price:** per 1,000 tokens: $0.0226 at 720p, $0.0248 at 1080p, $0.0100 at 4K. Tokens are height x width x seconds x 24 / 1024. My arithmetic for 16:9: about $0.49/s at 720p, $1.21/s at 1080p, $1.94/s at 4K. **Flash price not found.**
- **Source:** [WEB] <https://fal.ai/models/bytedance/seedance-2.6/text-to-video/api>, <https://fal.ai/models/bytedance/seedance-2.6/image-to-video>. Read 2026-12-22.

| Field | On | Type / allowed values | Required | Default |
|---|---|---|---|---|
| `prompt` | all | string | t2v **yes**, i2v no | - |
| `image_url` | i2v | string (URL) | **yes** | - |
| `end_image_url` | i2v | string (URL) | no | - |
| `resolution` | all | `"720p"`, `"1080p"`, `"4k"` | no | `"720p"` |
| `duration` | all | `"auto"` or 4 to 30. That these are strings is **INFERRED** from 2.5 | no | `"auto"` |
| `aspect_ratio` | t2v | `"auto"`, `"21:9"`, `"16:9"`, `"4:3"`, `"1:1"`, `"3:4"`, `"9:16"` | no | `"auto"` |
| `generate_audio` | all | boolean | no | `true` |
| `bitrate_mode` | i2v; t2v **INFERRED** | `"standard"`, `"high"` | no | `"standard"` |
| `codec` | i2v; t2v **INFERRED** | `"auto"`, `"H264"`, `"H265"` | no | `"auto"` |
| `output_format` | i2v; t2v **INFERRED** | `"mp4"`, `"mov"` | no | `"mp4"` |
| `return_last_frame` | i2v; t2v **INFERRED** | boolean | no | `false` |

Output: `video`: file; `seed`: number; `last_frame`: file, or `null` unless you asked for it.

Request to `bytedance/seedance-2.6/text-to-video`:

```json
{"prompt":"Watch face catches sunrise, extreme close up","duration":"5","resolution":"720p","aspect_ratio":"9:16","generate_audio":true}
```

Request to `bytedance/seedance-2.6/image-to-video`:

```json
{"image_url":"https://example.com/watch.png","prompt":"The second hand sweeps as light moves across the dial","duration":"5","resolution":"720p","generate_audio":true}
```

Response from `bytedance/seedance-2.6/image-to-video`:

```json
{"video":{"url":"https://v3.fal.media/files/example/clip.mp4","content_type":"video/mp4"},"seed":90210,"last_frame":null}
```

---

#### Kling 4.5 preview [WEB only]

- **Endpoints:** `kling/v4.5-preview/text-to-video`, `kling/v4.5-preview/image-to-video`, `kling/v4.5-preview/draft-to-video`
- **Price per second:** text-to-video $0.049 for a 480p draft, $0.197 at 1080p. Image-to-video $0.066 draft, $0.246 at 1080p.
- **Source:** [WEB] <https://fal.ai/kling-4.5>, <https://fal.ai/models/kling/v4.5-preview/text-to-video>, <https://fal.ai/models/kling/v4.5-preview/image-to-video>. Read 2026-12-22.

It is a preview, and I could not read the image-to-video field names. Do not write that adapter from these notes.

| Field (text-to-video) | Type / allowed values | Default |
|---|---|---|
| `prompt` (treat as required) | string, up to 52,000 characters | - |
| `duration` | integer 3-45, or `null` to take the length from the prompt | `10` |
| `resolution` | `"480p"` (draft), `"1080p"` | `"1080p"` |
| `aspect_ratio` | `"auto"`, `"16:9"`, `"9:16"`, `"1:1"`, `"4:3"`, `"3:4"`, `"21:9"` | `"16:9"` |
| `enable_safety_checker` | boolean | `true` |

Output: `video`; for 480p drafts also `draft_id` and `draft_expires_at` (Unix milliseconds). Within 14 days, `/draft-to-video` renders the same take at 1080p. Its input field name was not read. Image-to-video takes a start frame, an end frame or both. The page's form is labelled "Start Image Url", so `start_image_url` and `end_image_url` are likely, but both are **INFERRED**.

Request to `kling/v4.5-preview/text-to-video`:

```json
{"prompt":"One-take walk through a flower shop to the counter","duration":10,"resolution":"480p","aspect_ratio":"9:16"}
```

Response from `kling/v4.5-preview/text-to-video`:

```json
{"video":{"url":"https://v3.fal.media/files/example/draft.mp4","content_type":"video/mp4"},"draft_id":"drf_example","draft_expires_at":1799160000000}
```

---

#### PixVerse V6 and V7

**V6** (`fal-ai/pixverse/v6/text-to-video`, `fal-ai/pixverse/v6/image-to-video`)

- **Price per second:** 720p $0.045 without audio, $0.060 with. 1080p $0.090 and $0.115 [OAS].
- **Speed:** not published.
- **Source:** [TYPES], [OAS]. Read 2026-12-22. Pages not read: <https://fal.ai/models/fal-ai/pixverse/v6/text-to-video>, <https://fal.ai/models/fal-ai/pixverse/v6/image-to-video>.

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | all | string | **yes** | - | At most 2,048 bytes in UTF-8. Emoji and accented letters use more than one. |
| `image_url` | i2v | string (URL) | **yes** | - | URL of the image to use as the first frame |
| `aspect_ratio` | t2v | `"16:9"`, `"4:3"`, `"1:1"`, `"3:4"`, `"9:16"`, `"2:3"`, `"3:2"`, `"21:9"` | no | `"16:9"`† | The aspect ratio of the generated video |
| `duration` | all | number | no | `5` | The duration of the generated video in seconds. v6 supports values from 1 to 15 seconds |
| `enable_safety_checker` | all | boolean | no | `true`† | Leave on. Relaxing it needs account authorization. |
| `generate_audio_switch` | all | boolean | no | - | Enable audio generation (BGM, SFX, dialogue) |
| `generate_multi_clip_switch` | all | boolean | no | - | Enable multi-clip generation with dynamic camera changes |
| `negative_prompt` | all | string | no | `""`† | Same limit as `prompt`. |
| `resolution` | all | `"360p"`, `"540p"`, `"720p"`, `"1080p"` | no | `"720p"` | The resolution of the generated video |
| `seed` | all | number | no | - | Integer for repeatable output. |
| `style` | all | `"anime"`, `"3d_animation"`, `"clay"`, `"comic"`, `"cyberpunk"` | no | - | The style of the generated video |
| `thinking_type` | all | `"enabled"`, `"disabled"`, `"auto"` | no | - | Prompt optimization mode: 'enabled' to optimize, 'disabled' to turn off, 'auto' for model decision |

† Default copied from a sibling model in fal's type file, not confirmed for this endpoint. Send the value yourself.

Output: `video`\*: File

Request to `fal-ai/pixverse/v6/text-to-video`:

```json
{"prompt":"Clay-style burger assembles itself","duration":5,"resolution":"720p","aspect_ratio":"9:16","generate_audio_switch":true}
```

Request to `fal-ai/pixverse/v6/image-to-video`:

```json
{"prompt":"The burger spins once and stops","image_url":"https://example.com/burger.png","duration":5,"resolution":"720p","generate_audio_switch":true}
```

Response from `fal-ai/pixverse/v6/image-to-video`:

```json
{"video":{"url":"https://v3.fal.media/files/example/clip.mp4","content_type":"video/mp4"}}
```

**V7** (`pixverse/v7/text-to-video`, `/image-to-video`, `/reference-to-video`): $0.036/s at 480p, $0.071 at 720p, $0.142 at 1080p, $0.266 at 2K, 3-60 s. Audio is optional and costs nothing extra [WEB: <https://fal.ai/models/pixverse/v7/image-to-video>]. **I could not read its input schema.** Fetch the live schema before writing the adapter.

---

#### Luma Ray 3.2

- **Endpoints:** `luma/agent/ray/v3.2/text-to-video`, `luma/agent/ray/v3.2/image-to-video`
- **Price per 5 s clip (540p / 720p / 1080p):** text-to-video $0.50 / $1 / $2, and double for 10 s. Image-to-video $0.15 / $0.30 / $1.20 [OAS].
- **Audio:** none. **Speed:** not published.
- **Source:** [TYPES], [OAS]. Read 2026-12-22. Pages not read: <https://fal.ai/models/luma/agent/ray/v3.2/text-to-video>, <https://fal.ai/models/luma/agent/ray/v3.2/image-to-video>.

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | all | string | **yes** | - | What should happen in the video. |
| `aspect_ratio` | all | `"3:4"`, `"4:3"`, `"1:1"`, `"9:16"`, `"16:9"`, `"21:9"` | no | `"16:9"` | Aspect ratio of the generated video. |
| `duration` | all | `"5s"`, `"10s"` | no | `"5s"` | On i2v, `"10s"` needs `keyframes` and `keyframe_indexes`. It does not work with one `image_url`. |
| `enable_safety_checker` | all | boolean | no | `true` | Leave on. Relaxing it needs account authorization. |
| `exr_export` | all | boolean | no | - | Also export an EXR file alongside the MP4. Requires hdr=true and HDR access. |
| `hdr` | all | boolean | no | - | HDR MP4. Needs HDR access on the account and 720p or 1080p. Not with `loop`; on t2v, not with `"10s"`. |
| `loop` | all | boolean | no | - | Seamless loop. Not with HDR, an end frame or keyframes; on t2v, only at `"5s"`. |
| `resolution` | all | `"540p"`, `"720p"`, `"1080p"` | no | `"540p"` | Resolution of the generated video. Higher resolutions cost more. |
| `end_image_url` | i2v | string (URL) | no | - | Optional URL of an image used as the last frame. When set, the model interpolates between image_url and end_image_url. Cannot be combined with keyframes. |
| `image_url` | i2v | string (URL) | no | - | URL of the image used as the first frame of the video. Provide either image_url (optionally with end_image_url) or keyframes — the two anchoring modes are mutually exclusive. |
| `keyframe_indexes` | i2v | number[] | no | - | Output-frame positions (duration x 24fps: 5s -> 0-120, 10s -> 0-240) where each keyframes[i] is anchored. Non-negative, unique, and the same length as keyframes. |
| `keyframes` | i2v | string[] | no | - | 1 to 64 image URLs, with `keyframe_indexes` of the same length. Not with `image_url`, `end_image_url` or `loop`. |

- Image-to-video at 10 s works only with `keyframes`, not with one `image_url`.
- `resolution` defaults to `"540p"`.

Output: `exr_file`: File; `video`\*: File

Request to `luma/agent/ray/v3.2/text-to-video`:

```json
{"prompt":"Perfume bottle on silk, slow dolly","duration":"5s","resolution":"720p","aspect_ratio":"9:16"}
```

Request to `luma/agent/ray/v3.2/image-to-video`:

```json
{"prompt":"The silk ripples","image_url":"https://example.com/perfume.png","duration":"5s","resolution":"720p","aspect_ratio":"9:16"}
```

Response from `luma/agent/ray/v3.2/image-to-video`:

```json
{"video":{"url":"https://v3.fal.media/files/example/clip.mp4","content_type":"video/mp4"}}
```

---

#### Veo 3.1 (Google): do not use as a default

fal posted this notice on the endpoints: "This endpoint will be deprecated on November 17, 2026" [OAS, seen 2026-10-14]. The endpoints were still in the 2026-12-02 catalogue and their pages are still up, so the current state is unclear. Check `metadata.status` through the API before you offer it.

- **Endpoints:** `fal-ai/veo3.1`, `fal-ai/veo3.1/image-to-video`, `fal-ai/veo3.1/first-last-frame-to-video`; the same under `fal-ai/veo3.1/fast` and `fal-ai/veo3.1/lite`
- **Price per second, without / with audio:** Standard $0.20 / $0.40 (4K $0.40 / $0.60). Fast $0.10 / $0.15 (4K $0.30 / $0.35). Lite 720p $0.03 / $0.05, 1080p $0.05 / $0.08 [OAS, WEB].
- **Speed:** not published.
- **Source:** [TYPES], [OAS], [WEB] <https://fal.ai/models/fal-ai/veo3.1>, <https://fal.ai/models/fal-ai/veo3.1/image-to-video>. Read 2026-12-22.

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | all | string | **yes** | - | The text prompt describing the video you want to generate |
| `image_url` | i2v | string (URL) | **yes** | - | URL of the input image to animate. Should be 720p or higher resolution in 16:9 or 9:16 aspect ratio. If the image is not in 16:9 or 9:16 aspect ratio, it will be cropped to fit. |
| `first_frame_url` | first-last | string (URL) | **yes** | - | URL of the first frame of the video |
| `last_frame_url` | first-last | string (URL) | **yes** | - | URL of the last frame of the video |
| `aspect_ratio` | t2v | `"16:9"`, `"9:16"` | no | `"16:9"` | Only 16:9 and 9:16 are supported. |
| `auto_fix` | all | boolean | no | `true` (t2v); - (i2v, first-last) | Whether to automatically attempt to fix prompts that fail content policy or other validation checks by rewriting them. |
| `duration` | all | `"4s"`, `"6s"`, `"8s"` | no | `"8s"` | The duration of the generated video. |
| `generate_audio` | all | boolean | no | `true` | Whether to generate audio for the video. |
| `negative_prompt` | all | string | no | - | A negative prompt to guide the video generation. |
| `resolution` | all | `"720p"`, `"1080p"`, `"4k"` | no | `"720p"` | The resolution of the generated video. |
| `safety_tolerance` | all | `"1"`, `"2"`, `"3"`, `"4"`, `"5"`, `"6"` | no | `"4"` | The safety tolerance level for content moderation. 1 is the most strict (blocks most content), 6 is the least strict. |
| `seed` | all | number | no | - | Integer for repeatable output. |
| `aspect_ratio` | i2v, first-last | `"auto"`, `"16:9"`, `"9:16"` | no | `"auto"` | Only 16:9 and 9:16 are supported. |

Lite has no `"4k"`. `auto_fix` rewrites prompts that fail the content check. Set it to `false` if the user must see the prompt that was used.

Output: `video`\*: File

Request to `fal-ai/veo3.1`:

```json
{"prompt":"Chef plates a dessert, whispering to camera","duration":"8s","resolution":"1080p","aspect_ratio":"9:16","generate_audio":true,"auto_fix":false}
```

Request to `fal-ai/veo3.1/image-to-video`:

```json
{"prompt":"The sauce drips in slow motion","image_url":"https://example.com/dessert.png","duration":"8s","resolution":"1080p","aspect_ratio":"9:16","generate_audio":true,"auto_fix":false}
```

Response from `fal-ai/veo3.1/image-to-video`:

```json
{"video":{"url":"https://v3.fal.media/files/example/clip.mp4","content_type":"video/mp4"}}
```


---

### B2. Images: text-to-image and editing with reference images

| Model | Text-to-image price | Edit price | Reference images | Mask | Transparent output |
|---|---|---|---|---|---|
| GPT Image 2.6 (Sunburst, Flare) | 1024x1024: low $0.025, medium $0.043, high $0.053, xhigh $0.094, max $0.211, plus prompt tokens | the same, plus input image tokens | up to 16 | white = edit | yes |
| Nano Banana 3 | about $0.040 at 1K, $0.059 at 2K, $0.133 at 4K, $0.400 at 8K, plus prompt and thinking tokens | the same, plus input image tokens | no limit stated | white = edit | yes |
| Nano Banana 2.1 | about $0.040 at 1K, $0.134 at 4K | about $0.042 at 1K, $0.061 at 2K with one reference | up to 14 | none | no |
| Seedream 5.5 | $0.03 at 1K and 1.5K, $0.0525 at 2K, $0.1185 at 4K | the same, plus $0.012 per input image per output | up to 10 | none | yes |
| FLUX 3 | $0.048 at 1K; higher tiers not published | $0.048 at 1K | up to 10 | none | no |
| FLUX 3 Klein | $0.009 at 1K, $0.014 at 2K, $0.036 at 4K | not read | up to 10 | none | no |
| Ideogram 4.6 | up to 2K: very_low $0.008, low $0.03, medium $0.06, high $0.10. Above 2K: low $0.06, medium $0.12, high $0.20 | up to 2K: high $0.22. Above 2K: medium $0.20, high $0.60. Other tiers not read | 1 plus up to 4 style references | **black = edit** | yes |
| Z-Image Turbo | $0.005 per megapixel | none | none | none | no |

Prices are per image, from fal's model pages and guides [WEB]; Z-Image Turbo from [OAS]. The Nano Banana figures are fal's own estimates and test results. fal bills those models by token.

**Speed:** fal publishes "under a second" for Z-Image Turbo. I found no figure for the others. Two can take several minutes, according to their docs: Nano Banana 3 at 4K or 8K with high thinking, and FLUX 3 at 4K.

---

#### GPT Image 2.6 (OpenAI)

- **Endpoints:** `openai/gpt-image-2.6/sunburst/text-to-image`, `openai/gpt-image-2.6/sunburst/edit`, and the same two under `flare`
- **Which one:** the price is the same. Sunburst holds more detail and is slower. Flare is smaller and faster [WEB].
- **Price:** by token: text $5 in and $10 out per million, images $8 in and $30 out per million [WEB]. The table above shows what that means per image.
- **Source:** [TYPES], [WEB] <https://fal.ai/gpt-image-2.6>, <https://fal.ai/models/openai/gpt-image-2.6/sunburst/edit>. Read 2026-12-22. Page not read: <https://fal.ai/models/openai/gpt-image-2.6/sunburst/text-to-image>.

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | all | string | **yes** | - | The prompt for image generation |
| `image_urls` | edit | string[] | **yes** | - | The URLs of the images to use as a reference for the generation. A maximum of 16 images are allowed. |
| `background` | all | `"auto"`, `"transparent"`, `"opaque"` | no | `"auto"`† | Background for the generated image |
| `enable_safety_checker` | all | boolean | no | `true`† | Leave on. Relaxing it needs account authorization. |
| `frame_count` | all | number | no | `9`† | GIF only: number of frames. image_size applies to each frame; reduce size or count if the request exceeds the pixel budget. |
| `frame_duration_ms` | all | number | no | `200`† | GIF only: milliseconds per frame, rounded to 10 ms. |
| `image_size` | all | ImageSize or one of `"square_hd"`, `"square"`, `"portrait_4_3"`, `"portrait_16_9"`, `"landscape_4_3"`, `"landscape_16_9"`, `"auto"` | no | `"landscape_4_3"`† (t2i); `"auto"`† (edit) | A preset, an exact size, or `"auto"`: the model chooses (t2i) or follows the input (edit). Size rules below the table. |
| `num_images` | all | number | no | `1`† | Number of images to generate. Must be 1 for SVG output. For GIF output, all frames of all outputs share the request's pixel budget. |
| `output_compression` | all | number | no | - | Compression level from 0 to 100. Only supported when output_format is 'jpeg' or 'webp'. |
| `output_format` | t2i | `"jpeg"`, `"png"`, `"webp"`, `"gif"`, `"svg"` | no | `"png"`† | Output format for the images. 'gif' returns an animation and 'svg' a vector image. |
| `quality` | all | `"auto"`, `"low"`, `"medium"`, `"high"`, `"xhigh"`, `"max"` | no | `"high"`† | Rendering quality for the generated image. For SVG output it controls the reference image used to create the vector. |
| `reasoning_effort` | all | `"low"`, `"medium"`, `"high"` | no | `"high"`† | How much the model plans before rendering, independently of quality (OpenAI `complexity`). Higher levels can help with dense text and complex layouts but add latency. |
| `svg_model` | t2i | `"gpt-6-astra"`, `"gpt-5.5"`, `"gpt-5.4"`, `"gpt-5.6-terra"`, `"gpt-6-luna"`, `"gpt-6-sol"` | no | `"gpt-6-astra"`† | SVG output only. |
| `sync_mode` | all | boolean | no | - | `true` returns the file as a data URI and keeps it out of request history. Send `false`. |
| `markup_image_url` | edit | string (URL) | no | - | Transparent PNG containing only annotations (circles, arrows, notes) that guide the edit of the first image. Must match the first image's dimensions. Cannot be combined with mask_url. Reference images are sent unmodified when set. |
| `mask_url` | edit | string (URL) | no | - | White is edited, black is kept. Not with `markup_image_url`. |
| `output_format` | edit | `"jpeg"`, `"png"`, `"webp"`, `"gif"` | no | `"png"`† | Output format for the images. 'gif' returns an animation. |

Nested types:
- `ImageSize`: `{ "width": number, "height": number }`

† Default copied from a sibling model in fal's type file, not confirmed for this endpoint. Send the value yourself.

- `quality` defaults to `"high"`, not `"auto"`. Send it, because it drives the price.
- Custom sizes must be multiples of 16, with no edge above 3840, a ratio of at most 3:1, and 655,360 to 8,294,400 pixels in total.
- `mask_url` and `markup_image_url` cannot be used together.

Output: `images`\*: ImageFile[]

Request to `openai/gpt-image-2.6/sunburst/text-to-image`:

```json
{"prompt":"Flat lay of a skincare set on travertine, headline space at the top","image_size":{"width":1088,"height":1920},"quality":"high","reasoning_effort":"medium","num_images":1,"output_format":"png","background":"opaque"}
```

Request to `openai/gpt-image-2.6/sunburst/edit`:

```json
{"prompt":"Place the bottle from the first image on the kitchen counter in the second. Keep the label exactly as it is.","image_urls":["https://example.com/bottle.png","https://example.com/kitchen.jpg"],"image_size":"auto","quality":"high","num_images":1,"output_format":"png"}
```

Response from `openai/gpt-image-2.6/sunburst/edit`:

```json
{"images":[{"url":"https://v3.fal.media/files/example/out.png","content_type":"image/png","file_name":"out.png","file_size":2412345,"width":1088,"height":1920}]}
```

---

#### Nano Banana 3 (Google) [WEB only]

- **Endpoints:** `google/nano-banana-3`, `google/nano-banana-3/edit`
- **Price:** per million tokens: $1.764 input, $8.823 text and thinking output, $35.294 image output [WEB].
- **Source:** [WEB] <https://fal.ai/models/google/nano-banana-3/api>, <https://fal.ai/learn/devs/nano-banana-3-vs-gpt-image-2-6>, <https://fal.ai/learn/tools/how-to-use-nano-banana-3>. Read 2026-12-22. Page not read: <https://fal.ai/models/google/nano-banana-3/edit>.

This model is newer than the type file. I read the text-to-image fields from its API page through search. The edit fields come from fal's guides, because the edit API page did not come up in search.

| Field | On | Type / allowed values | Required | Default |
|---|---|---|---|---|
| `prompt` | all | string | **yes** | - |
| `image_urls` | edit | string (URL)[] | one of `image_urls`, `video_url`, `pdf_url` | - |
| `video_url`, `pdf_url` | edit | string (URL), up to 15 MB each. `video_url` can be a YouTube link | see above | - |
| `mask_url` | edit | string (URL) of a black and white PNG, the same size as the first image. White is edited, black is kept | no | - |
| `aspect_ratio` | all | `"auto"`, or a ratio from `"21:9"` to `"1:8"`. The full list was not read; it is probably the Nano Banana 2.1 list below (**INFERRED**) | no | `"auto"` |
| `resolution` | all | `"1K"`, `"2K"`, `"4K"`, `"8K"` | no | `"1K"` |
| `output_format` | all | `"png"`, `"jpeg"`, `"webp"` | no | `"png"` |
| `background` | all | `"auto"`, `"transparent"`, `"opaque"`. Transparent needs `"png"` | no | `"auto"` |
| `num_images` | all | integer 1-4 | no | `1` |
| `thinking_level` | all | `"minimal"`, `"medium"`, `"high"` | no | `"medium"` |
| `safety_tolerance` | all | string `"1"` (strictest) to `"6"` | no | `"4"` |
| `limit_generations` | all | boolean | no | `true` |
| `system_prompt` | all | string | no | - |
| `seed` | all | integer | no | - |
| `enable_web_search`, `enable_image_search` | all | boolean | no | `false` |
| `sync_mode` | all | boolean | no | `false` (**INFERRED**) |

For the edit endpoint I read only `prompt`, the three input fields, `mask_url`, `background` and `enable_image_search`. The other rows marked "all" are **INFERRED** for edit.

Output: `images`\*: Image[]; `description`: string; `usage`: `input_tokens`, `output_text_tokens`, `output_image_tokens` and `cost` in US dollars. `usage.cost` is the list price of the request, so you can log it directly.

Request to `google/nano-banana-3`:

```json
{"prompt":"Studio shot of a citrus soda can, hard shadow, coral backdrop","aspect_ratio":"9:16","resolution":"2K","num_images":1,"output_format":"png","background":"opaque"}
```

Request to `google/nano-banana-3/edit`:

```json
{"prompt":"Put this can in a beach cooler full of ice. Do not change the label.","image_urls":["https://example.com/can.png"],"aspect_ratio":"9:16","resolution":"2K","num_images":1,"output_format":"png"}
```

Response from `google/nano-banana-3/edit`:

```json
{"images":[{"url":"https://v3.fal.media/files/example/out.png","content_type":"image/png","file_name":"out.png","width":1536,"height":2752}],"description":"","usage":{"input_tokens":1310,"output_text_tokens":180,"output_image_tokens":1680,"cost":0.0632}}
```

---

#### Nano Banana 2.1 (Google)

Use this if you want a Google model whose full schema I could read.

- **Endpoints:** `google/nano-banana-2.1`, `google/nano-banana-2.1/edit`
- **Price:** the same token rates as Nano Banana 3 [OAS].
- **Source:** [TYPES], [OAS], [WEB] <https://fal.ai/models/google/nano-banana-2.1/edit>. Read 2026-12-22. Page not read: <https://fal.ai/models/google/nano-banana-2.1>.

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | all | string | **yes** | - | What to draw, or what to change. |
| `aspect_ratio` | all | `"auto"`, `"21:9"`, `"16:9"`, `"3:2"`, `"4:3"`, `"5:4"`, `"1:1"`, `"4:5"`, `"3:4"`, `"2:3"`, `"9:16"`, `"4:1"`, `"1:4"`, `"8:1"`, `"1:8"` | no | `"auto"` | `"auto"` lets the model decide. |
| `enable_web_search` | all | boolean | no | - | Enable web search for the image generation task. This will allow the model to use the latest information from the web to generate the image. |
| `limit_generations` | all | boolean | no | `true` | `true` ignores any request for several images inside the prompt text. |
| `num_images` | all | number | no | `1` | The number of images to generate. |
| `output_format` | all | `"jpeg"`, `"png"`, `"webp"` | no | `"png"` | The format of the generated image. |
| `resolution` | all | `"1K"`, `"2K"`, `"4K"` | no | `"1K"` | The resolution of the image to generate. |
| `safety_tolerance` | all | `"1"`, `"2"`, `"3"`, `"4"`, `"5"`, `"6"` | no | `"4"` | The safety tolerance level for content moderation. 1 is the most strict (blocks most content), 6 is the least strict. |
| `seed` | all | number | no | - | Integer for repeatable output. |
| `sync_mode` | all | boolean | no | - | `true` returns the file as a data URI and keeps it out of request history. Send `false`. |
| `system_prompt` | all | string | no | `""` | Optional system instruction that steers the model's persona and output style across the request. |
| `thinking_level` | all | `"minimal"`, `"medium"`, `"high"` | no | `"medium"` | How much the model reasons before generating. Higher levels can improve complex compositions and use more thinking tokens. |
| `image_urls` | edit | string[] | no | - | The URLs of the images to use for image-to-image generation or image editing. Optional when `video_url` or `pdf_url` is provided. |
| `pdf_url` | edit | string (URL) | no | - | Optional PDF document to use as input context. Accepts an http(s)/data URL (downloaded and sent inline, max 15MB). |
| `video_url` | edit | string (URL) | no | - | Optional video to use as input context. Accepts an http(s)/data URL to a video file (downloaded and sent inline, max 15MB) or a YouTube URL (passed through to the model without downloading). |

`image_urls` is optional in the schema only because a video or PDF can stand in for it. Up to 14 images [WEB].

Output: `description`\*: string; `images`\*: ImageFile[]

Request to `google/nano-banana-2.1`:

```json
{"prompt":"Studio shot of a citrus soda can, hard shadow, coral backdrop","aspect_ratio":"9:16","resolution":"1K","num_images":1,"output_format":"png"}
```

Request to `google/nano-banana-2.1/edit`:

```json
{"prompt":"Put this can in a beach cooler full of ice. Do not change the label.","image_urls":["https://example.com/can.png"],"aspect_ratio":"9:16","resolution":"1K","num_images":1,"output_format":"png"}
```

Response from `google/nano-banana-2.1/edit`:

```json
{"images":[{"url":"https://v3.fal.media/files/example/out.png","content_type":"image/png","file_name":"out.png","file_size":1812345,"width":768,"height":1376}],"description":""}
```

Related: `google/nano-banana-lite` and `/edit` are fixed at 1K and use cheaper input tokens. `fal-ai/nano-banana-pro` and `/edit` cost $0.15 per image, double at 4K [OAS].

---

#### Seedream 5.5 (ByteDance)

- **Endpoints:** `bytedance/seedream/v5.5/text-to-image`, `bytedance/seedream/v5.5/edit`
- **Price:** $0.03 at 1K and 1.5K, $0.0525 at 2K, $0.1185 at 4K. Edit adds $0.012 per input image per output [WEB]. A fal blog post gives $0.0405 for 2K; I used the model page.
- **Source:** [TYPES], [WEB] <https://fal.ai/models/bytedance/seedream/v5.5/text-to-image>, <https://fal.ai/models/bytedance/seedream/v5.5/edit>. Read 2026-12-22.

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | all | string | **yes** | - | What to draw, or what to change. |
| `image_urls` | edit | string[] | **yes** | - | List of URLs of input reference images. Up to 10 images are supported; if more are sent, only the last 10 are used. |
| `background` | all | `"auto"`, `"opaque"`, `"transparent"` | no | `"auto"` | `auto` lets the model choose from the prompt and output format. `transparent` returns an RGBA image and requires `output_format=png`. |
| `enable_safety_checker` | all | boolean | no | `true` | Leave on. Relaxing it needs account authorization. |
| `image_size` | all | ImageSize or one of `"square_hd"`, `"square"`, `"portrait_4_3"`, `"portrait_16_9"`, `"landscape_4_3"`, `"landscape_16_9"`, `"auto_1K"`, `"auto_1.5K"`, `"auto_2K"` | no | `"auto_2K"` | The size of the generated image. Total pixels must be between 921600 and 8294400, with aspect ratio between 1/16 and 16. |
| `num_images` | all | number | no | `1` | Number of separate model generations to run with the prompt. |
| `output_format` | all | `"jpeg"`, `"png"` | no | `"png"` | The file format of the generated image. |
| `sync_mode` | all | boolean | no | - | `true` returns the file as a data URI and keeps it out of request history. Send `false`. |
| `watermark` | all | boolean | no | - | Whether to add the provider's visible watermark. |

Nested types:
- `ImageSize`: `{ "width": number, "height": number }`

Send `watermark: false` for ads. The default size is 2K, which costs more than 1K.

Output: `images`\*: Image[]

Request to `bytedance/seedream/v5.5/text-to-image`:

```json
{"prompt":"Hero shot of trail shoes on basalt, mist, golden hour","image_size":{"width":1152,"height":2048},"num_images":1,"output_format":"png","watermark":false}
```

Request to `bytedance/seedream/v5.5/edit`:

```json
{"prompt":"Show these shoes on a runner's feet on a forest trail","image_urls":["https://example.com/shoes.png"],"image_size":{"width":1152,"height":2048},"num_images":1,"output_format":"png","watermark":false}
```

Response from `bytedance/seedream/v5.5/edit`:

```json
{"images":[{"url":"https://v3.fal.media/files/example/out.png","content_type":"image/png","width":1152,"height":2048}]}
```

---

#### FLUX 3 and FLUX 3 Klein (Black Forest Labs)

**FLUX 3**

- **Endpoints:** `blackforestlabs/flux-3/text-to-image`, `blackforestlabs/flux-3/edit-image`
- **Price:** $0.048 for a 1K image. It rises with resolution; the other tiers are not published [WEB].
- **Source:** [TYPES], [OAS], [WEB] <https://fal.ai/flux>. Read 2026-12-22. Pages not read: <https://fal.ai/models/blackforestlabs/flux-3/text-to-image>, <https://fal.ai/models/blackforestlabs/flux-3/edit-image>.

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | all | string | **yes** | - | The prompt to generate an image from. |
| `image_urls` | edit | string[] | **yes** | - | Up to 10, each at least 256 px per side. Larger ones are scaled down to 4 megapixels. The first one sets the `auto` aspect ratio. |
| `aspect_ratio` | all | `"auto"`, `"21:9"`, `"2:1"`, `"16:9"`, `"3:2"`, `"7:5"`, `"4:3"`, `"5:4"`, `"1:1"`, `"4:5"`, `"3:4"`, `"5:7"`, `"2:3"`, `"9:16"`, `"1:2"` | no | `"auto"` | Output aspect ratio. Auto uses the first reference image when editing. |
| `bounding_boxes` | t2i | BoundingBox[] | no | - | Optional layout: draw each described object inside its box. Box edges are fractions of the image size, with (0, 0) at the top-left. Name boxes in the prompt by label, e.g. `A red fox <fox> sits under a red umbrella <umbrella>`. |
| `enable_prompt_expansion` | all | boolean | no | - | Expand the prompt while preserving its intent and reference roles. |
| `output_format` | all | `"jpeg"`, `"png"` | no | `"jpeg"` | The format of the generated image. |
| `resolution` | all | `"768sq"`, `"1k"`, `"1.5k"`, `"2k"`, `"4k"` | no | `"1k"` | Output resolution tier. 4k can take several minutes. |
| `safety_tolerance` | all | number | no | `2` | Safety tolerance, from 0 (strictest) to 4. |
| `sync_mode` | all | boolean | no | - | `true` returns the file as a data URI and keeps it out of request history. Send `false`. |
| `version` | all | string | no | `"latest"` | The model version. |
| `bounding_boxes` | edit | EditBoundingBox[] | no | - | Optional layout, with (0, 0) at the top-left of each image: keep, move, resize or remove objects from the references, or place new ones. Name boxes in the prompt by label, e.g. `<dragon>`. |

Nested types:
- `BoundingBox`: `h`\*: number (Height of the bounding box); `label`\*: string (Label of the bounding box); `w`\*: number (Width of the bounding box); `x`\*: number (X-coordinate of the top-left corner); `y`\*: number (Y-coordinate of the top-left corner)
- `EditBoundingBox`: `box`: Box (Where the object goes in the output image, as on text-to-image. Use instead of `source_box`/`target_box`.); `description`\*: string (What to draw in this box: the object and its look.); `label`: string (Short name for the object in this box, e.g. `dragon`.); `source_box`: Box (Where the object is in the reference image. Requires `source_image_index`.); `source_image_index`: number (0-based index into `image_urls` of the reference the object comes from. Leave unset for a new object.); `target_box`: Box (Where the object goes in the output image.)
- `Box`: `x_max`\*: number (Right edge as a fraction of the image width (0-1).); `x_min`\*: number (Left edge as a fraction of the image width (0-1).); `y_max`\*: number (Bottom edge as a fraction of the image height (0-1).); `y_min`\*: number (Top edge as a fraction of the image height (0-1).)

Output: `images`\*: ImageFile[]

Request to `blackforestlabs/flux-3/text-to-image`:

```json
{"prompt":"Macro of a mechanical watch movement, cool rim light","aspect_ratio":"9:16","resolution":"1k","output_format":"png"}
```

Request to `blackforestlabs/flux-3/edit-image`:

```json
{"prompt":"Set the watch on a leather desk pad beside a fountain pen","image_urls":["https://example.com/watch.png"],"aspect_ratio":"9:16","resolution":"1k","output_format":"png"}
```

Response from `blackforestlabs/flux-3/edit-image`:

```json
{"images":[{"url":"https://v3.fal.media/files/example/out.png","content_type":"image/png","width":768,"height":1360}]}
```

**FLUX 3 Klein** (cheap and fast)

- **Endpoints:** `blackforestlabs/flux-3/klein/text-to-image`, `blackforestlabs/flux-3/klein/edit-image`
- **Price:** $0.009 at 1K, $0.014 at 2K, $0.036 at 4K [WEB].
- **Source:** [TYPES], [WEB] <https://fal.ai/flux>. Read 2026-12-22. Pages not read: <https://fal.ai/models/blackforestlabs/flux-3/klein/text-to-image>, <https://fal.ai/models/blackforestlabs/flux-3/klein/edit-image>.

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | all | string | **yes** | - | t2i: a detailed caption. edit: a full caption of the finished image; call the references the first image, the second image. |
| `image_urls` | edit | string[] | **yes** | - | The reference images to edit or compose from (up to 10). |
| `bounding_boxes` | t2i | BoundingBox[] | no | - | Optional layout: draw each described object inside its box. Box edges are fractions of the image size, with (0, 0) at the top-left. Name boxes in the prompt by label, e.g. `A red fox <fox> sits under a red umbrella <umbrella>`. |
| `enable_prompt_expansion` | all | boolean | no | `true` | If set to true, the prompt is expanded into a detailed caption (grounded in the reference images when editing) before generation. |
| `enable_safety_checker` | all | boolean | no | `true` | Leave on. |
| `image_size` | all | ImageSize or one of `"square_hd"`, `"square"`, `"portrait_4_3"`, `"portrait_16_9"`, `"landscape_4_3"`, `"landscape_16_9"` | no | `"square_hd"` (t2i); - (edit) | 256 to 4096 px per side. If left out on edit, one reference keeps its own size (up to 4 megapixels); several use the first one's size (up to 1 megapixel). |
| `num_images` | all | number | no | `1` | The number of images to generate. |
| `output_format` | all | `"jpeg"`, `"png"`, `"webp"` | no | `"png"` | The format of the generated image. |
| `seed` | all | number | no | - | Integer for repeatable output. |
| `sync_mode` | all | boolean | no | - | `true` returns the file as a data URI and keeps it out of request history. Send `false`. |
| `bounding_boxes` | edit | EditBoundingBox[] | no | - | Optional layout, with (0, 0) at the top-left of each image: keep, move, resize or remove objects from the references, or place new ones. Name boxes in the prompt by label, e.g. `<dragon>`. |

Nested types:
- `BoundingBox`: `h`\*: number (Height of the bounding box); `label`\*: string (Label of the bounding box); `w`\*: number (Width of the bounding box); `x`\*: number (X-coordinate of the top-left corner); `y`\*: number (Y-coordinate of the top-left corner)
- `EditBoundingBox`: `box`: Box (Where the object goes in the output image, as on text-to-image. Use instead of `source_box`/`target_box`.); `description`\*: string (What to draw in this box: the object and its look.); `label`: string (Short name for the object in this box, e.g. `dragon`.); `source_box`: Box (Where the object is in the reference image. Requires `source_image_index`.); `source_image_index`: number (0-based index into `image_urls` of the reference the object comes from. Leave unset for a new object.); `target_box`: Box (Where the object goes in the output image.)
- `Box`: `x_max`\*: number (Right edge as a fraction of the image width (0-1).); `x_min`\*: number (Left edge as a fraction of the image width (0-1).); `y_max`\*: number (Bottom edge as a fraction of the image height (0-1).); `y_min`\*: number (Top edge as a fraction of the image height (0-1).)
- `ImageSize`: `{ "width": number, "height": number }`

Klein uses `image_size`. FLUX 3 uses `aspect_ratio` and `resolution`.

Output: `has_nsfw_concepts`\*: boolean[]; `images`\*: ImageFile[]; `prompt`\*: string; `seed`\*: number; `timings`\*: unknown

Request to `blackforestlabs/flux-3/klein/text-to-image`:

```json
{"prompt":"Rough storyboard frame: woman opens a parcel at a kitchen table","image_size":{"width":768,"height":1344},"num_images":4,"output_format":"png"}
```

Request to `blackforestlabs/flux-3/klein/edit-image`:

```json
{"prompt":"Change the table to dark oak","image_urls":["https://example.com/frame.png"],"num_images":1,"output_format":"png"}
```

Response from `blackforestlabs/flux-3/klein/text-to-image`:

```json
{"images":[{"url":"https://v3.fal.media/files/example/out.png","content_type":"image/png","width":768,"height":1344}],"seed":42,"prompt":"Rough storyboard frame: woman opens a parcel at a kitchen table","has_nsfw_concepts":[false],"timings":{"inference":0.6}}
```

---

#### Ideogram 4.6: best fit for text inside images

- **Endpoints:** `ideogram/v4.6`, `ideogram/v4.6/edit`
- **Price:** see the table at the top of B2. References, masks and transparency are free on edit [WEB].
- **Why it is here:** a fal comparison says it rendered all four test strings exactly [WEB]. That is fal's own test.
- **Source:** [TYPES], [WEB] <https://fal.ai/models/ideogram/v4.6>, <https://fal.ai/models/ideogram/v4.6/edit>. Read 2026-12-22.

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | all | string | **yes** | - | The generation or editing prompt. |
| `image_url` | edit | string (URL) | **yes** | - | Primary source image to edit. |
| `background` | all | `"transparent"`, `"opaque"` | no | - | t2i: `transparent` adds an alpha channel. If left out, the model decides. edit: `transparent` adds an alpha channel. If left out, the model decides. Regular precision only. |
| `enable_prompt_expansion` | t2i | boolean | no | `true` | Enable partner prompt expansion. |
| `enable_safety_checker` | all | boolean | no | `true` | Leave on. Relaxing it needs account authorization. |
| `image_size` | t2i | ImageSize or one of `"auto"`, `"square_hd"`, `"square"`, `"portrait_4_3"`, `"portrait_16_9"`, `"landscape_4_3"`, `"landscape_16_9"` | no | `"auto"` | `"auto"` is about 2K. Custom sizes: 256 to 4096 px per side, multiples of 32, ratio up to 6:1. More than 2048x2048 in area costs the higher price. |
| `num_images` | all | number | no | `1` | Number of images to generate. |
| `quality` | all | `"very_low"`, `"low"`, `"medium"`, `"high"` | no | `"medium"` | `very_low` rejects sizes above 2048x2048 in area. |
| `seed` | all | number | no | - | Integer for repeatable output. |
| `sync_mode` | all | boolean | no | - | `true` returns the file as a data URI and keeps it out of request history. Send `false`. |
| `context_window` | edit | `"none"`, `"auto"` | no | `"none"` | Region to edit with high edit_precision. none edits the whole image, downscaled to at most 4194304 pixels. auto requires mask_url and fits the region around the mask; an oversized mask falls back to whole-image editing. |
| `context_window_box` | edit | ContextWindowBox | no | - | Explicit region to edit with high edit_precision, in source pixels with exclusive x_max/y_max. |
| `edit_precision` | edit | `"regular"`, `"high"` | no | `"regular"` | regular uses Generate; high uses Precise Edit with unchanged-pixel restoration. Both always prepare structured edit instructions. |
| `image_size` | edit | ImageSize or one of `"auto"`, `"square"`, `"square_hd"`, `"portrait_4_3"`, `"landscape_4_3"`, `"portrait_16_9"`, `"landscape_16_9"` | no | `"auto"` | `"auto"` keeps the source size. Presets and custom sizes work only on regular edits without a mask, with the same limits as text-to-image. |
| `mask_url` | edit | string (URL) | no | - | Mask matching the source dimensions. Black edits, white preserves. Must contain both regions after rounding. |
| `reference_image_urls` | edit | string[] | no | - | Up to four references plus the primary source, or three references plus the primary source and mask. |

Nested types:
- `ContextWindowBox`: `x_max`\*: number (Right edge in source pixels (exclusive).); `x_min`\*: number (Left edge in source pixels (inclusive).); `y_max`\*: number (Bottom edge in source pixels (exclusive).); `y_min`\*: number (Top edge in source pixels (inclusive).)
- `ImageSize`: `{ "width": number, "height": number }`

- **Black** marks the area to edit in `mask_url`. Invert masks you built for GPT Image or Nano Banana 3.
- Edit takes one `image_url`, not a list. Put extra pictures in `reference_image_urls`.
- `very_low` quality works only up to 2K [WEB].

Output: `images`\*: File[]; `seed`\*: number

Request to `ideogram/v4.6`:

```json
{"prompt":"Poster for a cold brew brand. Large headline that reads: SLEEP IS FOR DECAF","image_size":{"width":1152,"height":2048},"quality":"medium","num_images":1,"enable_prompt_expansion":false}
```

Request to `ideogram/v4.6/edit`:

```json
{"prompt":"Change the headline to: WAKE UP SLOWER","image_url":"https://example.com/poster.png","quality":"high","num_images":1}
```

Response from `ideogram/v4.6`:

```json
{"images":[{"url":"https://v3.fal.media/files/example/out.png","content_type":"image/png","file_name":"out.png","file_size":1912345}],"seed":42}
```

---

#### Z-Image Turbo: the cheapest text-to-image

- **Endpoint:** `fal-ai/z-image/turbo`
- **Price:** $0.005 per megapixel [OAS]. **Speed:** under a second [WEB].
- **Source:** [TYPES], [OAS], [WEB] <https://fal.ai/z-image-turbo>. Read 2026-12-22. Page not read: <https://fal.ai/models/fal-ai/z-image/turbo>.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `prompt` | string | **yes** | - | The prompt to generate an image from. |
| `acceleration` | `"none"`, `"regular"`, `"high"` | no | `"regular"` | The acceleration level to use. |
| `enable_prompt_expansion` | boolean | no | - | Whether to enable prompt expansion. Note: this will increase the price by 0.0025 credits per request. |
| `enable_safety_checker` | boolean | no | `true` | Leave on. Relaxing it needs account authorization. |
| `image_size` | ImageSize or one of `"square_hd"`, `"square"`, `"portrait_4_3"`, `"portrait_16_9"`, `"landscape_4_3"`, `"landscape_16_9"` | no | `"landscape_4_3"` | The size of the generated image. |
| `num_images` | number | no | `1` | The number of images to generate. |
| `num_inference_steps` | number | no | `8` | The number of inference steps to perform. |
| `output_format` | `"jpeg"`, `"png"`, `"webp"` | no | `"png"` | The format of the generated image. |
| `seed` | number | no | - | Integer for repeatable output. |
| `sync_mode` | boolean | no | - | `true` returns the file as a data URI and keeps it out of request history. Send `false`. |

Nested types:
- `ImageSize`: `{ "width": number, "height": number }`

Images flagged as unsafe come back as **black images**, not as an error. Check `has_nsfw_concepts`.

Output: `has_nsfw_concepts`\*: boolean[]; `images`\*: ImageFile[]; `prompt`\*: string; `seed`\*: number; `timings`\*: unknown

Request to `fal-ai/z-image/turbo`:

```json
{"prompt":"Sunlit desk with a laptop and a mug, shallow focus","image_size":{"width":768,"height":1344},"num_images":1,"output_format":"png"}
```

Response from `fal-ai/z-image/turbo`:

```json
{"images":[{"url":"https://v3.fal.media/files/example/out.png","content_type":"image/png","width":768,"height":1344}],"seed":42,"prompt":"Sunlit desk with a laptop and a mug, shallow focus","has_nsfw_concepts":[false],"timings":{"inference":0.5}}
```

---

#### Endpoints made for product shots

**Bria product shot** (`fal-ai/bria/product-shot`): puts one product into a described scene or onto a reference background. $0.04 per generation [OAS]. Speed not published. Source: [TYPES], [OAS]. Read 2026-12-22. Page not read: <https://fal.ai/models/fal-ai/bria/product-shot>.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `image_url` | string (URL) | **yes** | - | The product photo. jpeg, jpg, png or webp, up to 12 MB. |
| `fast` | boolean | no | `true` | Whether to use the fast model |
| `manual_placement_selection` | `"upper_left"`, `"upper_right"`, `"bottom_left"`, `"bottom_right"`, `"right_center"`, `"left_center"`, `"upper_center"`, `"bottom_center"`, `"center_vertical"`, `"center_horizontal"` | no | `"bottom_center"` | Used with `manual_placement`. fal's text says you can choose several; the type allows one. |
| `num_results` | number | no | `1` | **`automatic` returns 10 images per result.** `manual_placement` returns one per placement. |
| `optimize_description` | boolean | no | `true` | Whether to optimize the scene description |
| `original_quality` | boolean | no | - | This flag is only relevant when placement_type=original. If true, the output image retains the original input image's size; otherwise, the image is scaled to 1 megapixel (1MP) while preserving its aspect ratio. |
| `padding_values` | number[] | no | - | Used with `manual_padding`: left, right, top, bottom in pixels. Aim for about 1 megapixel in total. |
| `placement_type` | `"original"`, `"automatic"`, `"manual_placement"`, `"manual_padding"` | no | `"manual_placement"` | `original` keeps the position. `automatic` tries 10 positions. `manual_placement` uses the position you choose. `manual_padding` uses `padding_values`. |
| `ref_image_url` | string (URL) | no | `""` | Reference for the new background. jpeg, jpg, png or webp. Not together with `scene_description`. |
| `scene_description` | string | no | - | Text description of the new scene or background for the provided product shot. Bria currently supports prompts in English only, excluding special characters. |
| `shot_size` | number[] | no | - | The desired size of the final product shot. For optimal results, the total number of pixels should be around 1,000,000. This parameter is only relevant when placement_type=automatic or placement_type=manual_placement. |
| `sync_mode` | boolean | no | - | `true` returns the file as a data URI and keeps it out of request history. Send `false`. |

- Send `scene_description` or `ref_image_url`, not both.
- **`placement_type: "automatic"` returns 10 images for each `num_results`.** Whether that also multiplies the price was not read.

Output: `images`\*: Image[]

Request to `fal-ai/bria/product-shot`:

```json
{"image_url":"https://example.com/bottle.png","scene_description":"on a mossy rock beside a stream, soft daylight","placement_type":"manual_placement","manual_placement_selection":"bottom_center","num_results":1,"shot_size":[1000,1000],"fast":true}
```

Response from `fal-ai/bria/product-shot`:

```json
{"images":[{"url":"https://v3.fal.media/files/example/out.png","content_type":"image/png","width":1000,"height":1000}]}
```

**Bria product holding** (`bria/fibo-edit-1.5/product-holding`): puts your product in the hand of a person from a photo. Send 1 to 3 pictures of the **same** product. $0.04 per image [OAS]. Speed not published. Source: [TYPES], [OAS]. Read 2026-12-22. Page not read: <https://fal.ai/models/bria/fibo-edit-1.5/product-holding>.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `person_image_url` | string (URL) | **yes** | - | Photo of the person who will hold the product. Their identity, face, expression, clothing, pose and the background are preserved; only the arm and hand move. |
| `product_image_urls` | string[] | **yes** | - | One to three reference images of the product to place: extra angles, its packaging, or a companion item. They describe one holding scene rather than three separate products. |
| `aspect_ratio` | `"1:1"`, `"2:3"`, `"3:2"`, `"3:4"`, `"4:3"`, `"4:5"`, `"5:4"`, `"9:16"`, `"16:9"` | no | - | Output aspect ratio. Left unset, the output keeps the ratio of the person image. |
| `instruction` | string | no | - | Optional. A complete product-holding instruction already runs; this is appended to it. Use it for which hand, which way the label faces, or what must stay untouched. |
| `seed` | number | no | `5555` | Integer for repeatable output. |
| `sync_mode` | boolean | no | - | `true` returns the file as a data URI and keeps it out of request history. Send `false`. |

Output: `image`\*: Image; `images`: Image[]; `structured_instruction`\*: unknown

`structured_instruction` has no declared shape. Ignore it.

Request to `bria/fibo-edit-1.5/product-holding`:

```json
{"person_image_url":"https://example.com/creator.png","product_image_urls":["https://example.com/serum.png"],"aspect_ratio":"9:16"}
```

Response from `bria/fibo-edit-1.5/product-holding`:

```json
{"image":{"url":"https://v3.fal.media/files/example/out.png","content_type":"image/png"},"images":[],"structured_instruction":{}}
```

Others: `pixelcut/product-photo` ($0.024; returns a data URI unless you send `sync_mode: false`) and `bria/embed-product` ($0.04; places products at exact coordinates in a scene) [OAS, TYPES].


---

### B3. Background removal

| Job | Endpoint | Price | Output |
|---|---|---|---|
| Image, best | `bria/rmbg-3` | $0.018 per image [WEB] | PNG with alpha |
| Image, cheap | `fal-ai/birefnet/v2` | page says $0 per compute second; fal's guides say $0.000575 [WEB] | PNG, WebP or GIF, optional mask |
| Image, other | `pixelcut/background-removal` | $0.016 per image [OAS] | data URI unless `sync_mode: false` |
| Video, best | `bria/video/background-removal/v3` | $0.05 per second [OAS] | WebM VP9 or ProRes with alpha |
| Video, cheap | `veed/video-background-removal/fast` | $0.012 per 30 frames, $0.008 without edge refinement [OAS] | WebM VP9 with alpha, or two H.264 files |
| Video, better edges | `veed/video-background-removal` | $0.0225 per 30 frames, $0.015 without edge refinement [OAS] | same |
| Real green screen | `veed/video-background-removal/green-screen` | $0.025 per 30 frames [OAS] | same |
| Video, for editing suites | `lightricks/ltx-2.5/alpha-gen` | not read | ProRes 4444 cutout plus a matte |

**Speed:** fal says "a few seconds" per image for `bria/rmbg-3` [WEB]. Nothing is published for the others.

**Alpha in browsers:** Chrome and Firefox play WebM VP9 with alpha. Safari does not decode that alpha, so test it if you preview cutouts on the timeline. This is general browser knowledge, not from fal: **INFERRED**.

#### `bria/rmbg-3` (image)

Source: [TYPES], [WEB] <https://fal.ai/models/bria/rmbg-3>. Read 2026-12-22.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `image_url` | string (URL) | **yes** | - | Input image to remove the background from (file or URL). |
| `prompt` | string | no | - | Optional. Plain words that change what is kept, such as `the woman without the lamp` or `only the chair`. Leave it out for the obvious subject. |
| `sync_mode` | boolean | no | - | `true` returns the file as a data URI and keeps it out of request history. Send `false`. |

Weak on glass, veils and smoke, and on busy low-contrast scenes [WEB].

Output: `image`\*: Image

```json
{"image_url":"https://example.com/bottle.jpg","sync_mode":false}
```

Response:

```json
{"image":{"url":"https://v3.fal.media/files/example/cutout.png","content_type":"image/png","width":2048,"height":2048}}
```

#### `fal-ai/birefnet/v2` (image)

Source: [TYPES], [OAS], [WEB] <https://fal.ai/models/fal-ai/birefnet/v2>. Read 2026-12-22.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `image_url` | string (URL) | **yes** | - | URL of the image to remove background from |
| `mask_only` | boolean | no | - | Whether to return only the segmentation mask without applying it to the image. When set to `True`, only the mask will be returned and foreground refinement will be skipped. |
| `model` | `"General Use (Light)"`, `"General Use (Light 2K)"`, `"General Use (Heavy)"`, `"Matting"`, `"Portrait"`, `"General Use (Dynamic)"` | no | `"General Use (Light)"` | `General Use (Light)` is recommended for most images. `Heavy` is slower and more accurate. `Matting` and `Portrait` are trained for those cases. `Dynamic` handles 256 to 2304 px. |
| `operating_resolution` | `"1024x1024"`, `"2048x2048"`, `"2304x2304"` | no | `"1024x1024"` | The resolution to operate on. The higher the resolution, the more accurate the output will be for high res input images. The '2304x2304' option is only available for the 'General Use (Dynamic)' model. |
| `output_format` | `"webp"`, `"png"`, `"gif"` | no | `"png"` | The format of the output image |
| `output_mask` | boolean | no | - | Whether to output the mask used to remove the background |
| `refine_foreground` | boolean | no | `true` | Whether to refine the foreground using the estimated mask |
| `sync_mode` | boolean | no | - | `true` returns the file as a data URI and keeps it out of request history. Send `false`. |

Output: `image`\*: ImageFile; `mask_image`: ImageFile

```json
{"image_url":"https://example.com/bottle.jpg","model":"General Use (Light)","operating_resolution":"1024x1024","output_format":"png","refine_foreground":true}
```

Response:

```json
{"image":{"url":"https://v3.fal.media/files/example/cutout.png","content_type":"image/png","width":2048,"height":2048}}
```

#### `bria/video/background-removal/v3` (video)

Source: [TYPES], [OAS], [WEB] <https://fal.ai/models/bria/video/background-removal/v3/api>. Read 2026-12-22.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `video_url` | string (URL) | **yes** | - | Input video to remove background from. |
| `auto_zoom` | boolean | no | - | If true, crop the output to the smallest rectangle the subject stays inside for the whole video. |
| `background_color` | `"Transparent"`, `"Black"`, `"White"`, `"Gray"`, `"Red"`, `"Green"`, `"Blue"`, `"Yellow"`, `"Cyan"`, `"Magenta"`, `"Orange"` | no | `"Black"` | Background color. Options: Transparent, Black, White, Gray, Red, Green, Blue, Yellow, Cyan, Magenta, Orange. |
| `output_container_and_codec` | `"mp4_h265"`, `"mp4_h264"`, `"webm_vp9"`, `"mov_h265"`, `"mov_proresks"`, `"mkv_h265"`, `"mkv_h264"`, `"mkv_vp9"`, `"gif"` | no | `"webm_vp9"` | Output container and codec. Options: mp4_h265, mp4_h264, webm_vp9, mov_h265, mov_proresks, mkv_h265, mkv_h264, mkv_vp9, gif. |
| `preserve_audio` | boolean | no | `true` | If true, audio will be preserved in the output video. |

- Send `background_color: "Transparent"`. The default is black.
- Only `webm_vp9` and `mov_proresks` keep the alpha [WEB]. With another codec you get black and a `warning` in the output, not an error.

Output: `video`\*: file object (read `url` only); `request_id`\*: string, Bria's own id, not fal's; `warning`: string

```json
{"video_url":"https://example.com/talking-head.mp4","background_color":"Transparent","output_container_and_codec":"webm_vp9","preserve_audio":true}
```

Response:

```json
{"video":{"url":"https://v3.fal.media/files/example/cutout.webm","content_type":"video/webm"},"request_id":"bria-8f2c"}
```

#### `veed/video-background-removal/fast` (video)

The same fields work on `veed/video-background-removal`. Source: [TYPES], [OAS]. Read 2026-12-22. Page not read: <https://fal.ai/models/veed/video-background-removal/fast>.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `video_url` | string (URL) | **yes** | - |  |
| `output_codec` | `"vp9"`, `"h264"` | no | `"vp9"` | Single VP9 video with alpha channel or two videos (rgb and alpha) in H264 format. H264 is recommended for better RGB quality. |
| `refine_foreground_edges` | boolean | no | `true` | Improves the quality of the extracted object's edges. |
| `subject_is_person` | boolean | no | `true` | Set to False if the subject is not a person. |

- **`video` in the output is an array.** With `vp9` it holds one file with alpha. With `h264` it holds two, colour and matte. Their order is **INFERRED** from the text "rgb and alpha".
- Send `subject_is_person: false` for products.
- The `green-screen` version has no `refine_foreground_edges` or `subject_is_person`. It has `spill_suppression_strength` (number, default `0.8`).

Output: `video`\*: File[]

```json
{"video_url":"https://example.com/talking-head.mp4","output_codec":"vp9","refine_foreground_edges":true,"subject_is_person":true}
```

Response:

```json
{"video":[{"url":"https://v3.fal.media/files/example/cutout.webm","content_type":"video/webm"}]}
```

**`lightricks/ltx-2.5/alpha-gen`** takes `video_url` (at most 200 MB and 3,072 frames) and returns `cutout_video` (ProRes 4444 MOV with straight alpha) and `matte_video` (greyscale MP4) [TYPES].

---

### B4. Upscaling

| Job | Endpoint | Price [OAS] |
|---|---|---|
| Image, best | `topaz/upscale/image/precision` | $0.08 per started 24 megapixels of output |
| Image, cheap | `fal-ai/seedvr/upscale/image` | $0.001 per megapixel |
| Video, best | `topaz/upscale/video/precision` | per 10 s at 30 fps: $0.10 at 720p, $0.20 at 1080p, $0.60 at 4K |
| Video, cheap | `fal-ai/bytedance-upscaler/upscale/video` | per second at 30 fps: $0.0072 at 1080p, $0.0144 at 2K, $0.0288 at 4K. 60 fps doubles it. The `pro` tier costs ten times as much |
| Video, adds detail | `blackforestlabs/flux-video-upscale` | per second: faithful $0.14 at 1080p, $0.25 at 2K, $0.55 at 4K; creative $0.20, $0.35, $0.79. Input at most 20 s and 50 MB [TYPES] |

**Speed:** not published for any of them.

The older ids `fal-ai/topaz/upscale/image` and `fal-ai/topaz/upscale/video` are not in the current catalogue [TYPES]. Use the ids above.

#### `topaz/upscale/image/precision`

Source: [TYPES], [OAS]. Read 2026-12-22. Page not read: <https://fal.ai/models/topaz/upscale/image/precision>.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `image_url` | string (URL) | **yes** | - | Url of the image to be upscaled |
| `crop_to_fill` | boolean | no | - |  |
| `denoise` | number | no | - | Denoising level (0.0-1.0). Default varies by model. |
| `enable_safety_checker` | boolean | no | `true` | Leave on. Relaxing it needs account authorization. |
| `face_enhancement` | boolean | no | `true` | Whether to apply face enhancement to the image. |
| `face_enhancement_creativity` | number | no | - | Creativity level for face enhancement. 0.0 means no creativity, 1.0 means maximum creativity. Ignored if face enhancement is disabled. |
| `face_enhancement_strength` | number | no | `0.8` | Strength of the face enhancement. 0.0 means no enhancement, 1.0 means maximum enhancement. Ignored if face enhancement is disabled. |
| `fix_compression` | number | no | - | Compression artifact removal level (0.0-1.0). Not supported by the CGI model. |
| `model` | `"Standard V2"`, `"High Fidelity V3"`, `"High Fidelity V2"`, `"Low Resolution V2"`, `"CGI"`, `"Text Refine"`, `"Faces"` | no | `"Standard V2"` | `Standard V2` for most photos, `High Fidelity V3` for professional shots, `Low Resolution V2` for compressed sources, `CGI` for art, `Text Refine` for text and shapes, `Faces` for faces. |
| `output_format` | `"jpeg"`, `"png"` | no | `"jpeg"` | Output format of the upscaled image. |
| `sharpen` | number | no | - | Sharpening level (0.0-1.0). Default varies by model. |
| `strength` | number | no | - | Enhancement strength (0.01-1.0). Applies to Text Refine model only. |
| `subject_detection` | `"All"`, `"Foreground"`, `"Background"` | no | `"All"` | Subject detection mode for the image enhancement. |
| `upscale_factor` | number | no | `2` | Factor to upscale the image by (e.g. 2.0 doubles width and height) |

The default output is JPEG, which drops transparency. For a cut-out product, send `output_format: "png"`; whether alpha survives was not read.

Output: `image`\*: File

```json
{"image_url":"https://example.com/bottle.png","model":"High Fidelity V3","upscale_factor":2,"output_format":"png","face_enhancement":false}
```

Response:

```json
{"image":{"url":"https://v3.fal.media/files/example/upscaled.png","content_type":"image/png"}}
```

#### `fal-ai/seedvr/upscale/image`

Source: [TYPES], [OAS]. Read 2026-12-22. Page not read: <https://fal.ai/models/fal-ai/seedvr/upscale/image>.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `image_url` | string (URL) | **yes** | - | The input image to be processed |
| `enable_safety_checker` | boolean | no | `true` | Leave on. |
| `noise_scale` | number | no | `0.1` | The noise scale to use for the generation process. |
| `output_format` | `"png"`, `"jpg"`, `"webp"` | no | `"jpg"` | The format of the output image. |
| `seed` | number | no | - | Integer for repeatable output. |
| `sync_mode` | boolean | no | - | `true` returns the file as a data URI and keeps it out of request history. Send `false`. |
| `target_resolution` | `"720p"`, `"1080p"`, `"1440p"`, `"2160p"` | no | `"1080p"` | The target resolution to upscale to when `upscale_mode` is `target`. |
| `upscale_factor` | number | no | `2` | Upscaling factor to be used. Will multiply the dimensions with this factor when `upscale_mode` is `factor`. |
| `upscale_mode` | `"target"`, `"factor"` | no | `"factor"` | The mode to use for the upscale. If 'target', the upscale factor will be calculated based on the target resolution. If 'factor', the upscale factor will be used directly. |

Here the JPEG value is `"jpg"`. Most other endpoints use `"jpeg"`.

Output: `image`\*: ImageFile; `seed`\*: number

```json
{"image_url":"https://example.com/bottle.png","upscale_mode":"factor","upscale_factor":2,"output_format":"png"}
```

Response:

```json
{"image":{"url":"https://v3.fal.media/files/example/upscaled.png","content_type":"image/png","width":2048,"height":3584},"seed":42}
```

#### `topaz/upscale/video/precision`

Source: [TYPES], [OAS]. Read 2026-12-22. Page not read: <https://fal.ai/models/topaz/upscale/video/precision>.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `video_url` | string (URL) | **yes** | - | URL of the video to upscale |
| `compression` | number | no | - | Compression artifact removal level (0.0-1.0). Default varies by model. |
| `enable_safety_checker` | boolean | no | `true` | Leave on. |
| `grain` | number | no | - | Film grain amount (0.0-0.1). Default varies by model. |
| `H264_output` | boolean | no | - | Whether to use H264 codec for output video. Default is H265. |
| `halo` | number | no | - | Halo reduction level (0.0-1.0). Default varies by model. |
| `model` | `"Proteus"`, `"Proteus Natural"`, `"Iris"`, `"Iris Low Quality"`, `"Dione DV"`, `"Dione TV"`, `"Dione Robust"`, `"Dione Dehalo"`, `"Dione Robust Dehalo"`, `"Artemis High Quality"`, `"Artemis Medium Quality"`, `"Artemis Low Quality"`, `"Artemis Strong Halo"`, `"Artemis Medium Halo"`, `"Artemis Aliasing & Moire"`, `"Gaia HQ"`, `"Gaia CG"`, `"Gaia 2"`, `"Rhea"`, `"Theia Fine Tune Detail"`, `"Theia Fine Tune Fidelity"` | no | `"Proteus"` | `Proteus` for most footage, `Iris` for faces, `Artemis` for noisy footage, `Gaia HQ` for clean footage, `Gaia 2` for animation at 2x, `Dione` for interlaced sources. |
| `noise` | number | no | - | Noise reduction level (0.0-1.0). Default varies by model. |
| `recover_detail` | number | no | - | Recover original detail level (0.0-1.0). Higher values preserve more original detail. |
| `target_fps` | number | no | - | Target FPS for the output. Frame interpolation is enabled only when this differs from the source FPS. |
| `upscale_factor` | number | no | `2` | Factor to upscale the video by (e.g. 2.0 doubles width and height) |

Note the capital H in `H264_output`.

Output: `video`\*: File

```json
{"video_url":"https://example.com/clip.mp4","model":"Proteus","upscale_factor":2,"H264_output":true}
```

Response:

```json
{"video":{"url":"https://v3.fal.media/files/example/upscaled.mp4","content_type":"video/mp4"}}
```

#### `fal-ai/bytedance-upscaler/upscale/video`

Source: [TYPES], [OAS]. Read 2026-12-22. Page not read: <https://fal.ai/models/fal-ai/bytedance-upscaler/upscale/video>.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `video_url` | string (URL) | **yes** | - | The URL of the video to upscale. |
| `bit_depth` | `8`, `10`, `12` | no | `8` | The color bit depth of the output video. 10-bit and 12-bit output require the Pro enhancement tier. |
| `enhancement_preset` | `"general"`, `"ugc"`, `"short_series"`, `"aigc"`, `"old_film"` | no | `"general"` | `ugc` is for user-made short videos, `aigc` for AI-generated clips. |
| `enhancement_tier` | `"fast"`, `"standard"`, `"pro"` | no | `"standard"` | `pro` takes longer and costs ten times as much. |
| `fidelity` | `"high"`, `"medium"` | no | `"high"` | The enhancement intensity. 'high' applies mild enhancement while keeping visual texture close to the source video. 'medium' provides a balanced image quality enhancement. |
| `scale_ratio` | number | no | - | 1.1 to 10. Overrides `target_resolution`. Fails if the result would exceed 4K. |
| `target_fps` | number | no | `30` | The target frame rate of the enhanced video in frames per second. |
| `target_resolution` | `"1080p"`, `"2k"`, `"4k"`, `"6k"`, `"8k"` | no | `"1080p"` | The target resolution of the video to upscale. |

`target_fps` defaults to 30, so 24 or 25 fps footage is converted unless you send its own rate.

Output: `duration`\*: number; `video`\*: File

```json
{"video_url":"https://example.com/clip.mp4","target_resolution":"1080p","target_fps":25,"enhancement_tier":"standard","enhancement_preset":"aigc"}
```

Response:

```json
{"video":{"url":"https://v3.fal.media/files/example/upscaled.mp4","content_type":"video/mp4"},"duration":5.0}
```

---

### B5. Lip-sync and talking avatars

**New audio onto existing footage (video + audio)**

| Endpoint | Price per second | Speed, clip of about 7.6 s |
|---|---|---|
| `fal-ai/sync-lipsync/v3` | $0.1333 ($8 per minute) | 100 s |
| `fal-ai/heygen/v3/lipsync/precision` | $0.10 | 141 s |
| `veed/lipsync/v2` | $0.07 | 42 s |
| `fal-ai/heygen/v3/lipsync/speed` | $0.05 | not published |
| `fal-ai/pixverse/lipsync` | $0.04 | not published |
| `fal-ai/kling-video/lipsync/audio-to-video` | $0.014, billed in 5 s steps | 242 s |

Kling's lip-sync takes 2 to 10 s of video (up to 100 MB) and 2 to 60 s of audio (up to 5 MB) [TYPES]. I found no length limits for the others.

**Talking avatar from a photo (image + audio)**

| Endpoint | Price per second | Speed |
|---|---|---|
| `heygen/avatar-6/image-to-video` | $0.10 at 1080p, $0.145 at 2K [WEB] | not published |
| `heygen/avatar-6/turbo/image-to-video` | $0.05 at 1080p, $0.0875 at 2K [WEB] | not published |
| `bytedance/omnihuman/v2` | $0.105 [WEB] | not published |
| `minimax/h3-max/lip-sync/image-to-video` | $0.05 at 480P, $0.08 at 768P, $0.16 at 1080P, $0.32 at 2K; 1.2 times that above 15 s [OAS] | 23 s for about 7.6 s |
| `fal-ai/sync-lipsync/v3/image-to-video` | $0.1333 | not published |
| `veed/fabric-1.0` | $0.08 at 480p, $0.15 at 720p [OAS] | 56 s for about 7.6 s |
| `fal-ai/kling-video/ai-avatar/v2/standard`, `/pro` | $0.0562, $0.115 [OAS] | not published |

- The audio sets the video length. OmniHuman v2 takes 4 to 300 s of audio, H3 Max 5 s to 15 minutes [TYPES]. I found no limits for the others.
- Prices without a tag appear in both [OAS] and [WEB].
- The speeds come from one fal test, one run per model, queue time included [WEB: <https://fal.ai/learn/tools/ai-lip-sync-generators>].
- The result carries the audio you send. That is stated for H3 Max and HeyGen, and **INFERRED** for the others.

#### `fal-ai/sync-lipsync/v3`

Source: [TYPES], [OAS]. Read 2026-12-22. Page not read: <https://fal.ai/models/fal-ai/sync-lipsync/v3>.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `audio_url` | string (URL) | **yes** | - | URL of the input audio |
| `video_url` | string (URL) | **yes** | - | URL of the input video |
| `enable_safety_checker` | boolean | no | `true` | Leave on. |
| `options` | Sync3GenerationOptions | no | - | Additional Sync.so generation options. If options.sync_mode is set, it overrides the top-level sync_mode field. |
| `sync_mode` | `"cut_off"`, `"loop"`, `"bounce"`, `"silence"`, `"remap"` | no | `"cut_off"` | Lipsync mode when audio and video durations are out of sync. |

Nested types:
- `Sync3GenerationOptions`: `active_speaker_detection`: Sync3ActiveSpeakerDetection (Active speaker detection configuration for videos with multiple people.); `model_mode`: `"lips"`, `"face"`, `"head"`, `"lipsync"`, `"emotion"`, `"talking_head"` (Edit region for the model. This is a Sync.so option primarily used by react-1.); `occlusion_detection_enabled`: boolean (Whether to detect occlusion during generation.); `prompt`: `"happy"`, `"sad"`, `"angry"`, `"disgusted"`, `"surprised"`, `"neutral"` (Emotion prompt for generation. This is a Sync.so option primarily used by react-1.); `sync_mode`: `"cut_off"`, `"loop"`, `"bounce"`, `"silence"`, `"remap"` (Defines how to handle duration mismatches between video and audio inputs.); `temperature`: number (Controls how expressive lipsync can be; 0 is least expressive, 1 is most expressive.)
- `Sync3ActiveSpeakerDetection`: `auto_detect`: boolean (Whether to automatically detect and apply generation to the active speaker.); `bounding_boxes`: number[][] (Per-frame bounding boxes [x1, y1, x2, y2] for the detected face.); `bounding_boxes_url`: string (URL) (URL to a JSON file containing per-frame bounding boxes.); `coordinates`: number[] (Reference point [x, y] on the speaker's face in frame_number.); `face_image`: string (Base64 encoded face image for manual speaker selection.); `frame_number`: number (Frame index for manual speaker selection coordinates.); `use_v2`: boolean (Deprecated Sync.so option for active speaker detection v2.); `v3`: boolean (Whether to use Sync.so's active speaker detection v3.)

- `sync_mode` decides what happens when audio and video lengths differ. `"cut_off"` shortens the result. In most ad edits, trim the audio to the clip first.
- If you also send `options.sync_mode`, it wins over the top-level field. Send only one.

Output: `video`\*: File

```json
{"video_url":"https://example.com/founder.mp4","audio_url":"https://example.com/line-es.mp3","sync_mode":"cut_off"}
```

Response:

```json
{"video":{"url":"https://v3.fal.media/files/example/synced.mp4","content_type":"video/mp4"}}
```

#### `fal-ai/heygen/v3/lipsync/speed` and `/precision`

Both have the same fields. Source: [TYPES], [OAS], [WEB] <https://fal.ai/models/fal-ai/heygen/v3/lipsync/speed>, <https://fal.ai/models/fal-ai/heygen/v3/lipsync/precision>. Read 2026-12-22.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `audio_url` | string (URL) | **yes** | - | URL of the replacement audio file. |
| `video_url` | string (URL) | **yes** | - | URL of the source video to lip-sync. |
| `disable_music_track` | boolean | no | - | Remove background music from the source video. |
| `enable_caption` | boolean | no | - | Generate captions in the output video. |
| `enable_dynamic_duration` | boolean | no | `true` | Allow duration adjustment to match the new audio. |
| `enable_speech_enhancement` | boolean | no | - | Enhance the replacement audio quality. |
| `end_time` | number | no | - | End time in seconds for partial lipsync. |
| `start_time` | number | no | - | Start time in seconds for partial lipsync. |
| `title` | string | no | - | Optional title for the lipsync job. |

`enable_dynamic_duration` is on by default, so the returned clip can have a different length from the source. Send `false` when the clip must keep its slot on the timeline.

Output: `caption_file`: File; `video`\*: File

```json
{"video_url":"https://example.com/founder.mp4","audio_url":"https://example.com/line-es.mp3","enable_dynamic_duration":false}
```

Response:

```json
{"video":{"url":"https://v3.fal.media/files/example/synced.mp4","content_type":"video/mp4"}}
```

`veed/lipsync/v2` takes only `video_url` and `audio_url` (both required) and returns `{"video":{"url":"..."}}` [TYPES].

#### `heygen/avatar-6/image-to-video` and `heygen/avatar-6/turbo/image-to-video`

Both have the same fields. Note where `turbo` sits in the id. Source: [TYPES], [WEB] <https://fal.ai/models/heygen/avatar-6/image-to-video>, <https://fal.ai/models/heygen/avatar-6/turbo/image-to-video>. Read 2026-12-22.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `audio_url` | string (URL) | **yes** | - | URL of the speech audio. It sets the video length. |
| `image_url` | string (URL) | **yes** | - | URL of a photo of the person to animate. |
| `enable_safety_checker` | boolean | no | `true` | Leave on. Relaxing it needs account authorization. |
| `motion_expressiveness` | `"default"`, `"less"` | no | - | Amount of motion. Use 'less' for fewer, smaller gestures and calmer expressions. 'motion_prompt' takes precedence where they overlap. |
| `motion_prompt` | string | no | - | Optional direction for the avatar's motion and expression. |
| `resolution` | `"1080p"`, `"2k"` | no | `"1080p"` | Output resolution. |

Output: `video`\*: File

```json
{"image_url":"https://example.com/creator.png","audio_url":"https://example.com/hook-01.mp3","resolution":"1080p","motion_prompt":"leans in, raises one eyebrow","motion_expressiveness":"default"}
```

Response:

```json
{"video":{"url":"https://v3.fal.media/files/example/avatar.mp4","content_type":"video/mp4"}}
```

#### `bytedance/omnihuman/v2`

Source: [TYPES], [WEB] <https://fal.ai/models/bytedance/omnihuman/v2>. Read 2026-12-22.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `audio_url` | string (URL) | **yes** | - | The URL of the audio file to generate the video. Format: wav or mp3. Max size: 15 MB. Duration between 4 and 300 seconds. |
| `image_url` | string (URL) | **yes** | - | The URL of the image used to generate the video. Format: jpeg, png, webp, bmp, tiff, gif, heic or heif. Max size: 30 MB. Aspect ratio (width/height) between 0.4 and 2.5; width and height between 300 and 6000 pixels. |
| `prompt` | string | no | - | Optional text prompt for precise control of the scene, movements and camera. Supported languages: Chinese, English, Japanese, Korean, Spanish (Mexican) and Indonesian. |

Output: `duration`\*: number; `video`\*: File

```json
{"image_url":"https://example.com/creator.png","audio_url":"https://example.com/hook-01.mp3","prompt":"She talks to camera and holds up the jar, handheld framing"}
```

Response:

```json
{"video":{"url":"https://v3.fal.media/files/example/avatar.mp4","content_type":"video/mp4"},"duration":8.2}
```

#### `minimax/h3-max/lip-sync/image-to-video`

Source: [TYPES], [OAS], [WEB] <https://fal.ai/models/minimax/h3-max/lip-sync/image-to-video>. Read 2026-12-22.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `audio_url` | string (URL) | **yes** | - | Audio to synchronize the mouth movements to, at least 5 seconds long. Supports up to 15 minutes. The output video matches the supplied audio duration. |
| `image_url` | string (URL) | **yes** | - | Photo to animate. Width divided by height must be between 0.4 and 2.5. |
| `enable_safety_checker` | boolean | no | `true` | Leave on. |
| `enable_transcription` | boolean | no | `true` | Transcribe the supplied audio to guide lip synchronization. Turn this off if the audio has a lot of non-word sound, such as music, singing, laughter or noise, which the transcript may turn into words that were never spoken. |
| `resolution` | `"480P"`, `"768P"`, `"1080P"`, `"2K"` | no | `"768P"` | Output resolution. Uses the supported aspect ratio nearest the image. |
| `seed` | number | no | - | Integer for repeatable output. |

Output: `duration`\*: number; `seed`\*: number; `timings`: unknown; `video`\*: File

```json
{"image_url":"https://example.com/creator.png","audio_url":"https://example.com/hook-01.mp3","resolution":"1080P","enable_transcription":true}
```

Response:

```json
{"video":{"url":"https://v3.fal.media/files/example/avatar.mp4","content_type":"video/mp4"},"duration":8.2,"seed":42,"timings":{"inference":9.7}}
```


---

### B6. Speech-to-text and caption timing

| Job | Endpoint | Price | Word timestamps |
|---|---|---|---|
| Transcribe audio | `fal-ai/elevenlabs/speech-to-text/scribe-v2` | $0.008 per minute, 30% more with `keyterms` [WEB] | yes, in seconds |
| Time a script you already have | `fal-ai/elevenlabs/forced-alignment` | $0.22 per hour of audio, rounded **up to a full hour** each call [WEB] | yes, words and characters |

- **For AI voiceovers, use forced alignment.** You already have the script, so captions match it word for word. Because of the rounding, one short voiceover costs $0.22. To save money, use Scribe v2, or join several voiceovers into one file.
- `fal-ai/whisper`, the usual choice for word timestamps, is not in the current catalogue. `fal-ai/wizper` is, but it returns segments, not words [TYPES].
- `microsoft/mai-transcribe-2/speech-to-text` is cheaper at $0.10 per hour, but I could not confirm that it returns word timestamps [WEB].
- **Speed:** not published.

#### `fal-ai/elevenlabs/speech-to-text/scribe-v2`

Source: [TYPES], [WEB] <https://fal.ai/models/fal-ai/elevenlabs/speech-to-text/scribe-v2>. Read 2026-12-22.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `audio_url` | string (URL) | **yes** | - | URL of the audio file to transcribe |
| `diarize` | boolean | no | `true` | Whether to annotate who is speaking |
| `keyterms` | string[] | no | - | Words or sentences to bias the model towards transcribing. Up to 100 keyterms, max 50 characters each. Adds 30% premium over base transcription price. |
| `language_code` | string | no | - | Language code of the audio |
| `tag_audio_events` | boolean | no | `true` | Tag audio events like laughter, applause, etc. |

Output: `language_code`\*: string; `language_probability`\*: number; `text`\*: string; `words`\*: TranscriptionWord[]

Nested output types:
- `TranscriptionWord`: `end`: number (End time in seconds); `speaker_id`: string (Speaker identifier if diarization was enabled); `start`: number (Start time in seconds); `text`\*: string (The transcribed word or audio event); `type`\*: string (Type of element (word, spacing, or audio_event))

- Keep only entries with `type` equal to `"word"`. The list also holds `"spacing"` and `"audio_event"` entries.
- `start` and `end` are optional in the schema, so guard against missing values.
- Whether `audio_url` accepts a video file is not stated. Extract the audio first.
- Leaving out `language_code` should detect the language (**INFERRED**). Whether it wants `en` or `eng` is not stated.

```json
{"audio_url":"https://example.com/vo.mp3","diarize":false,"tag_audio_events":false}
```

Response:

```json
{"text":"Stop scrolling.","language_code":"eng","language_probability":0.99,"words":[{"text":"Stop","type":"word","start":0.08,"end":0.41,"speaker_id":"speaker_0"},{"text":" ","type":"spacing","start":0.41,"end":0.45,"speaker_id":"speaker_0"},{"text":"scrolling.","type":"word","start":0.45,"end":1.02,"speaker_id":"speaker_0"}]}
```

#### `fal-ai/elevenlabs/forced-alignment`

Source: [TYPES], [WEB] <https://fal.ai/models/fal-ai/elevenlabs/forced-alignment>. Read 2026-12-22.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `audio_url` | string (URL) | **yes** | - | URL of the audio file to align. The file can be up to 3 GB and the audio can be up to 10 hours long. |
| `text` | string | **yes** | - | Transcript to align with the audio |

Output: `characters`\*: ForcedAlignmentCharacter[]; `loss`\*: number; `words`\*: ForcedAlignmentWord[]

Nested output types:
- `ForcedAlignmentCharacter`: `end`\*: number (End time in seconds); `start`\*: number (Start time in seconds); `text`\*: string (The aligned character)
- `ForcedAlignmentWord`: `end`\*: number (End time in seconds); `loss`\*: number (Average alignment loss for the word); `start`\*: number (Start time in seconds); `text`\*: string (The word)

```json
{"audio_url":"https://example.com/vo.mp3","text":"Stop scrolling."}
```

Response:

```json
{"words":[{"text":"Stop","start":0.08,"end":0.41,"loss":0.04},{"text":"scrolling.","start":0.45,"end":1.02,"loss":0.06}],"characters":[{"text":"S","start":0.08,"end":0.15},{"text":"t","start":0.15,"end":0.22}],"loss":0.05}
```

---

### B7. Text-to-speech

| Endpoint | Price per 1,000 characters | Text field | Voice field |
|---|---|---|---|
| `elevenlabs/tts/eleven-v4` | $0.08 [OAS, WEB] | `text` | `voice` |
| `elevenlabs/tts/eleven-v4-turbo` | $0.04 [OAS] | `text` | `voice` |
| `fal-ai/minimax/speech-2.8-hd` | $0.10 [OAS, WEB] | `prompt` | `voice_setting.voice_id` |
| `fal-ai/minimax/speech-2.8-turbo` | $0.06 [OAS] | `prompt` | `voice_setting.voice_id` |
| `google/gemini-3.8-flash-tts` | $0.045 [OAS] | `prompt` | `voice` |
| `google/gemini-3.8-flash-lite-tts` | $0.03 [OAS] | `prompt` | `voice` |

**Speed:** not published for these versions.

#### `elevenlabs/tts/eleven-v4` and `elevenlabs/tts/eleven-v4-turbo`

Both have the same fields. Source: [TYPES], [OAS], [WEB] <https://fal.ai/models/elevenlabs/tts/eleven-v4>, <https://fal.ai/models/elevenlabs/tts/eleven-v4-turbo>, <https://fal.ai/learn/devs/how-to-use-elevenlabs-api>. Read 2026-12-22.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `text` | string | **yes** | - | The text to convert to speech. Supports audio tags such as [whispering] and IPA pronunciation enclosed in forward slashes. |
| `apply_text_normalization` | `"auto"`, `"on"`, `"off"` | no | `"auto"` | Whether to normalize text such as numbers and dates before generation. |
| `enable_safety_checker` | boolean | no | `true` | Leave on. Relaxing it needs account authorization. |
| `language_code` | string | no | - | Language code (ISO 639-1) for speech generation and text normalization. |
| `output_format` | `"mp3_22050_32"`, `"mp3_44100_32"`, `"mp3_44100_64"`, `"mp3_44100_96"`, `"mp3_44100_128"`, `"mp3_44100_192"`, `"pcm_8000"`, `"pcm_16000"`, `"pcm_22050"`, `"pcm_24000"`, `"pcm_44100"`, `"pcm_48000"`, `"ulaw_8000"`, `"alaw_8000"`, `"opus_48000_32"`, `"opus_48000_64"`, `"opus_48000_96"`, `"opus_48000_128"`, `"opus_48000_192"` | no | `"mp3_44100_128"` | Output format of the generated audio. Formatted as codec_sample_rate_bitrate. |
| `seed` | number | no | - | Integer for repeatable output. |
| `similarity_boost` | number | no | `0.75` | How closely the output follows the reference voice. Higher values increase similarity but may reduce naturalness. |
| `stability` | number | no | `0.5` | Voice stability. Lower values allow more expressive delivery; higher values make delivery more consistent. |
| `timestamps` | boolean | no | - | Whether to return character-level timing information with the generated audio. |
| `voice` | string | no | `"Rachel"` | The voice to use for speech generation |

- `voice` accepts an ElevenLabs voice id [WEB]. That is the safe choice. The names `Rachel` and `Aria` appear in fal's examples; I found no full list of names.
- There is no speed field. Shorten the script, or change the speed on the timeline.
- The type of the returned `timestamps` is empty in fal's schema. Use B6 for caption timing.

Output: `audio`\*: File; `timestamps`: list of unknown shape

```json
{"text":"Stop scrolling. [whispering] This one is different.","voice":"Rachel","stability":0.5,"similarity_boost":0.75,"output_format":"mp3_44100_128"}
```

Response:

```json
{"audio":{"url":"https://v3.fal.media/files/example/vo.mp3","content_type":"audio/mpeg","file_name":"vo.mp3","file_size":61234}}
```

#### `fal-ai/minimax/speech-2.8-hd` and `fal-ai/minimax/speech-2.8-turbo`

Both have the same fields. Pick this one if you need speed, pitch and emotion controls. Source: [TYPES], [OAS], [WEB] <https://fal.ai/models/fal-ai/minimax/speech-2.8-hd>, <https://fal.ai/models/fal-ai/minimax/speech-2.8-turbo>. Read 2026-12-22.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `prompt` | string | **yes** | - | Text to convert to speech. Use `<#x#>` for pauses (x = 0.01-99.99 seconds). Supports interjection tags: `(laughs)`, `(sighs)`, `(coughs)`, `(clears throat)`, `(gasps)`, `(sniffs)`, `(groans)`, `(yawns)`. |
| `audio_setting` | AudioSetting | no | - | Audio configuration settings |
| `enable_safety_checker` | boolean | no | `true` | Leave on. Relaxing it needs account authorization. |
| `language_boost` | `"Chinese"`, `"Chinese,Yue"`, `"English"`, `"Arabic"`, `"Russian"`, `"Spanish"`, `"French"`, `"Portuguese"`, `"German"`, `"Turkish"`, `"Dutch"`, `"Ukrainian"`, `"Vietnamese"`, `"Indonesian"`, `"Japanese"`, `"Italian"`, `"Korean"`, `"Thai"`, `"Polish"`, `"Romanian"`, `"Greek"`, `"Czech"`, `"Finnish"`, `"Hindi"`, `"Bulgarian"`, `"Danish"`, `"Hebrew"`, `"Malay"`, `"Slovak"`, `"Swedish"`, `"Croatian"`, `"Hungarian"`, `"Norwegian"`, `"Slovenian"`, `"Catalan"`, `"Nynorsk"`, `"Afrikaans"`, `"auto"` | no | - | Enhance recognition of specified languages and dialects |
| `normalization_setting` | LoudnessNormalizationSetting | no | - | Loudness normalization settings for the audio |
| `output_format` | `"url"`, `"hex"` | no | `"hex"` | Format of the output content (non-streaming only) |
| `pronunciation_dict` | PronunciationDict | no | - | Custom pronunciation dictionary for text replacement |
| `voice_modify` | VoiceModify | no | - | Voice modification settings to adjust pitch, intensity, and timbre. |
| `voice_setting` | VoiceSetting | no | - | Voice configuration settings |

Nested types:
- `AudioSetting`: `bitrate`: `32000`, `64000`, `128000`, `256000` = `128000` (Bitrate of generated audio); `channel`: `1`, `2` = `1` (Number of audio channels (1=mono, 2=stereo)); `format`: `"mp3"`, `"pcm"`, `"flac"` = `"mp3"` (Audio format); `sample_rate`: `8000`, `16000`, `22050`, `24000`, `32000`, `44100` = `32000` (Sample rate of generated audio)
- `LoudnessNormalizationSetting`: `enabled`: boolean = `true` (Enable loudness normalization for the audio); `target_loudness`: number = `-18` (Target loudness in LUFS (default -18.0)); `target_peak`: number = `-0.5` (Target peak level in dBTP (default -0.5).); `target_range`: number = `8` (Target loudness range in LU (default 8.0))
- `PronunciationDict`: `tone_list`: string[] (List of pronunciation replacements in format ['text/(pronunciation)', ...]. For Chinese, tones are 1-5.)
- `VoiceModify`: `intensity`: number (Intensity/energy of the voice. Range: -100 to 100. Higher values create more energetic speech.); `pitch`: number (Pitch adjustment in semitones. Range: -100 to 100. Positive values raise pitch, negative values lower it.); `timbre`: number (Timbre adjustment. Range: -100 to 100. Affects the tonal quality of the voice.)
- `VoiceSetting`: `emotion`: `"happy"`, `"sad"`, `"angry"`, `"fearful"`, `"disgusted"`, `"surprised"`, `"neutral"` (Emotion of the generated speech); `english_normalization`: boolean (Enables English text normalization to improve number reading performance, with a slight increase in latency); `pitch`: number (Voice pitch (-12 to 12)); `speed`: number = `1` (Speech speed (0.5-2.0)); `voice_id`: string = `"Wise_Woman"` (Predefined voice ID to use for synthesis); `vol`: number = `1` (Volume (0-10))

- **Send `output_format: "url"`.** The default is `"hex"`.
- The script goes in `prompt`, not `text`.
- The only voice id I could confirm is `Wise_Woman`, the default.

Output: `audio`\*: File; `duration_ms`\*: number

```json
{"prompt":"Stop scrolling.<#0.4#>This one is different.","voice_setting":{"voice_id":"Wise_Woman","speed":1.1,"vol":1,"pitch":0,"emotion":"happy"},"audio_setting":{"format":"mp3","sample_rate":44100,"bitrate":128000,"channel":1},"output_format":"url"}
```

Response:

```json
{"audio":{"url":"https://v3.fal.media/files/example/vo.mp3","content_type":"audio/mpeg"},"duration_ms":2870}
```

#### `google/gemini-3.8-flash-tts` and `google/gemini-3.8-flash-lite-tts`

Both have the same fields. This is the only one here with a full voice list. Source: [TYPES], [OAS]. Read 2026-12-22. Pages not read: <https://fal.ai/models/google/gemini-3.8-flash-tts>, <https://fal.ai/models/google/gemini-3.8-flash-lite-tts>.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `enable_safety_checker` | boolean | no | `true` | Leave on. Relaxing it needs account authorization. |
| `prompt` | string | no | - | The words to say, for one speaker. `<laugh>` and `<sigh>` work inline. Leave it out for dialogue. Everything you send together is limited to 8,192 tokens. |
| `speakers` | SpeakerConfig[] | no | - | Exactly two distinct speaker aliases and their prebuilt voices for dialogue. |
| `style_instructions` | string | no | - | Delivery style, separate from the spoken transcript. Applies to all turns unless overridden. |
| `turns` | SpeechTurn[] | no | - | Ordered dialogue turns, each identifying a configured speaker. |
| `voice` | `"Achernar"`, `"Achird"`, `"Algenib"`, `"Algieba"`, `"Alnilam"`, `"Aoede"`, `"Autonoe"`, `"Callirrhoe"`, `"Charon"`, `"Despina"`, `"Enceladus"`, `"Erinome"`, `"Fenrir"`, `"Gacrux"`, `"Iapetus"`, `"Kore"`, `"Laomedeia"`, `"Leda"`, `"Orus"`, `"Pulcherrima"`, `"Puck"`, `"Rasalgethi"`, `"Sadachbia"`, `"Sadaltager"`, `"Schedar"`, `"Sulafat"`, `"Umbriel"`, `"Vindemiatrix"`, `"Zephyr"`, `"Zubenelgenubi"` | no | `"Kore"` | Prebuilt voice for single-speaker speech. |

Nested types:
- `SpeakerConfig`: `speaker_id`\*: string (Your name for this speaker: letters and digits, no spaces. Use the same one in `turns`.); `voice`\*: `"Achernar"`, `"Achird"`, `"Algenib"`, `"Algieba"`, `"Alnilam"`, `"Aoede"`, `"Autonoe"`, `"Callirrhoe"`, `"Charon"`, `"Despina"`, `"Enceladus"`, `"Erinome"`, `"Fenrir"`, `"Gacrux"`, `"Iapetus"`, `"Kore"`, `"Laomedeia"`, `"Leda"`, `"Orus"`, `"Pulcherrima"`, `"Puck"`, `"Rasalgethi"`, `"Sadachbia"`, `"Sadaltager"`, `"Schedar"`, `"Sulafat"`, `"Umbriel"`, `"Vindemiatrix"`, `"Zephyr"`, `"Zubenelgenubi"` (Voice preset for this speaker.)
- `SpeechTurn`: `speaker_id`\*: string (Alias of a configured speaker.); `style_instructions`: string (Optional delivery style for this turn.); `text`\*: string (Verbatim transcript for this turn.)

- One speaker: send `prompt` and `voice`. Dialogue: send exactly two `speakers` plus `turns`, and leave out `prompt`. The type file marks none of these as required.
- Put directions in `style_instructions`. Text in `prompt` is read aloud word for word.
- There is no output format field.

Output: `audio`\*: File

```json
{"prompt":"Stop scrolling. This one is different.","voice":"Kore","style_instructions":"Confident, quick, a little playful"}
```

Response:

```json
{"audio":{"url":"https://v3.fal.media/files/example/vo.wav","content_type":"audio/wav"}}
```

---

### B8. Music

| Endpoint | Price | Length | Vocals |
|---|---|---|---|
| `elevenlabs/music/v2.5` | $0.60 per minute, rounded up to a full minute [OAS, WEB] | 3 s to 10 minutes | yes; `force_instrumental` turns them off |
| `sonilo/v1.1/text-to-music` | $0.0025 per second per sample; at least 10 s is billed [OAS, TYPES] | up to 10 minutes | not stated |
| `sonilo/v1.1/video-to-music` | $0.009 per second per sample [OAS] | follows the video | not stated |
| `google/lyria-3.5` | $0.10 per track [OAS] | no length field | yes |

- For a 15 s ad, ElevenLabs costs $0.60 because of the rounding, and Sonilo about $0.04.
- If you need cheap sung lyrics, look at `minimax/music-3` ($0.002 per second [OAS]; `prompt` and `lyrics` required). Its schema is not copied here.
- **Speed:** not published.

#### `elevenlabs/music/v2.5`

Source: [TYPES], [OAS], [WEB] <https://fal.ai/models/elevenlabs/music/v2.5>. Read 2026-12-22.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `composition_plan` | MusicV2CompositionPlan | no | - | The chunk-based composition plan for the music |
| `enable_safety_checker` | boolean | no | `true`† | Leave on. Relaxing it needs account authorization. |
| `force_instrumental` | boolean | no | - | If true, guarantees that the generated song will be instrumental. If false, the song may or may not be instrumental depending on the prompt. Can only be used with prompt. |
| `music_length_ms` | number | no | - | The length of the song to generate in milliseconds. Used only in conjunction with prompt. Must be between 3000ms and 600000ms. Optional - if not provided, the model will choose a length based on the prompt. |
| `output_format` | `"mp3_22050_32"`, `"mp3_24000_48"`, `"mp3_44100_32"`, `"mp3_44100_64"`, `"mp3_44100_96"`, `"mp3_44100_128"`, `"mp3_44100_192"`, `"mp3_48000_128"`, `"mp3_48000_192"`, `"mp3_48000_240"`, `"mp3_48000_320"`, `"pcm_8000"`, `"pcm_16000"`, `"pcm_22050"`, `"pcm_24000"`, `"pcm_32000"`, `"pcm_44100"`, `"pcm_48000"`, `"ulaw_8000"`, `"alaw_8000"`, `"opus_48000_32"`, `"opus_48000_64"`, `"opus_48000_96"`, `"opus_48000_128"`, `"opus_48000_192"` | no | `"mp3_48000_192"`† | Codec, sample rate and bitrate, so `mp3_44100_128` is a 44.1 kHz MP3 at 128 kbps. |
| `prompt` | string | no | - | The text prompt describing the music to generate |
| `seed` | number | no | - | Integer for repeatable output. |

Nested types:
- `MusicV2CompositionPlan`: `chunks`\*: MusicGenerationChunk[] (The chunks that make up the generation, in order. At most 30 chunks, totalling between 3000ms and 600000ms.)
- `MusicGenerationChunk`: `audio_reference`: MusicAudioReference (An audio clip whose style conditions this chunk.); `context_adherence`: `"low"`, `"medium"`, `"high"` (How closely this chunk follows the context of its surrounding chunks.); `duration_ms`\*: number (The duration of the chunk in milliseconds. Must be between 3000ms and 120000ms.); `negative_styles`: string[] (The styles and musical directions that should not be present in this chunk.); `positive_styles`\*: string[] (The styles and musical directions that should be present in this chunk. Use English for best results.); `text`\*: string (Lyric lines for this chunk. May start with a section name such as `[Verse 1]`; directions go in `{curly braces}`. At most 30 lines of 200 characters.)
- `MusicAudioReference`: `audio_url`\*: string (URL) (URL of the audio clip to use as the style reference.); `end_ms`: number (End of the window used, in milliseconds. At most 30000 after `start_ms`.); `start_ms`: number (Start of the window used, in milliseconds.); `strength`: `"low"`, `"medium"`, `"high"`, `"xhigh"` (How strongly the model follows the reference.)

† Default copied from a sibling model in fal's type file, not confirmed for this endpoint. Send the value yourself.

- Send `prompt` or `composition_plan`, not both. `music_length_ms` and `force_instrumental` work only with `prompt`; `seed` works only with `composition_plan`.
- Length is in **milliseconds** here. Sonilo uses seconds.

Output: `audio`\*: File

```json
{"prompt":"Punchy modern funk, 112 bpm, bright bass, builds to a hit at 12 seconds","music_length_ms":15000,"force_instrumental":true,"output_format":"mp3_48000_192"}
```

Response:

```json
{"audio":{"url":"https://v3.fal.media/files/example/music.mp3","content_type":"audio/mpeg"}}
```

#### `sonilo/v1.1/text-to-music` and `sonilo/v1.1/video-to-music`

Source: [TYPES], [OAS]. Read 2026-12-22. Pages not read: <https://fal.ai/models/sonilo/v1.1/text-to-music>, <https://fal.ai/models/sonilo/v1.1/video-to-music>.

| Field | On | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|---|
| `prompt` | text | string | **yes** | - | Text prompt describing the music to generate. |
| `video_url` | video | string (URL) | **yes** | - | Public http(s) URL of the source video to score. |
| `duration` | all | number | no | `90` (text); - (video) | text: Seconds, up to 600. You pay per second per sample, and a sample under 10 s is billed as 10 s. video: Seconds of the video to score, counted from `start_offset`. Leave it out for the rest of the video. |
| `num_samples` | all | number | no | `1` | Number of different tracks. |
| `prompt` | video | string | no | - | Optional text prompt steering the musical style. If omitted, a prompt is generated automatically from the video. |
| `prompt_influence` | video | number | no | `0.5` | Turn it up to match the text prompt |
| `start_offset` | video | number | no | - | Optional. Start scoring from this offset (seconds) into the video. Requires Start Offset + Duration <= Video Duration. |

- `duration` defaults to 90 s on text-to-music, and you pay for it. Always send it.
- The files are AAC in an m4a container [TYPES].

Output (both): `audio`\*: the first track; `audios`\*: every track. Read `url` only.

```json
{"prompt":"Warm lo-fi hip hop, dusty drums, no vocals","duration":15,"num_samples":1}
```

Response:

```json
{"audio":{"url":"https://v3.fal.media/files/example/music.m4a","content_type":"audio/mp4"},"audios":[{"url":"https://v3.fal.media/files/example/music.m4a","content_type":"audio/mp4"}]}
```

#### `google/lyria-3.5`

Source: [TYPES], [OAS]. Read 2026-12-22. Page not read: <https://fal.ai/models/google/lyria-3.5>.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `prompt` | string | **yes** | - | The text prompt describing the music you want to generate. Include genre, mood, instrumentation, tempo, and vocal style for best results. Lyria 3 supports vocals, lyrics, and multi-language generation. |
| `enable_safety_checker` | boolean | no | `true`† | Leave on. Relaxing it needs account authorization. |
| `image_url` | string (URL) | no | - | Optional image URL to use as inspiration for music generation. The model will create music that matches the mood and theme of the image. |

† Default copied from a sibling model in fal's type file, not confirmed for this endpoint. Send the value yourself.

Output: `audio`\*: File; `lyrics`: string

```json
{"prompt":"Upbeat indie pop instrumental, claps, 120 bpm, about 30 seconds"}
```

Response:

```json
{"audio":{"url":"https://v3.fal.media/files/example/music.mp3","content_type":"audio/mpeg"}}
```

---

### B9. Sound effects

| Job | Endpoint | Price | Length |
|---|---|---|---|
| From text | `elevenlabs/sound-effects/v3` | $0.002 per second [WEB] | 0.5-30 s |
| From video | `mirelo-ai/sfx2.0/video-to-audio` | $0.015 per second **per sample** [WEB] | 1-600 s |
| From video, cheaper, with timed segments | `sonilo/v1.1/video-to-sound-effects` | $0.009 per second per sample [OAS] | follows the video |

**Speed:** not published. The older Mirelo endpoints stopped working on 2026-12-15 [WEB].

#### `elevenlabs/sound-effects/v3`

Source: [TYPES], [WEB] <https://fal.ai/models/elevenlabs/sound-effects/v3>. Read 2026-12-22.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `text` | string | **yes** | - | The text describing the sound effect to generate |
| `duration_seconds` | number | no | - | Duration in seconds (0.5-30). If None, optimal duration will be determined from prompt. |
| `enable_safety_checker` | boolean | no | `true` | Leave on. Relaxing it needs account authorization. |
| `loop` | boolean | no | - | Whether to create a sound effect that loops smoothly. |
| `output_format` | `"mp3_22050_32"`, `"mp3_44100_32"`, `"mp3_44100_64"`, `"mp3_44100_96"`, `"mp3_44100_128"`, `"mp3_44100_192"`, `"pcm_8000"`, `"pcm_16000"`, `"pcm_22050"`, `"pcm_24000"`, `"pcm_44100"`, `"pcm_48000"`, `"ulaw_8000"`, `"alaw_8000"`, `"opus_48000_32"`, `"opus_48000_64"`, `"opus_48000_96"`, `"opus_48000_128"`, `"opus_48000_192"` | no | `"mp3_44100_128"` | Output format of the generated audio. Formatted as codec_sample_rate_bitrate. |
| `prompt_influence` | number | no | `0.3` | How closely to follow the prompt (0-1). Higher values mean less variation. |

Output: `audio`\*: File

```json
{"text":"Fast whoosh with a soft thud at the end","duration_seconds":1.2,"prompt_influence":0.5,"output_format":"mp3_44100_128"}
```

Response:

```json
{"audio":{"url":"https://v3.fal.media/files/example/whoosh.mp3","content_type":"audio/mpeg"}}
```

#### `mirelo-ai/sfx2.0/video-to-audio`

Source: [TYPES], [WEB] <https://fal.ai/models/mirelo-ai/sfx2.0/video-to-audio>. Read 2026-12-22.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `video_url` | string (URL) | **yes** | - | Video to add sound to: an http(s) URL, or a base64 data URI up to 8 MB. |
| `duration` | number | no | `10` | Seconds of sound to generate, from 1 s to 600 s, clamped to the video's length. Over 10 s generates in 10 s windows. A video shorter than 1 s answers 400. |
| `negative_prompt` | string | no | - | Sounds to keep out of the result, as a short comma-separated list. |
| `num_samples` | number | no | `2` | Number of variations to generate. Billed per sample. |
| `preserve_speech` | boolean | no | `true` | Keep the speech in the input's audio and generate the rest of the soundtrack around it. False generates sound effects only and suppresses speech. |
| `return_speech` | boolean | no | - | Also returns the separated speech as its own mono file in `speech`. Free. Do not layer it over a result made with `preserve_speech: true`: the voices will not line up. |
| `seed` | number | no | - | Integer for repeatable output. |
| `text_prompt` | string | no | - | Optional text guiding the soundtrack. Name sounds the picture does not show, such as off-screen sounds or an ambience bed, to have them worked into it. |
| `upload_audio_bitrate_kbps` | number | no | - | mp3: one of 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320. aac: 32 to 256. An error with `wav` or `flac`. |
| `upload_audio_format` | `"wav"`, `"mp3"`, `"aac"`, `"flac"` | no | `"wav"` | Audio format of each file |

- **`audio` in the output is an array**, with one entry per sample.
- `num_samples` defaults to 2, which doubles the bill. Send `1`.
- `duration` defaults to 10 s and is cut to the video's length. For longer clips, send the clip length.
- It returns audio only, so mix it on the timeline.

Output: `audio`\*: list of file objects (read `url` only); `model`\*: string; `speech`: object, only with `return_speech`

```json
{"video_url":"https://example.com/clip.mp4","text_prompt":"footsteps on gravel, light wind","duration":5,"num_samples":1,"preserve_speech":false,"upload_audio_format":"wav"}
```

Response:

```json
{"audio":[{"url":"https://v3.fal.media/files/example/sfx.wav","content_type":"audio/wav"}],"model":"sfx-2.0"}
```

#### `sonilo/v1.1/video-to-sound-effects`

Source: [TYPES], [OAS]. Read 2026-12-22. Page not read: <https://fal.ai/models/sonilo/v1.1/video-to-sound-effects>.

| Field | Type / allowed values | Required | Default | Notes |
|---|---|---|---|---|
| `video_url` | string (URL) | **yes** | - | Public URL. The sound matches the video's length. |
| `audio_format` | `"wav"`, `"mp3"`, `"aac"`, `"flac"` | no | `"aac"` | Format of the returned audio file: aac (default), mp3, wav, or flac. (The video with sound is always AAC.) |
| `keep_speech_vocal` | boolean | no | - | `true` keeps the original voices and mixes the new sound under them. `false` returns only the new sound. |
| `prompt` | string | no | - | The kind of sound you want. Leave it out to describe each scene automatically. |
| `segments` | SfxSegment[] | no | - | Time ranges with their own sound description. Leave out to split into scenes automatically. |

Nested types:
- `SfxSegment`: `end`: number (Seconds. Must equal the next segment's start.); `prompt`: string = `""` (Sound for this range); `start`: number (Seconds. The first must be 0.)

Output: `audio`\*: file object; `audios`\*: list of file objects (read `url` only); `segments`\*: list of `{start, end, index, meta}`, times in seconds.

```json
{"video_url":"https://example.com/clip.mp4","prompt":"natural kitchen sounds, no music","audio_format":"wav","keep_speech_vocal":false}
```

Response:

```json
{"audio":{"url":"https://v3.fal.media/files/example/sfx.wav","content_type":"audio/wav"},"audios":[{"url":"https://v3.fal.media/files/example/sfx.wav","content_type":"audio/wav"}],"segments":[{"index":0,"start":0,"end":2.4,"meta":{"tags":["pan sizzle"],"skipped":false}}]}
```

---

### B10. Media utilities

Useful as a fallback when you cannot run FFmpeg yourself. All ids are in the current catalogue [TYPES].

| Endpoint | Required input | Output | Price [OAS] |
|---|---|---|---|
| `fal-ai/ffmpeg-api/compose` | `tracks` | `video_url`, `thumbnail_url` (plain strings) | $0.0002 per second |
| `fal-ai/ffmpeg-api/merge-audio-video` | `video_url`, `audio_url`; optional `start_offset` in seconds | `video` | $0.0002 per second |
| `fal-ai/ffmpeg-api/extract-frame` | `video_url`; `frame_type` is `"first"`, `"middle"` or `"last"` | `images` | $0.0002 per second |
| `fal-ai/ffmpeg-api/metadata` | `media_url` | `media` | not read |
| `fal-ai/elevenlabs/audio-isolation` | `audio_url` or `video_url` | `audio` | $0.10 per minute |
| `fal-ai/workflow-utilities/auto-subtitle` | `video_url` | `video`, `transcription`, `subtitle_count` | $0.03 per minute |

`compose` times are in **milliseconds**, and it takes exactly one video or image track plus any number of audio tracks:

```json
{"tracks":[{"id":"v","type":"video","keyframes":[{"timestamp":0,"duration":5000,"url":"https://example.com/a.mp4"},{"timestamp":5000,"duration":4000,"url":"https://example.com/b.mp4"}]},{"id":"vo","type":"audio","keyframes":[{"timestamp":300,"duration":8200,"url":"https://example.com/vo.mp3"}]}]}
```

Response:

```json
{"video_url":"https://v3.fal.media/files/example/final.mp4","thumbnail_url":"https://v3.fal.media/files/example/final.jpg"}
```


---

## C. Platform rules

### C1. Concurrency and rate limits

Source [WEB]: <https://fal.ai/docs/documentation/model-apis/concurrency-limits>.

- **A new account runs 2 requests at a time.** The limit rises by itself with paid invoices over the last four weeks, up to 40. Above 40 you have to contact fal's sales team.
- **The queue never rejects a job because of this limit.** Extra jobs wait as `IN_QUEUE`, and waiting jobs do not count towards the limit. A job is dropped from the queue only if you set a start timeout and it runs out.
- **Synchronous calls to `fal.run` do get rejected**, with HTTP 429 and `error_type` `concurrent_requests_limit`.
- fal may set extra limits on busy models [WEB]. I found no list of them.
- For your interface: a batch of ten hook variations on a new account runs two at a time. Show `queue_position`, so waiting does not look like a hang.

### C2. Media URLs

Source [WEB]: <https://fal.ai/docs/documentation/model-apis/media-expiration>, <https://fal.ai/docs/documentation/model-apis/file-access-controls>, <https://fal.ai/docs/documentation/model-apis/common-parameters>.

- **Lifetime is unclear.** The FAQ says at least 7 days. The headers page says it follows your account setting, and is unlimited if you have not set one. Copy every output to your own storage as soon as the job completes.
- To set it yourself, send `X-Fal-Object-Lifecycle-Preference: {"expiration_duration_seconds":86400}` on submit. `null` means never. Expired files cannot be recovered.
- **URLs are public.** Anyone with the link can open the file. `initial_acl` in the same header restricts access, and signed URLs for restricted files last up to 7 days.
- Do not allow-list a single host. Code and examples show both `v3.fal.media` and `v3b.fal.media` [CODE, OAS].
- Whether the media hosts send CORS headers was not read. A browser editor needs them to draw frames on a canvas or decode with WebCodecs. Serving your own copy avoids the question.
- The JSON of each request and response is also stored: 90 days on one page, 30 on another. Send `X-Fal-Store-IO: 0` to turn that off.

### C3. Content policy

Source [WEB]: <https://fal.ai/docs/documentation/model-apis/errors>.

- A blocked request is a 422 with `type: "content_policy_violation"`. `loc` shows which field caused it. `categories` may be present, for example `sexual`, `violence`, or `model_moderated` when the model's own filter refused.
- Do not retry it with the same input. It can still be charged if the model had started (A8).
- Not every model reports it this way:

| Model | What happens instead |
|---|---|
| Z-Image Turbo | returns a **black image** with HTTP 200 and sets `has_nsfw_concepts` (HTTP 200 is **INFERRED**) |
| FLUX 3 Klein | also returns `has_nsfw_concepts`; check it |
| Veo 3.1 | `auto_fix`, on by default for text-to-video, rewrites the prompt and carries on |
| Any | can return `no_media_generated`, a 422 |

- `safety_tolerance` is a string `"1"` to `"6"` on Nano Banana and Veo, and a number 0 to 4 on FLUX 3.

### C4. Prices and removals change often

- **Price from the API:** `GET https://api.fal.ai/v1/models/pricing?endpoint_id=a,b` with your key, 1 to 50 ids. It returns one main rate per endpoint and leaves out resolution tiers, so keep your own table for those [WEB: <https://fal.ai/docs/platform-apis/v1/models/pricing>].

```json
{"prices":[{"endpoint_id":"fal-ai/flux/dev","unit_price":0.025,"unit":"image","currency":"USD"}],"next_cursor":null,"has_more":false}
```

- **What a job will cost, or did cost, in dollars:** `POST https://api.fal.ai/v1/models/pricing/estimate` estimates a request before you run it. The usage endpoint lists request id, units and dollar cost for each finished request; its URL, `GET https://api.fal.ai/v1/models/usage`, is **INFERRED** from the docs path. I did not read either request format [WEB: <https://fal.ai/docs/platform-apis/v1/models/pricing/estimate>, <https://fal.ai/docs/platform-apis/v1/models/usage>].
- **Is a model still alive:** `GET https://api.fal.ai/v1/models?endpoint_id=<id>` returns `metadata.status`, either `active` or `deprecated`. No key needed [WEB: <https://fal.ai/docs/platform-apis/v1/models>].
- fal removes models at short notice. In December 2026 alone: GLM Image (10th), the older Mirelo SFX models (15th), Gemini 3.1 Flash TTS (18th), and Decart and Lucy (27th) [WEB: <https://fal.ai/changelog>]. Check the status of every endpoint you ship once a day, and keep endpoint ids in configuration rather than in code.

---

## D. What I could not confirm

**Unknown**

| Item | What to do |
|---|---|
| Kling 4.5 preview: image field names, and the input of `/draft-to-video` | Read the live schema first |
| PixVerse V7: all input fields | Read the live schema first |
| Seedance 2.6: whether `duration` is a string; the Flash price | Read the live schema and the model page |
| Nano Banana 3 edit: the full field list and the most reference images allowed | Read the live schema |
| HTTP code when you fetch a result too early | Poll the status first |
| Whether a cancelled run is billed | Compare usage after one test |
| Largest file the upload route accepts | Test with your real limit |
| Full voice lists for ElevenLabs and MiniMax | Let users paste a voice id, or offer the 30 Gemini voices |
| Whether Veo 3.1 still works | Check `metadata.status` |
| Speed of most models | Time them yourself |

**fal's own pages disagree**

| Topic | Versions | What these notes use |
|---|---|---|
| How long requests are stored | 90 or 30 days | neither; copy results at once |
| Webhook retries | 31 over about 1 hour, or 10 over 2 hours | poll as a backup |
| Whether the queue retries 500 and 502 | no, or yes | no |
| How long media lasts | at least 7 days, or unlimited | copy at once |
| Shortest H3 Max clip | 0.92 s or 5 s | test it |
| Largest HappyWan resolution | 720p or 1080p | 1080p |
| Seedream 5.5 at 2K | $0.0525 or $0.0405 | $0.0525 |
| BiRefNet v2 | $0 or $0.000575 per compute second | either is close to free |

An id that is missing from the 2026-12-02 type file is not proof that a model is gone. `bytedance/seedance-2.5/text-to-video` was active in October and is not in that file.

---

## E. Recommended defaults

| Job | Quality tier | Price | Cheap tier | Price |
|---|---|---|---|---|
| Text-to-video | `kling/v4/text-to-video` | $0.235/s at 1080p | `minimax/h3-max-turbo/text-to-video` | $0.04/s at 768P |
| Image-to-video | `kling/v4/image-to-video` | $0.235/s at 1080p | `minimax/h3-max-turbo/image-to-video` | $0.04/s at 768P |
| Video that keeps a product consistent | `kling/v4/reference-to-video` | $0.235/s at 1080p, images only | `minimax/h3-max/reference-to-video` | $0.08/s at 768P |
| Text-to-image | `openai/gpt-image-2.6/sunburst/text-to-image` | $0.053 at 1024x1024, `high` | `fal-ai/z-image/turbo` | $0.005 per megapixel |
| Text inside an image | `ideogram/v4.6` at `high` | $0.10 | `ideogram/v4.6` at `low` | $0.03 |
| Product into a new scene | `openai/gpt-image-2.6/sunburst/edit` | about $0.053 plus input images | `bytedance/seedream/v5.5/edit` | $0.03 plus $0.012 per input image |
| Background removal, image | `bria/rmbg-3` | $0.018 | `fal-ai/birefnet/v2` | close to free |
| Background removal, video | `bria/video/background-removal/v3` | $0.05/s | `veed/video-background-removal/fast` | $0.012 per 30 frames |
| Upscale, image | `topaz/upscale/image/precision` | $0.08 per 24 megapixels | `fal-ai/seedvr/upscale/image` | $0.001 per megapixel |
| Upscale, video | `topaz/upscale/video/precision` | $0.20 per 10 s at 1080p | `fal-ai/bytedance-upscaler/upscale/video` | $0.0072/s at 1080p |
| Lip-sync on footage | `fal-ai/sync-lipsync/v3` | $0.1333/s | `fal-ai/heygen/v3/lipsync/speed` | $0.05/s |
| Talking avatar from a photo | `heygen/avatar-6/image-to-video` | $0.10/s at 1080p | `heygen/avatar-6/turbo/image-to-video` | $0.05/s at 1080p |
| Transcription | `fal-ai/elevenlabs/speech-to-text/scribe-v2` | $0.008 per minute | the same | |
| Captions for an AI voiceover | `fal-ai/elevenlabs/forced-alignment` | $0.22 per call, up to 1 hour | `fal-ai/elevenlabs/speech-to-text/scribe-v2` | $0.008 per minute |
| Voiceover | `elevenlabs/tts/eleven-v4` | $0.08 per 1,000 characters | `elevenlabs/tts/eleven-v4-turbo` | $0.04 per 1,000 characters |
| Music | `elevenlabs/music/v2.5` | $0.60 per started minute | `sonilo/v1.1/text-to-music` | $0.0025/s |
| Sound effect from text | `elevenlabs/sound-effects/v3` | $0.002/s | the same | |
| Sound effects from video | `mirelo-ai/sfx2.0/video-to-audio` | $0.015/s per sample | `sonilo/v1.1/video-to-sound-effects` | $0.009/s |

**How I chose**

- I read the full input schema of every model in this table in fal's own type file. That is why the newest models are not in it.
- **Video, quality tier:** Kling 4.0 gives the most control for ads: product elements, first, middle and last frames, several shots in one clip, and prompt-based editing of real footage. It is slow, about 4 minutes for 10 s, and I found no independent ranking that includes it.
- **Check HappyWan next.** It costs less ($0.20/s at 1080p), its audio can be turned off, and it is tied for first in the latest independent image-to-video ranking I found (Artificial Analysis, December 2026, reported by sandbase.ai). Confirm its schema first.
- **If waiting matters more than price,** use FLUX 3 Max: about 12 s of inference for a 10 s clip, at $0.29/s for 1080p upscaled from 720p.
- **Images:** GPT Image 2.6 Sunburst is first in the December text-to-image ranking I found, reported second hand. For edits, its predecessor 2.5 ranks first on one board. Nano Banana 3 is close behind on both.
- **Everything else:** I read no independent ranking. "Quality" there is my judgement from fal's descriptions and the price tier.
