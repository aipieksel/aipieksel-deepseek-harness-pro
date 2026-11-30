import { markdownFromEvents } from './customizations.js';

function textOf(content) {
  const rows = [];
  for (const block of content ?? []) {
    if (block?.type === 'text' && typeof block.text === 'string') rows.push(block.text);
    else if (block?.type === 'image' || block?.type === 'file') rows.push(`[${block.type}: ${block.attachment?.name || block.attachment?.id || 'attachment'}]`);
  }
  return rows.join('\n').trim();
}

function slug(value) {
  return String(value || '')
    .replace(/\s+/g, '-')
    .replace(/[^A-Za-z0-9._-]+/g, '')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'chat';
}

/**
 * Split one session log into its full transcript plus one Markdown file per
 * chat turn. Tool calls are omitted from the per-turn files; session.md keeps
 * the existing complete user/assistant transcript.
 * @param {object[]} events - parsed session log records in order.
 * @param {string} title - session title used in headings and the manifest.
 * @returns {{name:string,data:string}[]} files ready for createZip.
 */
export function chatBundleFiles(events, title = 'Session') {
  const groups = [];
  let current;
  for (const event of events) {
    if (event?.type === 'turn/start') {
      current = { turn: String(event.data?.turn ?? groups.length + 1), user: [], assistant: [] };
      groups.push(current);
      continue;
    }
    if (event?.type === 'user/message' && event.data?.source?.kind === 'user') {
      if (current === undefined) {
        current = { turn: String(groups.length + 1), user: [], assistant: [] };
        groups.push(current);
      }
      const text = textOf(event.data.content) || (typeof event.data.text === 'string' ? event.data.text.trim() : '');
      if (text !== '') current.user.push(text);
      continue;
    }
    if (event?.type === 'assistant/message') {
      const message = event.data?.message;
      const text = textOf(message?.content);
      if (text === '') continue;
      if (current === undefined) {
        current = { turn: String(groups.length + 1), user: [], assistant: [] };
        groups.push(current);
      }
      current.assistant.push({ id: message?.id || `seq-${String(event.seq ?? current.assistant.length)}`, text });
    }
  }

  const chatFiles = [];
  for (let index = 0; index < groups.length; index += 1) {
    const group = groups[index];
    const assistant = [...new Map(group.assistant.map((row) => [row.id, row.text])).values()];
    if (group.user.length === 0 && assistant.length === 0) continue;
    const name = String(index + 1).padStart(3, '0');
    const body = [`# ${title}`, '', `Turn ${group.turn}`, ''];
    for (const text of group.user) body.push('### You', '', text, '');
    for (const text of assistant) body.push('### Agent', '', text, '');
    chatFiles.push({ name: `chats/${name}-${slug(group.user[0] || `chat-${index + 1}`)}.md`, data: body.join('\n') });
  }

  const readme = [
    `# ${title}`,
    '',
    `Exported ${new Date().toISOString()}`,
    '',
    '## Files',
    '',
    '- `session.md` — full user/assistant transcript',
    ...chatFiles.map((file) => `- \`${file.name}\` — one chat turn`),
    ''
  ].join('\n');

  return [{ name: 'session.md', data: markdownFromEvents(events, title) }, ...chatFiles, { name: 'README.md', data: readme }];
}
