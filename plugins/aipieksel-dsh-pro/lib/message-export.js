// Extract one assistant response's Markdown from a session log. The log stores
// text blocks in source order; later records with the same message id are
// streaming updates, so the last one is the completed response.
export function messageMarkdown(events, messageId) {
  if (typeof messageId !== 'string' || messageId === '') throw new Error('Message is required');
  const messages = events.filter(
    (event) => event?.type === 'assistant/message' && event?.data?.message?.id === messageId
  );
  const message = messages.at(-1);
  if (message === undefined) throw new Error('Response not found in this session');
  const text = (message.data.message.content || [])
    .filter((block) => block?.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('\n\n')
    .trim();
  if (text === '') throw new Error('This response has no text to export');
  return `${text}\n`;
}
