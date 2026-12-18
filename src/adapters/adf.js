const text = (value) => ({ type: 'text', text: String(value) });
const paragraph = (...content) => ({ type: 'paragraph', content });

/** A comment that can mention people, so Jira notifies them. */
export const commentBody = (message, accountIds = []) => ({
  version: 1,
  type: 'doc',
  content: [
    paragraph(
      ...accountIds.flatMap((id) => [{ type: 'mention', attrs: { id } }, text(' ')]),
      text(message),
    ),
  ],
});

/** Shows ticket details as a bulleted list. Empty values are left out. */
export function detailsBody(details) {
  const rows = Object.entries(details).filter(([, value]) => value !== undefined && value !== null && value !== '');
  return {
    version: 1,
    type: 'doc',
    content: [
      {
        type: 'bulletList',
        content: rows.map(([name, value]) => ({
          type: 'listItem',
          content: [paragraph({ ...text(`${name}: `), marks: [{ type: 'strong' }] }, text(value))],
        })),
      },
    ],
  };
}

/** Plain text from a Jira rich text field. */
export function toPlainText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text;
  return (node.content ?? []).map(toPlainText).join(node.type === 'doc' ? '\n' : ' ');
}
