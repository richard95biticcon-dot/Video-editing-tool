# Cutroom (working title)

An AI-driven video editor for two jobs: short clips cut from long recordings, and ads. Everything you can do by hand on the timeline, the AI can do
too, and you can take over at any point. It uses your own API keys, and runs in one of two ways:

- **On the web, for every computer you use:** one address, one password, all your projects. [docs/ONLINE.md](docs/ONLINE.md) says how.
- **On one computer,** as below. Nothing leaves it but what you send to an AI service.

It is being built. `docs/STATUS.md` says what works today, and `docs/GUIDE.md` how to make an ad, clips and everything else with it.

## Set up on a Mac

You need [Node](https://nodejs.org) 22.12 or newer, and Chrome or Edge. `npm run doctor` says what is missing. Put the folder somewhere iCloud does not copy,
your home folder for example: videos and their working copies are large.

```bash
git clone https://github.com/richard95biticcon-dot/video-editing-tool.git
```

```bash
cd video-editing-tool && npm install
```

```bash
npm start
```

It opens by itself, in Chrome or a relative of it when there is one, at http://127.0.0.1:4317. It was not tried in Safari or Firefox. ffmpeg is included; if you
have Homebrew, `brew install ffmpeg` gives a newer one, which is used when present. When the Mac asks whether the Terminal may use a folder or a drive, say yes, or
the files in it cannot be read.

## Keys

Without any key you can edit, caption, cut out backgrounds, use the built-in sounds and music, and export. Keys add the rest. Enter them in the app under
Settings; they stay on your computer. Before anything is paid for, the app shows the price.

| Key | What it adds |
| - | - |
| Claude | The copilot, hooks, scripts, finding the best moments |
| ElevenLabs | Voiceovers, transcripts, music, sound effects |
| fal | AI video, pictures, lip sync |
| OpenAI, Google | Pictures, video, transcripts |
| HeyGen, Hedra | Presenters who speak your script |
| Pexels, Pixabay | Free stock footage |
| Openverse (no key needed) | Free music and sounds that may be used in ads |

For Claude you can also use a sign-in instead of a key: `ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart`

## Your projects

They save themselves, in the folder `data/`. To keep one safe, or to go on with it on another computer, choose "Save as one file" in the menu beside its name.
Everything is in that file, also the media you only linked. On the other computer, open it on the start page.

## With Claude Code or the Claude app

An assistant you already use can work in it too, with the same tools as the copilot inside. Switch it on under Settings, Other assistants; the page shows the
command for Claude Code and the entry for the Claude app. Then ask there, for example: "Open my launch project in Cutroom, cut out the pauses and export it."
You see every step in the window, can stop it and take it back, and prices are still asked there.

## Building on it

`CLAUDE.md` is the guide to the code, and Claude Code reads it by itself. `npm run dev` starts everything with live reload.
