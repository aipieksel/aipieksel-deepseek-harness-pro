<p align="center"><img src="Resources/AppIcon.svg" width="112" alt="AIPieksel DeepSeek Harness Pro app icon"></p>

# AIPieksel DeepSeek Harness Pro

**Turn DeepSeek Harness into a multi-project AI engineering cockpit—with native macOS launching, signed-in Codex & Grok CLI models, local Metal GPU voice dictation, interactive HTML/image comments, persistent Tasks, and zero repeated setup.**

AIPieksel DeepSeek Harness Pro pairs a **native macOS SwiftUI launcher** with the self-contained **AIPieksel DeepSeek Harness Pro** plugin (`aipieksel-dsh-pro` v1.0.0) and a single `aipieksel-dsh-pro` CLI entrypoint. Add your projects once, launch isolated Harness web workspaces on dedicated ports, share one DeepSeek credentials file across every project, and unlock a full suite of native-UI power tools without touching upstream Harness internals.

- **Multi-model AI with your existing CLI logins:** Use **Codex CLI · ChatGPT login** and **Grok CLI · Grok login** right inside Harness's native model picker—no xAI API key needed, no copied credentials, and strict fail-closed tool routing where Harness always owns execution and permissions.
- **Private local voice dictation & AI cleanup:** Record directly in chat with a live 9-bar waveform, transcribe locally on Apple Silicon (M1+ Metal GPU) via **MLX Whisper Turbo** (`whisper-large-v3-turbo`), auto-clean with 6 editable engineering prompts, or **say "go" to send hands-free**—with session-safe recovery so switching chats never loses a recording.
- **Native macOS multi-project launcher:** Manage every project from one SwiftUI sidebar with favorites, search, launch-count sorting, manual drag-to-reorder, live running indicators, redacted launch logs, and one-click `dsh-<project>` terminal shortcuts.
- **Side-by-side Files, live previews & visual comments:** Click any file or bare path in chat to open an in-app preview beside the file tree; inspect HTML elements or images with text or voice comments and attach local assets straight into chat.
- **Persistent Tasks, blocking Questions & anti-stall guard:** Agents publish reload-safe checklists above the composer (with one-click **Resume pending tasks**), pause cleanly for structured answers, and receive automatic nudges if an active goal loops on read-only inspection.
- **Zero-config instructions, global skills & session bundles:** Automatically loads `AGENTS.md`, `CLAUDE.md`, `instructions.md`, and `.github/copilot-instructions.md`, discovers global & custom skill folders with **per-project opt-in switches**, and exports chats, single responses, or auto-saved ZIP bundles.

---

## Contents

- [Quick install (macOS)](#quick-install-macos)
- [Native macOS Launcher & CLI](#native-macos-launcher--cli)
- [What's inside AIPieksel DeepSeek Harness Pro](#whats-inside-aipieksel-deepseek-harness-pro)
- [Settings at a glance](#settings-at-a-glance)
- [Self-contained data layout](#self-contained-data-layout)
- [Commands & environment variables](#commands--environment-variables)
- [Repository layout](#repository-layout)
- [Development & tests](#development--tests)
- [Rights](#rights)

---

## Quick install (macOS)

**Requirements:**
- **macOS 14+ (Intel or Apple Silicon)** for the native SwiftUI launcher, CLI entrypoint, Codex/Grok CLI routes, Files previews & comments, Tasks, Questions, Skills, Instructions, Exports, and selected-text AI cleanup.
- **Apple Silicon (M1 or newer with Metal)** specifically for local on-device voice transcription (`mlx-whisper`). On Intel Macs, the app builds and runs normally with dictation disabled.
- Xcode Command Line Tools, Node.js, and an installed DeepSeek Harness runtime at `~/.local/share/deepseek-harness/runtime` (override with `DSH_RUNTIME`).

```bash
git clone https://github.com/aipieksel/aipieksel-deepseek-harness-pro.git
cd aipieksel-deepseek-harness-pro
./script/build_and_run.sh
```

One command handles everything:
1. Installs the self-contained **AIPieksel DeepSeek Harness Pro** plugin (`plugins/aipieksel-dsh-pro`) and its bundled integrations (no sibling checkouts needed).
2. Runs the idempotent speech runtime bootstrap (`plugins/aipieksel-dsh-pro/scripts/bootstrap.sh`):
   - Creates `data/runtime/voice-venv` and installs `mlx-whisper` + `huggingface_hub`.
   - Uses your existing `ffmpeg` or installs it via Homebrew when available.
   - Reuses any configured Whisper model path, or downloads `mlx-community/whisper-large-v3-turbo` into `data/models/`.
   - **Never breaks the build**—any missing download is reported in **Settings → Harness Pro → Recording** and retried automatically in the background on future launches.
3. Builds, signs, installs `/Applications/AIPieksel DeepSeek Harness Pro.app`, links `~/.local/bin/aipieksel-dsh-pro` (plus compatibility aliases `dsh-harness-pro` and `dsh-project`), and opens the app.

*(Any previously installed `DeepSeek Harness Launcher.app` is left untouched for comparison.)*

---

## Native macOS Launcher & CLI

Run isolated DeepSeek Harness web workspaces per project without juggling ports, tabs, or credentials:

- **Smart project sidebar:** Search by name, path, or port; star favorites (with a **Favorites only** toggle); sort by **Recently used**, **Most used**, **Name**, or **Manual order** (drag-and-drop or right-click Move Up/Down); see live green running dots and launch counts (`· 12×`).
- **One-click project controls:** Pick folders natively, reveal in Finder, configure dedicated ports, toggle **Disable token auth** (`DSH_DISABLE_BROWSER_TOKEN=1` for direct `http://127.0.0.1:<port>/` access), Launch (`⌘↩`), Stop, Open in browser, create a `~/.local/bin/dsh-<name>` terminal shortcut, and watch live output with launch tokens automatically redacted (`token=<redacted>`).
- **One shared credentials file:** Every project launched by the app or CLI shares one managed DeepSeek credentials document (`~/.local/share/deepseek-harness/shared/.credentials.yaml`), automatically seeded from existing project keys—add your API key once and use it everywhere.
- **Auto-seeded workspaces:** Launches automatically seed each project's `workspace.json` and recover stripped Dock `PATH`/`TMPDIR` environments.

---

## What's inside AIPieksel DeepSeek Harness Pro

Everything in the browser UI is built with **Harness's own native UI primitives, slots, and theme tokens**—zero custom dark-mode hacks, zero foreign UI kits. See the [complete AIPieksel DeepSeek Harness Pro plugin documentation](plugins/aipieksel-dsh-pro/README.md) for full details.

### Multi-Provider AI (Codex CLI & Grok CLI)
- Pick **Codex CLI · ChatGPT login** or **Grok CLI · Grok login** straight from the native model selector (legacy `openai-codex` and `xai` sessions auto-route seamlessly).
- Inspect discovered executables, login status, and terminal sign-in commands in **Settings → Models → Details**.
- **Strict Harness security boundary:** CLIs return structured JSON (`text` + `toolCalls`) validated against Harness's real tool schemas; nested CLI tools, subagents, and backend web search are disabled so Harness always enforces your session's permissions.

### Private Voice Dictation & AI Cleanup
- **On-device Metal GPU transcription (Apple Silicon M1+):** Runs `mlx-whisper` locally with a warm worker that auto-unloads after 5 minutes of idle time. Audio never leaves your machine for transcription.
- **Hands-free "Say 'go' to send":** Pause briefly and say *"go"* to automatically stop recording, strip the trigger phrase, clean the text, and send/queue it.
- **AI transcript cleanup & selected-text polish:** Use the **Broom** button to clean highlighted composer text (works on any macOS 14+ Mac) or auto-clean every recording with 6 built-in prompts (`default-cleanup`, `developer`, `agent-brief`, `agent-tasks`, `bullet-list`, `dev-checklist`), all editable as atomic user overrides.
- **Bulletproof session safety:** Audio is saved to disk *before* transcription starts. Switching chats mid-recording or mid-transcription never loses or misroutes your text—it merges cleanly into the owning chat's live caret, queues to the owning session ID, shows cross-chat stop/send controls, and keeps every recording recoverable in **Saved recordings**.

### Files Explorer, Live Previews & Visual Comments
- **Always-beside-you split layout:** Click **Open Files** or any file path in chat to view previews on the **left** while the file tree stays docked on the **right**, with independent **Hide file manager**, **Hide preview**, and native **Collapse right sidebar** buttons.
- **Clickable project paths everywhere:** Bare file paths in replies (`outputs/report.md`, `src/app.ts:42`), inline code paths, and local Markdown links automatically open in-app previews (or reveal and expand folders in Files)—while keeping URLs, code fences, and version numbers untouched.
- **Interactive HTML & image comments:** Preview `.html`/`.htm` (with local relative images, CSS, and scripts bundled inside a sandboxed iframe) and `.png`/`.jpg`/`.webp`/`.gif`/`.svg`. Click or right-click any HTML element or image to **Add Comment**, **Add Comment with Voice**, or **Add to Chat** (attaching real file/image bytes).
- **Full Files context menu:** Right-click any file or folder for Add to Chat, Add Comment (text/voice), Open, Open in New Tab (HTML), Copy Path / Relative Path / Name, Reveal in Finder, and Open with Default App.

### Tasks, Blocking Questions & Anti-Stall Guard
- **Persistent Tasks accordion:** Agents publish and merge checklists via `harness_pro_update_checklist` directly above the composer with live `completed / total` counts, reload persistence, and one-click **Resume pending tasks** (queuing only pending/blocked items while preserving your draft). Includes a downloadable **Checklist Integration Kit** for external skills.
- **Blocking Questions (`harness_pro_ask_question`):** Agents pause cleanly and present native choice/free-text modals (1–3 questions) instead of guessing or timing out.
- **Active Goal Anti-Stall Guard:** Detects when an active goal gets stuck in read-only inspection loops (6+ inspection steps with ≥3 exact repeats, or 10+ inspection steps) and injects targeted guidance to advance the task—without forcing edits or altering permissions.

### Instructions, Global Skills & Session Exports
- **Automatic multi-ecosystem project instructions:** Loads `instructions.md`, `INSTRUCTIONS.md`, and `.github/copilot-instructions.md` from `.git` root down to the session directory alongside Harness's native `AGENTS.md` and `CLAUDE.md`, plus personal (`~/.copilot/instructions`) and workspace (`.github/instructions`) instruction cards.
- **Global skill discovery & per-project switches:** Auto-discovers nested/symlinked skills under `~/.agents/skills`, `~/.codex/skills`, `$CODEX_HOME/skills`, and local Codex Pro profiles, plus custom user-wide **Skill folders** you manage live. Every skill starts **disabled by default** and toggles independently per project.
- **One-click Markdown & ZIP exports + Auto-save:** Export the full chat (`.md`), any single assistant response (`-response.md`), or a full session ZIP bundle (`session.md` + per-turn `chats/NNN-*.md` + `README.md`), or enable **Auto-save sessions** to snapshot ZIP bundles after every sent message and finished turn.
- **Clickable export paths:** The saved path in the status line opens in Preview; right-click it to copy the full path or the project-relative path.
- **Power-user polish:** Shell-style `Up`/`Down` composer history (up to 100 sent messages), sidebar **Group by activity** (Working vs. Recent), and a pinned high-contrast black-and-white favicon so multi-port tabs stay visually consistent.

---

## Settings at a glance

Open **Settings → Harness Pro** (or jump from **Settings → Plugins → Harness Pro**) to access seven native tabs:

| Tab | What you control |
| --- | --- |
| **General** | After-recording delivery (**Keep as draft** vs. **Send or queue**) and **Say "go" to send**. |
| **Recording** | Live **Speech runtime** health check (plugin, microphone integration, Python, Whisper model, FFmpeg) with one-click **Install / repair runtime**, custom paths, recordings folder, and **Saved recordings** recovery modal. |
| **Cleanup** | Automatic cleanup toggle, CLI cleanup provider/model (`Codex CLI` or `Grok CLI`), and editable native cleanup prompt cards. |
| **Sessions** | **Auto-save sessions** toggle, **Group sessions by activity**, and **Session export base folder**. |
| **Agents** | Native Harness Agent Presets controller (create, duplicate, view, and manage presets shared with the main picker). |
| **Instructions** | Personal (`~/.copilot/instructions`) and workspace (`.github/instructions`) Markdown instruction cards and editor. |
| **Skills** | Built-in roots, live **Skill folders** (Add / Edit / Delete), searchable per-project skill catalog with opt-in switches, read-only skill viewer, and **Checklist integration kit** download. |

---

## Self-contained data layout

All user-generated state, audio, exports, and speech runtimes live neatly under the repo's local `data/` directory (excluded from git locally):

```text
data/
  state/                         settings.json, checklists, prompt overrides, selected agents, per-project skill policies
  recordings/                    shared dictation audio (audio.original, audio.wav, raw.txt, cleaned.txt, recording.json)
  sessions/<project-slug>/       auto-save ZIP bundles and manual chat/response Markdown exports
  runtime/voice-venv/            isolated Python venv (mlx-whisper, huggingface_hub)
  models/whisper-large-v3-turbo/ downloaded local Whisper model weights
  logs/bootstrap.log             background runtime bootstrap log
```

- Harness's own per-project internal session logs remain at `~/.local/share/deepseek-harness/projects/<name>/state`.
- Existing configured Whisper model paths (such as models on an external drive) are preserved automatically; older recording folders stay searchable in **Saved recordings**.
- Pre-rename state from `~/.harness-pro/harness` or `~/.agents-pro/harness` is migrated once into `data/state` while keeping the original directory as a backup.

---

## Commands & environment variables

```bash
# Build, sign, install, and launch the macOS app (modes: run | --debug | --logs | --telemetry | --verify)
./script/build_and_run.sh

# Install plugin dependencies & run speech runtime check manually
./plugins/aipieksel-dsh-pro/scripts/install.sh
./plugins/aipieksel-dsh-pro/scripts/bootstrap.sh
./plugins/aipieksel-dsh-pro/scripts/install-voice.sh   # compatibility wrapper for bootstrap.sh

# Launch projects directly from the terminal
aipieksel-dsh-pro <project-name-or-path> [--port PORT] [--host HOST] [--open] [--no-token] [-- <extra dsh web args>]
aipieksel-dsh-pro --list
aipieksel-dsh-pro --config
dsh-harness-pro <project>                              # compatibility alias
dsh-project <project>                                  # compatibility alias
```

| Environment variable | Purpose |
| --- | --- |
| `DSH_RUNTIME` | Override DeepSeek Harness runtime path (default `~/.local/share/deepseek-harness/runtime`). |
| `DSH_DISABLE_BROWSER_TOKEN=1` | Skip launch-token cookie exchange (also set by `--no-token` or the app switch; see `runtime-patches/README.md`). |
| `HARNESS_PRO_DATA` / `HARNESS_PRO_HOME` | Override the `data/` root or `data/state/` directory. |
| `HARNESS_PRO_CODEX` / `HARNESS_PRO_GROK` | Explicit paths to the `codex` or `grok` CLI executables. |
| `HARNESS_PRO_MLX_PYTHON` / `HARNESS_PRO_MLX_MODEL` | Explicit Python venv executable or local MLX Whisper model directory. |
| `HARNESS_PRO_SKIP_BOOTSTRAP=1` | Skip the background runtime bootstrap check on project launch. |

---

## Repository layout

- `Sources/` — Native macOS SwiftUI launcher (`App`, `Models`, `Services`, `Stores`, `Support`, `Views`).
- `script/` — `aipieksel-dsh-pro` CLI launcher, `install-launcher.sh` symlink installer, and `build_and_run.sh` app builder.
- `plugins/aipieksel-dsh-pro/` — Self-contained **AIPieksel DeepSeek Harness Pro** v1.0.0 web/server plugin:
  - `lib/` — Server routes, native UI slot extensions, skill policy, goal anti-stall guard, exports, ZIP writer, and checklist store.
  - `integrations/` — Vendored `@aipieksel/deepseek-codex-grok-cli-integration` and `@aipieksel/deepseek-microphone-cleanup-integration` packages (originally from [Codex/Grok CLI](https://github.com/aipieksel/deepseek-codex-grok-cli-integration) and [microphone/cleanup](https://github.com/aipieksel/deepseek-microphone-cleanup-integration)).
  - `prompts/` — Six immutable built-in dictation cleanup prompts.
  - `skill-integration/checklists/` — Portable checklist protocol, Python payload/resume adapters, and downloadable kit ZIP.
  - `scripts/` — Dependency install, speech runtime bootstrap, and shared-credentials manager.
- `runtime-patches/` — Notes on the optional `DSH_DISABLE_BROWSER_TOKEN` runtime patch and plugin patch loading.

---

## Development & tests

```bash
swift build
cd plugins/aipieksel-dsh-pro && npm test
```

The Node test suite verifies CLI protocol safety and schema validation, session-addressed voice delivery and recovery, export naming/bundling/saving, settings persistence, project instructions, data roots, skill folder discovery, per-project skill policy, active-goal anti-stall detection, and native UI integration boundaries.

---

## Rights

Original code in this repository is licensed under the [MIT License](LICENSE). DeepSeek Harness, Codex, Grok, MLX Whisper, FFmpeg, and other third-party components retain their respective owners' rights; their runtimes, binaries, models, and credentials are not distributed in this repository.
