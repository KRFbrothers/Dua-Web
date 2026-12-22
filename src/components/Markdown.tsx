import ReactMarkdown, { defaultUrlTransform, type Components } from "react-markdown";

/**
 * XSS-safe Markdown.
 * - react-markdown raw HTML render nahi karta (rehype-raw nahi lagaya), `dangerouslySetInnerHTML` kahin nahi.
 * - Links sirf http(s)/mailto; baaki (jaise `javascript:`) hata diye jaate hain.
 */
const SAFE_PROTOCOL = /^(https?:|mailto:)/i;

export function safeUrl(url: string): string {
  const cleaned = defaultUrlTransform(url);
  return SAFE_PROTOCOL.test(cleaned) ? cleaned : "";
}

const components: Components = {
  a: ({ href, children }) =>
    href ? (
      <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-sky-700 underline">
        {children}
      </a>
    ) : (
      <span>{children}</span>
    ),
  img: ({ alt }) => <span className="text-slate-500">[image: {alt}]</span>,
};

export function Markdown({ text }: { text: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown skipHtml urlTransform={safeUrl} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
