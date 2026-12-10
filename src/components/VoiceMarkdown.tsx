import Markdown from 'react-markdown';
import { fromMarkdown } from 'mdast-util-from-markdown';

export default function VoiceMarkdown({ text }: { text: string }) {
  return (
    <div className="voice-markdown">
      <Markdown skipHtml disallowedElements={['img']}>
        {text}
      </Markdown>
    </div>
  );
}

interface ReadableNode {
  type: string;
  value?: string;
  alt?: string | null;
  children?: ReadableNode[];
}

const inlineContainers = new Set(['paragraph', 'heading', 'strong', 'emphasis', 'link', 'linkReference']);

export function markdownToSpeech(markdown: string): string {
  function read(node: ReadableNode): string {
    if (node.type === 'html') return '';
    if (node.value !== undefined) return node.value;
    if (node.alt) return node.alt;
    if (node.type === 'break') return ' ';
    const children = node.children ?? [];
    const parts: string[] = [];
    for (let index = 0; index < children.length; index++) {
      const child = children[index];
      const tag = child.type === 'html' ? child.value?.match(/^<([a-z][\w-]*)\b[^>]*>$/i)?.[1] : undefined;
      if (tag && !child.value?.endsWith('/>')) {
        const closing = children.findIndex((candidate, position) =>
          position > index && candidate.type === 'html' &&
          candidate.value?.toLowerCase().replace(/\s/g, '') === `</${tag.toLowerCase()}>`
        );
        if (closing !== -1) {
          index = closing;
          continue;
        }
      }
      parts.push(read(child));
    }
    return parts.join(inlineContainers.has(node.type) ? '' : '\n');
  }

  return fromMarkdown(markdown).children.map(read).join('\n').trim();
}
