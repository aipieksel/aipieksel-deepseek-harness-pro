// Keep download names safe on macOS and every browser: no path separators,
// no characters APFS/Finder rewrites, a bounded stem, and one extension.
export function safeExportName(value, fallback = 'export.bin') {
  const raw = String(value ?? '').trim() || fallback;
  const dot = raw.lastIndexOf('.');
  const hasExtension = dot > 0 && dot < raw.length - 1;
  const rawStem = hasExtension ? raw.slice(0, dot) : raw;
  const rawExtension = hasExtension ? raw.slice(dot + 1) : '';
  const stem = rawStem
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 120);
  const extension = rawExtension.replace(/[^A-Za-z0-9]/g, '').slice(0, 12);
  return `${stem || 'export'}${extension === '' ? '' : `.${extension}`}`;
}

export function exportFilename(value, fallback = 'chat.md') {
  const named = safeExportName(value, fallback).replace(/\.[A-Za-z0-9]{1,12}$/u, '');
  return `${named || 'chat'}.md`;
}

export function sessionBundleFilename(title, reason = 'session', fallback = 'Session') {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}`;
  const clean = safeExportName(title, fallback).replace(/\.[A-Za-z0-9]{1,12}$/u, '') || fallback;
  const eventName = String(reason || 'session').replace(/[^A-Za-z0-9_-]+/g, '-') || 'session';
  return `${stamp}_${clean}_${eventName}.zip`;
}
