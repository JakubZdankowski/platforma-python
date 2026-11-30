import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import { remarkHints } from './remarkHints';
import './markdown-media.css';

const mediaSchema = { ...defaultSchema,
  tagNames: [...defaultSchema.tagNames!, 'video', 'source'],
  attributes: { ...defaultSchema.attributes,
    video: ['src', 'poster', 'controls', 'loop', 'muted', 'playsInline', 'preload', 'title', 'width', 'height'],
    source: ['src', 'type'],
  },
  protocols: { ...defaultSchema.protocols, poster: ['http', 'https'] },
};

export function MarkdownInstructions({ markdown }: { markdown: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkHints]} rehypePlugins={[rehypeRaw, [rehypeSanitize, mediaSchema]]}
        components={{ video: ({ node: _node, ...props }) => <video {...props} controls playsInline preload="metadata" /> }}>
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
