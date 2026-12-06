# FINORA NEXUS — Demo Video Recording & Production Notes

## Production Summary
- **Output Video:** `submission/FINORA_NEXUS_Demo_Video.mp4`
- **Resolution & Frame Rate:** `1920 × 1080` (16:9 Full HD), `30 fps`, H.264 (`yuv420p`)
- **Total Duration:** `2:30` (`150.0` seconds)
- **Audio / Captions:** Clean, high-contrast on-screen captions and section badges aligned to `submission/FINORA_NEXUS_Demo_Script.md` (used in place of artificial voiceover).

## Tooling & Budget (₹0)
- **Screen Capture:** Playwright Chromium (`1920 × 1080` live browser video capture) against the running local FINORA NEXUS web app (`http://localhost:5173`) and Fastify API (`http://localhost:3001`).
- **Database & AI:** Local Docker `finora-postgres` (read-only demonstration; no database reset, truncation, reseed, or real-money execution) and local Ollama (`qwen3:1.7b` at `http://localhost:11434`).
- **Editing & Encoding:** Python Pillow (`11.3.0`) for caption/title overlays & official closing slate + bundled static `ffmpeg` (`imageio-ffmpeg`). Zero paid tools, fonts, APIs, or music assets used.

## Storyboard Chapters
1. `0:00–0:20` — Introduction & Wealth Dashboard (`/`)
2. `0:20–0:45` — Portfolio Intelligence (`/portfolio`)
3. `0:45–1:10` — AI Companion with live Ollama `qwen3:1.7b` (`/ai-agent`)
4. `1:10–1:35` — Risk Analysis & Guardrails (`/risk`)
5. `1:35–2:05` — Paper Trading & Human Approval (`/paper-trading`)
6. `2:05–2:20` — Goals & Strategy What-If Preview (`/goals` & `/strategy`)
7. `2:20–2:30` — Closing Dashboard & Official `FINORA — A NIVORA Product` Slate

## Safety & Integrity Verification
- Used only `Demo Investor Session` (`Paper Mode`) with `illustrative_seed` data.
- Cancelled/avoided committing any simulated paper order or strategy mutation during recording.
- No `.env` values, API keys, credentials, or personal financial data displayed.
- Source code, Git history (`2a9a2f0` on `main`), and database state remain untouched.
