"use client";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * Layer 1 & 8: AI output is untrusted text. react-markdown does NOT render raw HTML
 * (no rehype-raw), and we only allow http(s)/mailto links. Never use dangerouslySetInnerHTML.
 */
const safeUrl = (url: string) => (/^(https?:|mailto:|\/|#)/i.test(url) ? url : "");

export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-ai">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        urlTransform={safeUrl}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer nofollow">{children}</a>
          ),
          img: () => null // no remote images from model output (tracking pixels, injection)
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
