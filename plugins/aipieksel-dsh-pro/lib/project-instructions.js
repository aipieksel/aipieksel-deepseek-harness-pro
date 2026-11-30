import { readFile, stat } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';

// Harness itself loads project-root AGENTS.md and CLAUDE.md (and their .local
// variants) from every directory between the project root and the session cwd.
// Harness Pro adds the other common agent-instruction files without duplicating
// those native candidates.
const SUPPLEMENTAL_CANDIDATES = [
  'instructions.md',
  'INSTRUCTIONS.md',
  join('.github', 'copilot-instructions.md')
];

const MAX_BYTES = 1024 * 1024;
const MAX_TOTAL_BYTES = 64 * 1024;

async function readCandidate(path, label) {
  try {
    const info = await stat(path);
    if (!info.isFile() || info.size > MAX_BYTES) return '';
    const content = (await readFile(path, 'utf8')).trim();
    if (content === '') return '';
    return `Instructions from: ${label}\n\n${content}`;
  } catch {
    return '';
  }
}

async function projectRoot(cwd) {
  let current = resolve(cwd);
  for (;;) {
    try {
      await stat(join(current, '.git'));
      return current;
    } catch {
      const parent = dirname(current);
      if (parent === current) return resolve(cwd);
      current = parent;
    }
  }
}

function instructionDirectories(cwd, root) {
  const chain = [];
  let current = resolve(cwd);
  while (current !== root) {
    chain.push(current);
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  chain.push(root);
  return chain.reverse();
}

export async function projectInstructions(cwd) {
  const sections = [];
  const seenContent = new Set();
  const root = await projectRoot(cwd);
  for (const directory of instructionDirectories(cwd, root)) {
    for (const candidate of SUPPLEMENTAL_CANDIDATES) {
      const path = join(directory, candidate);
      const label = relative(root, path).replaceAll('\\', '/');
      const section = await readCandidate(path, label);
      if (section === '') continue;
      const content = section.slice(section.indexOf('\n\n') + 2);
      if (seenContent.has(content)) continue;
      seenContent.add(content);
      sections.push(section);
    }
  }
  const joined = sections.join('\n\n');
  const bytes = Buffer.from(joined, 'utf8');
  if (bytes.length <= MAX_TOTAL_BYTES) return joined;
  let end = MAX_TOTAL_BYTES;
  while (end > 0 && (bytes.readUInt8(end) & 192) === 128) end -= 1;
  return `${bytes.subarray(0, end).toString('utf8')}\n\n[Project instructions truncated to 64 KB.]`;
}
