import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { EXTERNAL_REL, isOffsiteHref } from "@/lib/external-href";

export function Guide({ source }: { source: string }) {
  return (
    <article className="guide">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) =>
            isOffsiteHref(href) ? (
              <a href={href} target="_blank" rel={EXTERNAL_REL}>
                {children}
              </a>
            ) : (
              <a href={href}>{children}</a>
            ),
        }}
      >
        {source}
      </ReactMarkdown>
    </article>
  );
}
