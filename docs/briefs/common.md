# Common brief for everyone building Cutroom

## What we are building
A local-first, AI-driven video editor for two jobs: short CLIPS cut from long footage, and performance ADS. It has the depth of
Premiere Pro / DaVinci Resolve for the parts those two jobs need, and every manual function can also be done by the AI.
A Node server on 127.0.0.1 (files, ffmpeg, vendor keys) plus a browser UI. Bring-your-own API keys. "Cutroom" is a working title.

The owner wants the depth of Premiere Pro or DaVinci Resolve, driven by AI, with manual editing whenever it is needed: product images,
background removal, clips, hook variations, b-roll, AI clips, voiceovers, real footage, uploads of files and whole folders.
This is meant to be used for real work, not a demo. Things that look finished but do not work are worse than things left out.

## Repo (npm workspaces, TypeScript everywhere)
- packages/core    document model (types.ts), every edit as a command, frame evaluation, registries, API contract (api.ts). DONE. Read-only for you.
- packages/engine  WebGL2 compositor, decoding, audio, playback, export. Seams in src/contract.ts.
- apps/server      Hono server. Seams in src/contracts.ts.
- apps/web         React 19 + Vite 8 UI.
Read packages/core/src/types.ts and api.ts first, then the contract file of your package. Units are documented at the top of types.ts.

## Rules
- Touch only the files your brief gives you. If a contract or a core file is wrong or missing something, do not edit it: work
  around it if you can and tell the coordinator in your report (or send a message to "main" if it blocks you).
- No git commands that change anything (no add, commit, stash, checkout, reset). The coordinator commits.
- No npm installs and no new dependencies. Everything available is already in node_modules.
- Never call real vendor APIs in tests, and never use this machine's own Claude/Anthropic environment variables or sign-in.
  Tests run against local mock servers, with ANTHROPIC_* removed from the child env.
- Several people share 4 CPU cores. Keep any single command under about a minute, split longer runs, stop what you start (by pid; other
  people have servers and browsers running). Temporary files go outside the repo.
- Never leave dead code, commented-out code, TODOs or console.log behind.

## Style
TypeScript strict (noUncheckedIndexedAccess, verbatimModuleSyntax), 2 spaces, single quotes, semicolons, extensionless relative imports.
Match the existing core files: compact code, small functions, precise names. Comments explain why, or a non-obvious fact, in plain
words. No comment that repeats the code, no banners inside functions, no mention of AI models or of this brief in code.
Every message a user can see says what happened and what to do about it, in plain English, British or American spelling as already used nearby.
Typecheck your package with `npx tsc -p <package dir> --noEmit` (fast). Unit tests are `*.test.ts` next to the code, run with
`npx vitest run <path>`.

## Verify for real
Run what you build and look at the result: ffprobe the files, read pixels, open the page, take a screenshot and view it with the Read tool.
Test the unhappy paths too. Do not report something as working unless you saw it work; say plainly what you did not or could not test.

## Report back
Finish with a short report: what exists and how to use it (exported functions with signatures), what you verified and how, what is
missing or weak, anything other people must know, and any contract problem you hit. No long file listings.
