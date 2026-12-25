# Cutroom on every computer

One copy of Cutroom runs on the web, under an address of its own. Every computer opens that address in Chrome or Edge and signs in with one password.
Projects, media, exports and API keys are all there, so it does not matter which computer you sit at, and nothing has to be installed.

## Put it on the web

This uses [Render](https://render.com), which reads `render.yaml` in this repository and does the rest. You need an account there and a way to pay.

1. Open [this link](https://render.com/deploy?repo=https://github.com/richard95biticcon-dot/video-editing-tool) and sign in or make an account.
2. It asks for `CUTROOM_PASSWORD`. Make up a new one with at least 12 characters, best with your password manager. It guards everything you have in Cutroom, API keys
   included.
3. Look at the price, then confirm. The first start takes about ten minutes.
4. Open the address that Render shows, something like `https://cutroom-ab12.onrender.com`, and sign in. Save it as a bookmark, or in Chrome under "Cast, save and share",
   "Install page as app", which gives it a window and an icon of its own.
5. On every other computer: the same address, the same password.

**What it costs**, as Render's price list said on 25 December 2026: $25 a month for the computer (1 processor, 2 GB of memory) and $5 for a disk of 20 GB. 5 GB of downloads a month
are included, after that it is $0.15 per GB, and playing footage counts. The disk can be made larger later, never smaller.

## What is different from a copy on your own computer

- Files are uploaded. How long that takes depends on your connection: 5 GB over 20 Mbit/s take about 35 minutes. Keep the page open until they are in.
- Files cannot be linked from a folder on your disk, and Claude Code cannot work in it.
- Videos come out as MP4 (H.264). ProRes, H.265, WebM and GIF need a copy on your own computer.
- Heavy sections are not drawn ahead for playback.
- Browsers keep the free AI models and the undo steps for themselves, so those are not the same on every computer.

Two windows on one project follow each other, but one person at a time is what it is made for. Everybody with the password sees everything.

Projects from another copy come along with "Save as one file" there and "Open a file" here.

## Look after it

- **Update:** in Render, open the service and choose "Manual Deploy", "Deploy latest commit". It is away for a minute or two. Wait until no export is running.
- **New password:** change `CUTROOM_PASSWORD` under "Environment". That signs out every computer. "Sign out on every computer" is also in Settings, under "Your Cutroom".
- **Backups:** Render keeps a copy of the disk of each of the last seven days. Save what matters as one file as well.
- **Own address:** add the domain under "Settings", "Custom Domains", and set `CUTROOM_PUBLIC_URL` to it, for example `https://edit.example.com`.

## Somewhere else

The `Dockerfile` runs at any service that takes containers and offers a disk. It needs:

| Setting | What |
| - | - |
| `CUTROOM_PASSWORD` | At least 12 characters. It does not start without one |
| `CUTROOM_PUBLIC_URL` | The whole address, starting with https:// (at Render it is found by itself) |
| `PORT` | Where the service expects it, if that is not 4317 |
| A disk at `/data` | Without one everything is gone after a restart |

The service has to take in https and pass on the name of the host. Only one copy may work on a disk at a time.
