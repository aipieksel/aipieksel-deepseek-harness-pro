#!/usr/bin/env bash
set -euo pipefail

# Idempotent local runtime bootstrap for Harness Pro. It never fails the app
# install: missing Python, FFmpeg or model downloads are reported and retried
# on the next launch. Existing user settings and paths are preserved unless
# they point at the old non-repo defaults.

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
repo="$(cd "$root/../.." && pwd -P)"
data="${HARNESS_PRO_DATA:-$repo/data}"
state="${HARNESS_PRO_HOME:-$data/state}"
venv="${HARNESS_PRO_VOICE_VENV:-$data/runtime/voice-venv}"
model="${HARNESS_PRO_MODEL_DIR:-$data/models/whisper-large-v3-turbo}"
logs="$data/logs"
mkdir -p "$data" "$state" "$logs" "$data/recordings" "$data/sessions" "$data/runtime" "$data/models"

log() { printf '[harness-pro bootstrap] %s\n' "$*"; }
warn() { printf '[harness-pro bootstrap] warning: %s\n' "$*" >&2; }

# One-time state copy from the pre-rename location. The old directory is kept.
if [[ ! -f "$state/settings.json" && -f "${HOME}/.harness-pro/harness/settings.json" ]]; then
  log "copying previous state from ~/.harness-pro/harness"
  cp -R "${HOME}/.harness-pro/harness/." "$state/"
fi
if [[ ! -f "$state/settings.json" && -f "${HOME}/.agents-pro/harness/settings.json" ]]; then
  log "copying previous state from ~/.agents-pro/harness"
  cp -R "${HOME}/.agents-pro/harness/." "$state/"
fi

python="${HARNESS_PRO_PYTHON:-python3}"
if ! command -v "$python" >/dev/null 2>&1; then
  warn "Python 3 is not available; dictation remains disabled until it is installed"
  python=""
fi

if [[ -n "$python" ]]; then
  if [[ ! -x "$venv/bin/python" ]]; then
    log "creating Python environment at $venv"
    "$python" -m venv "$venv" || warn "could not create the Python environment"
  fi
  if [[ -x "$venv/bin/python" ]]; then
    if ! "$venv/bin/python" -c 'import mlx_whisper, huggingface_hub' >/dev/null 2>&1; then
      log "ensuring mlx-whisper and Hugging Face downloads"
      "$venv/bin/python" -m pip install --upgrade pip >/dev/null 2>&1 || warn "pip upgrade failed"
      "$venv/bin/python" -m pip install mlx-whisper huggingface_hub >/dev/null || warn "mlx-whisper install failed"
    fi
  fi
fi

ffmpeg="$(command -v ffmpeg 2>/dev/null || true)"
if [[ -z "$ffmpeg" && -x /opt/homebrew/bin/ffmpeg ]]; then ffmpeg=/opt/homebrew/bin/ffmpeg; fi
if [[ -z "$ffmpeg" ]] && command -v brew >/dev/null 2>&1; then
  log "installing ffmpeg with Homebrew"
  brew install ffmpeg >/dev/null 2>&1 || warn "Homebrew ffmpeg install failed"
  ffmpeg="$(command -v ffmpeg 2>/dev/null || true)"
fi
if [[ -z "$ffmpeg" ]]; then warn "ffmpeg is unavailable; dictation transcription is disabled until it is installed"; fi

# Prefer an explicit model path; otherwise reuse a known local model; otherwise
# download the default into repo data. The existing Scratch model stays in place.
existing_model=""
if [[ -f "$state/settings.json" ]]; then
  existing_model="$("$venv/bin/python" - "$state/settings.json" <<'PY' 2>/dev/null || true
import json,sys
try:
    value=json.load(open(sys.argv[1])).get('modelPath','')
    print(value if value and __import__('os').path.exists(__import__('os').path.join(value,'weights.safetensors')) else '')
except Exception:
    pass
PY
)"
fi
if [[ -z "$existing_model" ]]; then
  if [[ -x "$venv/bin/python" ]]; then
    log "downloading whisper-large-v3-turbo to $model"
    mkdir -p "$model"
    "$venv/bin/python" - "$model" <<'PY' || warn "Whisper model download failed; retry from Settings → Harness Pro → Recording"
import sys
from huggingface_hub import snapshot_download
snapshot_download(repo_id="mlx-community/whisper-large-v3-turbo", local_dir=sys.argv[1])
PY
  else
    warn "cannot download the Whisper model without the Python runtime"
  fi
  if [[ -f "$model/weights.safetensors" ]]; then existing_model="$model"; fi
fi

# Update settings atomically. Existing values win unless they point at the old
# scratch defaults or are missing. Python and session/recording roots always
# move into the repo data layout; the model remains wherever it currently is.
VOICE_PYTHON="$venv/bin/python" SETTINGS="$state/settings.json" DATA="$data" RECORDINGS="$data/recordings" EXPORT="$data/sessions" FFMPEG="$ffmpeg" MODEL="$existing_model" NEW_MODEL="$model" node <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const file = process.env.SETTINGS;
let settings = {};
try { settings = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
const previous = new Set(settings.previousRecordingDirectories || []);
if (settings.recordingsDirectory) previous.add(settings.recordingsDirectory);
if (settings.recordingsDirectory === `${process.env.DATA}/state/recordings`) previous.add(settings.recordingsDirectory);
if (fs.existsSync(`${process.env.DATA}/state/recordings`)) previous.add(`${process.env.DATA}/state/recordings`);
settings.recordingsDirectory = process.env.RECORDINGS;
settings.exportDirectory = process.env.EXPORT;
settings.previousRecordingDirectories = [...previous].filter(value => value && value !== settings.recordingsDirectory);
if (process.env.VOICE_PYTHON && fs.existsSync(process.env.VOICE_PYTHON)) settings.python = process.env.VOICE_PYTHON;
if (process.env.FFMPEG) settings.ffmpeg = process.env.FFMPEG;
if (process.env.MODEL) settings.modelPath = process.env.MODEL;
settings.settingsVersion = settings.settingsVersion || 1;
fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
const temporary = `${file}.${process.pid}.tmp`;
fs.writeFileSync(temporary, `${JSON.stringify(settings, null, 2)}\n`, { mode: 0o600 });
fs.renameSync(temporary, file);
NODE

log "state: $state"
log "recordings: $data/recordings"
log "sessions: $data/sessions/<project>"
log "python: ${venv}/bin/python"
log "ffmpeg: ${ffmpeg:-missing}"
log "model: ${existing_model:-missing}"
