// Sent user messages in session order, used by composer Up/Down recall.
// Internal injected instructions (plugin-sourced user events) are excluded.
export function userHistory(events, limit = 100) {
  const items = [];
  for (const event of events) {
    if (event?.type !== 'user/message' || event.data?.source?.kind !== 'user') continue;
    const text = (event.data.content || [])
      .filter((block) => block?.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('\n')
      .trim() || (typeof event.data.text === 'string' ? event.data.text.trim() : '');
    if (text !== '') items.push(text);
  }
  return items.slice(-limit);
}
