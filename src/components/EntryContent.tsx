import ReactMarkdown from 'react-markdown';
import remarkBreaks from 'remark-breaks';
import type { Root, Element } from 'hast';
import { isSafeWebUrl } from '@/lib/safe-urls';

// remark-breaks emits a newline after each <br>; remove that newline so
// pre-wrap preserves indentation without displaying an extra empty line.
function preserveLineBreaks() {
  return (tree: Root) => {
    const visit = (node: Root | Element) => {
      const children = node.children;
      for (let index = 0; index < children.length; index++) {
        const child = children[index];
        if (child.type === 'element') {
          if (child.tagName === 'br') {
            const next = children[index + 1];
            if (next?.type === 'text' && next.value.startsWith('\n')) next.value = next.value.slice(1);
          }
          visit(child);
        }
      }
    };
    visit(tree);
  };
}

/** Render the same limited Markdown in editor previews and shared calendars. */
export default function EntryContent({ content, format }: { content: string; format?: string }) {
  if (format !== 'markdown') return <div className='whitespace-pre-wrap break-words w-full'>{content}</div>;
  return (
    <div className='entry-markdown w-full break-words'>
      <ReactMarkdown
        remarkPlugins={[remarkBreaks]}
        rehypePlugins={[preserveLineBreaks]}
        allowedElements={['p', 'strong', 'em', 'a', 'br']}
        unwrapDisallowed
        skipHtml
        urlTransform={(url) => url && isSafeWebUrl(url) ? url : ''}
        components={{
          a: ({ href, children }) => href && isSafeWebUrl(href)
            ? <a href={href} target='_blank' rel='noopener noreferrer' className='underline underline-offset-2'>{children}</a>
            : <span>{children}</span>,
        }}
      >
        {content.replace(/^([ \t]+)(?=\S)/gm, (indent) => indent.replace(/\t/g, '    ').replace(/ /g, '\u00a0'))}
      </ReactMarkdown>
    </div>
  );
}
