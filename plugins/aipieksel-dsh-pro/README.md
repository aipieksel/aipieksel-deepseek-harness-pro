# AIPieksel DeepSeek Harness Pro Plugin (`aipieksel-dsh-pro` v1.0.0)

**One self-contained DeepSeek Harness plugin that unlocks signed-in Codex & Grok CLIs, local Metal GPU voice dictation & AI cleanup, side-by-side Files previews with HTML/image comments, persistent Tasks, blocking Questions, per-project skill controls, an active-goal anti-stall guard, and one-click Markdown/ZIP exports—all rendered with Harness's own native UI components.**

Both core integrations are bundled directly under `integrations/`:
- [`@aipieksel/deepseek-codex-grok-cli-integration`](integrations/deepseek-codex-grok-cli-integration/README.md) (upstream: [deepseek-codex-grok-cli-integration](https://github.com/aipieksel/deepseek-codex-grok-cli-integration))
- [`@aipieksel/deepseek-microphone-cleanup-integration`](integrations/deepseek-microphone-cleanup-integration/README.md) (upstream: [deepseek-microphone-cleanup-integration](https://github.com/aipieksel/deepseek-microphone-cleanup-integration))

Install dependencies directly from this directory—no sibling checkouts required:

```bash
./scripts/install.sh
```

> **Platform compatibility:** All plugin features—Codex/Grok CLI routes, Files previews and comments, Tasks, Questions, Skills, Instructions, Exports, and selected-text AI cleanup—run on **any macOS 14+ Mac (Intel or Apple Silicon)**. Local on-device **MLX Whisper voice transcription** specifically requires an **Apple Silicon Mac (M1+) with Metal**.

---

## Contents

- [How the launcher loads this plugin](#how-the-launcher-loads-this-plugin)
- [Codex CLI & Grok CLI model routes](#codex-cli--grok-cli-model-routes)
- [Voice dictation, live waveform & AI cleanup](#voice-dictation-live-waveform--ai-cleanup)
- [Files explorer, split previews & visual comments](#files-explorer-split-previews--visual-comments)
- [Persistent Tasks, blocking Questions & Goal Anti-Stall Guard](#persistent-tasks-blocking-questions--goal-anti-stall-guard)
- [Project instructions, custom instructions & native agents](#project-instructions-custom-instructions--native-agents)
- [Global skills, custom skill folders & per-project switches](#global-skills-custom-skill-folders--per-project-switches)
- [Exports, auto-save session bundles & sidebar activity](#exports-auto-save-session-bundles--sidebar-activity)
- [Composer history & visual polish](#composer-history--visual-polish)
- [Settings & native UI ownership](#settings--native-ui-ownership)
- [Speech runtime bootstrap & data storage](#speech-runtime-bootstrap--data-storage)
- [Portable checklist integration kit](#portable-checklist-integration-kit)
- [HTTP API, limits & testing](#http-api-limits--testing)

---

## How the launcher loads this plugin

`aipieksel-dsh-pro` links this directory into each project's web profile (`profiles/web/node_modules/aipieksel-dsh-pro`) and loads `cordis.patch.yml` via `--patch`. After upgrading the plugin, relaunch running project instances and reload their browser tabs.

**Environment overrides:** `HARNESS_PRO_CODEX`, `HARNESS_PRO_GROK`, `HARNESS_PRO_DATA`, `HARNESS_PRO_HOME`, `HARNESS_PRO_MLX_PYTHON`, `HARNESS_PRO_MLX_MODEL`, `HARNESS_PRO_PROJECT_SLUG`, and `DSH_RUNTIME` (defaults to `~/.local/share/deepseek-harness/runtime`).

---

## Codex CLI & Grok CLI model routes

Select **Codex CLI · ChatGPT login** or **Grok CLI · Grok login** in Harness's native model picker to route turns through your already installed, signed-in host CLIs:

- **Zero credential copying:** Uses each CLI's existing local login—no xAI API key needed and no login tokens imported into Harness. Existing `openai-codex` and `xai` sessions automatically route to `codex-cli` and `grok-cli`. Other API providers retain native Harness configuration.
- **Automatic binary & model discovery:**
  - `codex-cli` searches `HARNESS_PRO_CODEX`, VS Code ChatGPT extension binaries (`~/.vscode/extensions/openai.chatgpt-*`), and `PATH`; lists models dynamically from `~/.codex/models_cache.json` (fallback: `gpt-5.6-luna`).
  - `grok-cli` searches `HARNESS_PRO_GROK`, `~/.grok/bin/grok`, and `PATH`; exposes `grok-4.7`, `grok-4.7-build-fast`, `grok-4.6`, and `grok-4.5`.
  - Both support text + image inputs (`128k` context metadata; `low` / `medium` / `high` reasoning effort).
- **Native `Settings → Models` integration:** Shows **Codex CLI · ChatGPT login** and **Grok CLI · Grok login** rows with `CLI available` / `CLI not found` tags (binary presence only; login validity is checked on send), a **Details** modal showing the resolved executable and terminal sign-in command (`codex login` / `grok`), and a **Refresh** action.
- **Strict Harness-owned tool execution:**
  - CLIs act strictly as structured LLM backends returning `{ text, toolCalls }`. Harness executes every tool under the session's own permission rules.
  - **Codex isolation:** Runs `--ignore-user-config --ephemeral --sandbox read-only` with `shell_tool`, `unified_exec`, `multi_agent`, `apps`, `browser_use`, `computer_use`, and `web_search` disabled.
  - **Grok isolation:** Passes full serialized history with `--verbatim` (preventing long-prompt offloading from hiding completed tool results), enforces native per-tool argument object schemas, disables local built-ins/MCP meta-tools via `--tools '' --disallowed-tools ... --disable-web-search --no-subagents --max-turns 1`, and sets child-only `GROK_BACKEND_SEARCH=0` without altering global Grok config. *(Recheck tool flags after upgrading Grok CLI.)*
- **Fail-closed protocol validation:** Unknown tool names, malformed JSON, or non-object arguments reject the entire reply before any tool executes. One model-only correction retry is allowed for `CLI_PROTOCOL_ERROR`; partial tool batches are never salvaged, and auth/process/cancellation failures never retry.

---

## Voice dictation, live waveform & AI cleanup

Dictate natively inside any chat composer using local Metal GPU transcription (`mlx-whisper`, Apple Silicon M1+) paired with CLI-powered text cleanup:

### Composer controls
- **Gear button (`Recording and cleanup options`):** Opens a nested native menu with:
  - **Extension settings** — jumps straight to **Settings → Harness Pro**.
  - **Cleanup settings** — switch between **Automatic cleanup** and **Transcribe only**, or pick any active cleanup prompt.
  - **Transcription settings** — switch between **Keep as draft** and **Clean and send / queue**, toggle **Say "go" to send**, or open **Saved recordings**.
- **Broom button (`Clean selected text`):** Cleans highlighted text inside the composer using the selected cleanup prompt and replaces the selection in place (works on any macOS 14+ Mac).
- **Microphone button & live recording pill:** Click to record; the pill turns red with a **live 9-bar audio waveform level meter**, a **Stop** button (uses your default draft/send preference), and an inline **Stop, clean up, and send** button.

### Hands-free "Say 'go' to send"
When enabled, a background loudness monitor detects a trailing *"go"* after a 1.2-second speech pause (inspecting the final 15 seconds via FFmpeg), stops recording automatically, strips the trailing *"go"*, runs cleanup, and queues/sends the message.

### Editable cleanup prompts
Six built-in Markdown prompts ship in `prompts/`:
- `default-cleanup` — fixes grammar/punctuation and removes filler while preserving meaning and tone.
- `developer` — adaptive technical transcript cleanup for engineering dictation.
- `agent-brief` — turns spoken thinking-out-loud into a strict, zero-scope-creep engineering brief.
- `agent-tasks` — converts rambling instructions into a `Goal:` + ordered task list.
- `bullet-list` — condenses dictation into concise, requirement-preserving bullets.
- `dev-checklist` — turns spoken instructions into an actionable `- [ ]` Markdown checklist.

Browse, select, view, and edit prompts via native cards in **Settings → Harness Pro → Cleanup**. Edits write atomically to `data/state/prompts/<name>.md`; shipped originals remain immutable. Cleanup runs through your chosen signed-in **Codex CLI** or **Grok CLI** model (default: `gpt-5.6-luna`).

### Session-safe delivery & recording recovery
- **Disk-first safety:** Audio is written to `<recordingsDirectory>/<uuid>/audio.original` *before* FFmpeg conversion and MLX transcription begin, alongside `audio.wav`, `raw.txt`, `cleaned.txt`, and `recording.json`.
- **Chat-switch safe:** The owning session ID and caret anchor are captured when recording starts. Switching chats never retargets or drops your transcript:
  - Draft mode merges cleanly at the live caret (or appends if you navigated away), preserving anything typed while transcription ran.
  - Send mode queues directly against the owning session ID via Harness's native conversation service.
  - If you switch to another chat while a recording is active, that chat's composer displays `Recording in <chat>` with **Stop & save draft** and **Stop & send to that chat** controls—plus status indicators when background transcription/cleanup is finishing in another chat.
- **Saved recordings modal:** Recover any recording from the current or previous recording directories—insert existing text or click **Retry saved dictation** (which always returns a draft).

---

## Files explorer, split previews & visual comments

- **Smart side-by-side layout:** Clicking **Open Files** in the session header opens the Files tree on the **right** (`320px`). Opening a file automatically widens the right sidebar (`max(800px, 45vw)` when needed) and places the preview on the **left** while keeping the file tree docked on the **right**.
- **Three independent right-sidebar buttons:** **Hide file manager**, **Hide preview**, and the native **Collapse right sidebar** sit side-by-side—closing either pane preserves the other, and clicking any file link in chat reopens a collapsed sidebar.
- **Rich Files right-click menu:** Right-click any file or folder in the tree for:
  - **Add to Chat** (attaches actual file/image bytes or inserts `[directory: <path>]`)
  - **Add Comment** / **Add Comment with Voice**
  - **Open** & **Open in New Tab** (for `.html`/`.htm` files via blob URL)
  - **Copy Path**, **Copy Relative Path**, **Copy Name**
  - **Reveal in Finder** & **Open with Default App** / **Open in Finder**
- **Interactive HTML & image previews:** Registers a native document previewer for `.html`, `.htm`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, and `.svg`:
  - HTML previews run inside a sandboxed iframe (`sandbox="allow-scripts"`) and automatically inline simple relative `img[src]`, `script[src]`, and `link[rel="stylesheet"][href]` workspace files.
  - Toolbar buttons provide **Add to Chat**, **Comment on Elements** / **Add Comment**, and **Comment on Elements with Voice** / **Add Comment with Voice**.
  - Clicking or right-clicking an HTML element captures its CSS selector and text excerpt (and right-clicking a local `<img>` inside HTML lets you attach its actual image bytes to chat!).
  - Voice comments transcribe and clean into the editable modal first so you can review before **Add to Chat** enables.
- **Auto-linkified chat paths & click guard:**
  - Automatically converts bare project file paths (70+ recognized extensions, optional `:line[:col]`), inline-code paths, and local Markdown/`file://`/`dsh-resource://` links into clickable in-app previews—while protecting code fences, existing inline code, URLs, emails, HTML tags, unquoted space-containing tails, and version numbers.
  - Clicking a folder path opens the Files sidebar and auto-expands every ancestor directory to reveal it. OS-level opening stays strictly opt-in via context menus.

---

## Persistent Tasks, blocking Questions & Goal Anti-Stall Guard

### Persistent Tasks (`harness_pro_update_checklist`)
- Displays an agent-managed checklist directly above the composer using Harness's native `DisclosureRow` header (showing `completed / total`) and `MenuView` list (capped at `min(260px, 30vh)` with internal scrolling and per-session open/closed persistence).
- Supports `merge` (default, preserving omitted items) and `replace` (replaces only that named list), statuses `pending`, `in_progress`, `completed`, and `blocked`, up to 1,000 items per list and 30 lists per chat. Stored atomically under `data/state/checklists/`.
- **Resume pending tasks:** Click any task row (or press `Enter`/`Space`) to inspect it and click **Resume pending tasks**—queues a structured resume prompt targeting only `pending` and `blocked` items with their exact stable IDs, preserving completed tasks and any unsent composer draft.

### Blocking Questions (`harness_pro_ask_question`)
- Lets agents ask 1–3 structured questions (radio/choice options and/or custom free text) via Harness's native `userQuestions` modal. Execution pauses until the user submits real answers—no silent timeout or guessed replies.

### Active Goal Anti-Stall Guard (`lib/goal-progress.js`)
- Inspects the last 250 session events whenever a Harness goal has `phase === 'active'`.
- Triggers when the trailing run of tool calls consists solely of inspection tools (`read`, `grep`, `glob`, `skill`, `get_goal`) for either **6+ steps with ≥3 exact repeated calls** or **10+ consecutive inspection steps**.
- Appends targeted system guidance (`order: 952`) prompting the agent to reuse prior results, advance the active task/stage, make a small scoped change + verification, or name the exact missing fact. Never blocks reads, forces edits, alters permissions, or auto-completes goals. Any non-inspection action or user message resets the counter.

---

## Project instructions, custom instructions & native agents

- **Automatic supplemental project instructions (`lib/project-instructions.js`):** Alongside Harness's native `AGENTS.md` / `CLAUDE.md` (plus `.local` variants and `$DSH_HOME/AGENTS.md`), AIPieksel DeepSeek Harness Pro automatically reads `instructions.md`, `INSTRUCTIONS.md`, and `.github/copilot-instructions.md` walking from the `.git` root down to the session `cwd`. Duplicate content is skipped and total injected size is capped safely at 64 KB (UTF-8 boundary-safe truncation).
- **Personal & workspace instruction cards:** Manage Markdown instruction files under `~/.copilot/instructions` (user-wide across all projects) and `.github/instructions` (workspace-scoped) in **Settings → Harness Pro → Instructions**. Supports YAML frontmatter (`alwaysApply: false` and `applyTo: <glob>`).
- **Native Agents:** **Settings → Harness Pro → Agents** embeds Harness's real `agent-presets` controller—creating or duplicating a preset updates the main Agent Presets page and new-session picker immediately. Existing selected legacy `.agent.md` customizations remain supported for backwards compatibility.

---

## Global skills, custom skill folders & per-project switches

- **Automatic multi-root skill discovery (`lib/global-skills.js`):** Walks nested and symlinked skill collections (up to depth 7, skipping `node_modules`, `.git`, `.cache`, `dist`, `build`, `archives`, `backups`) under `~/.agents/skills`, `~/.codex/skills`, `$CODEX_HOME/skills`, and local VS Code Codex Pro profile skill folders (`~/Library/Application Support/VS Code Codex Pro 2/agent-host/codex-home-*/skills`), alongside built-in project roots (`.dsh/skills`, `.agents/skills`, `$DSH_HOME/skills`).
- **Live custom Skill folders (`lib/skill-paths.js`):** Add, edit, and delete user-wide absolute paths (up to 100) in **Settings → Harness Pro → Skills**. Each folder scans one level deep: a folder containing `SKILL.md` registers as one skill; a parent collection registers its immediate child skills. Changes re-register Harness's `FileSystemSkillProvider` live with file watching enabled.
- **Per-project opt-in skill switches (`lib/skill-policy.js`):**
  - Every discovered skill starts **disabled by default**—including newly discovered skills.
  - Toggle individual skills on/off per project with native switches; preferences persist atomically in `data/state/skills/<sha256-of-project-root>.json`, keeping every project independent.
  - Disabled skills are excluded from Harness's native catalog, `/` slash suggestions, and runtime skill loading across Codex CLI, Grok CLI, and native API providers—while remaining inspectable in Settings via the read-only View dialog.

---

## Exports, auto-save session bundles & sidebar activity

- **Header · Save chat as Markdown:** Writes `YYYYMMDD_HH-MM_<chat-title>.md` (sanitized for macOS/APFS, never overwriting existing files) under `<exportDirectory>/<project-slug>/` (default `<repo>/data/sessions/<project-slug>/`).
- **Per-message · Export response as Markdown:** Added to every assistant message's native action bar; exports only that completed assistant response as `YYYYMMDD_HH-MM_<chat-title>-response.md`.
- **Sidebar right-click · Save Session as Markdown:** Writes a zero-dependency store/deflate ZIP archive containing:
  - `session.md` — full user/assistant transcript (internal injected plugin instructions omitted)
  - `chats/NNN-<first-user-message>.md` — one clean Markdown file per turn
  - `README.md` — export timestamp and file manifest
- **Auto-save sessions:** Optional toggle in **Settings → Harness Pro → Sessions** (off by default). Automatically writes serialized `_send.zip` bundles after every sent user message and `_finish.zip` bundles after every finished turn (`turn/end`), skipping subagent sessions.
- **Group by activity:** Toggle via the sidebar clock icon, the native **View options** menu, or **Settings → Harness Pro → Sessions** to separate live **Working** sessions (with native animated status dot) from **Recent** sessions sorted by last update.

---

## Composer history & visual polish

- **Shell-style composer history:** Press `ArrowUp` when the composer is empty or the caret is at index `0` to step backwards through up to 100 sent user messages in the current session (excluding internal injected events); press `ArrowDown` to walk forward and restore your original draft. Automatically yields whenever a native menu or listbox (`@` / `/` suggestions) is open.
- **Consistent high-contrast favicon:** Replaces the stock `prefers-color-scheme` favicon with a pinned black rounded tile and white glyph so tabs across multiple local project ports never cache mismatched colors.

---

## Settings & native UI ownership

Open **Settings → Harness Pro** (seven tabs: **General**, **Recording**, **Cleanup**, **Sessions**, **Agents**, **Instructions**, **Skills**) or **Settings → Plugins → Harness Pro** (status card + shortcut button).

Every surface reuses native Harness UI primitives and slots—there is no custom theme palette:

| Surface | Reused native Harness component / slot |
| --- | --- |
| Composer actions, toolbar, export & preview buttons | `dsh-client-ui-primitives.Button` (`conversation.input.right`, `conversation.session.header.actions`, `conversation.chat.assistant-actions`) |
| Menus & context menus | `dsh-client-ui-primitives.Menu` |
| Modals (Saved recordings, Task details, Comments, CLI details, Skill folders) | `dsh-client-ui-primitives.Modal` |
| Task header & activity group headers | `dsh-client-ui-primitives.DisclosureRow` |
| Task rows & keyboard navigation | Native `slash-menu` `MenuView` (`conversation.input.dock`) |
| Settings shell & cards | Native `plugins` Settings section, `PluginCard`, `ValueField`, `Switch`, `Tag` |
| Prompts, Instructions & Skills cards / viewer | Native `AgentPresetSection` adapted via data/action bindings |
| Agents tab | Native `AgentPresetSection` with its real injected store & controller |
| Models CLI rows & Skill folder rows | Native `models` Settings section row renderer |
| Hide file manager / Hide preview | Native right-sidebar collapse button styling, icons & `Tooltip` (`conversation.session.header.utilities`) |
| Blocking questions | Native `userQuestions` service & modal |

*Compatibility note:* Native slots, exported primitives, Markdown link rewriting, and sidebar DOM hooks should be rechecked after upgrading the upstream DeepSeek Harness runtime.

---

## Speech runtime bootstrap & data storage

Run `./scripts/bootstrap.sh` (or click **Install / repair runtime** in **Settings → Harness Pro → Recording**) to set up or repair speech prerequisites idempotently:
- Creates `data/runtime/voice-venv` and installs `mlx-whisper` + `huggingface_hub`.
- Locates or installs `ffmpeg` (via Homebrew if present).
- Preserves any existing valid `modelPath` (such as on an external drive) or downloads `mlx-community/whisper-large-v3-turbo` into `data/models/whisper-large-v3-turbo`.
- Runs the MLX Whisper worker offline (`HF_HUB_OFFLINE=1`) on Apple Silicon Metal GPU (M1+) and unloads automatically after 5 minutes of idle time.

**Storage defaults:**
- State: `<repo>/data/state` (`settings.json`, `checklists/`, `prompts/`, `selected-agents/`, `skills/`)
- Recordings: `<repo>/data/recordings` (shared across projects; previous directories remain searchable for recovery)
- Exports: `<repo>/data/sessions/<project-slug>`
- Logs: `<repo>/data/logs/bootstrap.log`

---

## Portable checklist integration kit

Download `harness-pro-checklist-kit.zip` from **Settings → Harness Pro → Skills** or copy `skill-integration/checklists/harness-pro-checklist-kit.zip`. It contains:
- `protocol.json` — exact JSON schema for `harness_pro_update_checklist`
- `scripts/checklist_payload.py` — converts a development record or any Markdown checklist into tool arguments (Python 3.10+, standard library only)
- `scripts/resume_payload.py` — offline adapter that builds structured resume prompts for pending/blocked items
- `examples/` & `README.md` — integration guide for external workflow skill authors

---

## HTTP API, limits & testing

The plugin registers `/api/harness-pro` (`GET`/`POST`, buffered JSON) handling:
`cli-connections`, `skills`, `skill-enabled`, `skill-paths`, `settings`, `runtime-status`, `runtime-install`, `checklists`, `resume-checklist`, `prompts`, `cleanup`, `phrase`, `record`, `process`, `recording`, `recordings`, `customizations`, `select-agent`, `export`, `export-message`, `export-bundle`, `user-history`, and `kit`.

**Current operational limits:**
- Audio recordings up to **100 MB**; "say go" phrase snapshots up to **20 MB**.
- Grok CLI JSON image payloads capped at **220 KB** (images are resized by Harness to max 1 MP / 60 KB before dispatch).
- Prompt overrides up to **30,000 chars**; custom instruction files up to **100 KB**; supplemental project instructions capped at **64 KB** total.
- Checklists: up to **1,000 items** per list and **30 lists** per chat.
- HTML preview bundles simple relative images/scripts/styles for static file inspection; it is not a replacement for running a full web server or SPA router.

**Run tests & inspect package contents:**

```bash
npm test
npm pack --dry-run
```
