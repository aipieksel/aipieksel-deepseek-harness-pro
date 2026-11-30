import { access, readFile, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dataRoot, modelsRoot, recordingsRoot, runtimeRoot, sessionsRoot, stateRoot } from './data-paths.js';

const base = dirname(fileURLToPath(import.meta.url));
const pluginRoot = join(base, '..');

async function fileStatus(path, executable = false) {
  try {
    const info = await stat(path);
    if (!info.isFile()) return { path, exists: false };
    if (executable) await access(path, constants.X_OK);
    return { path, exists: true };
  } catch {
    return { path, exists: false };
  }
}

async function directoryStatus(path) {
  try {
    return { path, exists: (await stat(path)).isDirectory() };
  } catch {
    return { path, exists: false };
  }
}

export async function runtimeStatus(getSettings) {
  const settings = await getSettings();
  const packageInfo = JSON.parse(await readFile(join(pluginRoot, 'package.json'), 'utf8'));
  const microphoneRoot = join(pluginRoot, 'integrations/deepseek-microphone-cleanup-integration');
  const microphoneInfo = await readFile(join(microphoneRoot, 'package.json'), 'utf8').then(JSON.parse).catch(() => ({ name: 'missing', version: 'missing' }));
  const model = settings.modelPath || join(modelsRoot(), 'whisper-large-v3-turbo');
  const python = settings.python || join(runtimeRoot(), 'voice-venv/bin/python');
  const ffmpeg = settings.ffmpeg || '/opt/homebrew/bin/ffmpeg';
  const [pythonRow, modelRow, ffmpegRow, recordings, sessions, state] = await Promise.all([
    fileStatus(python, true),
    fileStatus(join(model, 'weights.safetensors')),
    fileStatus(ffmpeg, true),
    directoryStatus(recordingsRoot()),
    directoryStatus(sessionsRoot()),
    directoryStatus(stateRoot())
  ]);
  return {
    package: { name: packageInfo.name, version: packageInfo.version, path: pluginRoot },
    microphone: { name: microphoneInfo.name, version: microphoneInfo.version, path: microphoneRoot },
    python: pythonRow,
    model: { ...modelRow, directory: model },
    ffmpeg: ffmpegRow,
    recordings,
    sessions,
    state,
    dataRoot: dataRoot(),
    bootstrapLog: join(dataRoot(), 'logs/bootstrap.log')
  };
}
