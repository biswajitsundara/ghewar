import React, { useState } from "react";
import { copyToClipboard } from "./clipboard";
import { CheckIcon, CopyIcon } from "./icons";

/*
 * A small, dependency free Markdown renderer for chat replies. It builds React
 * elements (never raw HTML), so replies cannot inject markup or scripts.
 *
 * Blocks: fenced code (```lang), headings, bullet and numbered lists,
 * blockquotes, horizontal rules and paragraphs.
 * Inline: `code`, **bold**, *italic*, ~~strike~~, [links](https://...) and bare URLs.
 * An unterminated code fence renders as code, so streaming replies look right.
 */

const SAFE_URL = /^(https?:|mailto:|\/|#|\.)/i;

const INLINE =
  /(`+)([\s\S]+?)\1|\*\*([\s\S]+?)\*\*|~~([\s\S]+?)~~|\*([^*\s](?:[^*]*[^*\s])?)\*|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<]*[^\s<.,;:!?)\]'"])/;

const renderInline = (text: string, keyPrefix: string): React.ReactNode[] => {
  const out: React.ReactNode[] = [];
  let rest = text;
  let i = 0;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) {
      out.push(rest);
      break;
    }
    if (m.index > 0) out.push(rest.slice(0, m.index));
    const key = `${keyPrefix}-${i++}`;
    if (m[1]) {
      out.push(
        <code key={key} className="chat-md-code">
          {m[2].trim()}
        </code>,
      );
    } else if (m[3] !== undefined) {
      out.push(<strong key={key}>{renderInline(m[3], key)}</strong>);
    } else if (m[4] !== undefined) {
      out.push(<del key={key}>{renderInline(m[4], key)}</del>);
    } else if (m[5] !== undefined) {
      out.push(<em key={key}>{renderInline(m[5], key)}</em>);
    } else if (m[6] !== undefined) {
      const href = m[7];
      out.push(
        SAFE_URL.test(href) ? (
          <a key={key} href={href} target="_blank" rel="noopener noreferrer">
            {renderInline(m[6], key)}
          </a>
        ) : (
          m[0]
        ),
      );
    } else if (m[8]) {
      out.push(
        <a key={key} href={m[8]} target="_blank" rel="noopener noreferrer">
          {m[8]}
        </a>,
      );
    }
    rest = rest.slice(m.index + m[0].length);
  }
  return out;
};

/** Renders text with single line breaks kept as <br />. */
const renderLines = (text: string, keyPrefix: string) =>
  text.split("\n").map((line, i, arr) => (
    <React.Fragment key={`${keyPrefix}-l${i}`}>
      {renderInline(line, `${keyPrefix}-l${i}`)}
      {i < arr.length - 1 && <br />}
    </React.Fragment>
  ));

export const CodeBlock = ({ code, language }: { code: string; language?: string }) => {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    if (await copyToClipboard(code)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };
  return (
    <div className="chat-md-pre">
      <div className="chat-md-pre-header">
        <span>{language || "code"}</span>
        <button
          type="button"
          className="chat-md-pre-copy"
          onClick={handleCopy}
          aria-label={copied ? "Copied" : "Copy code"}
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
};

const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const HR = /^\s*([-*_])(\s*\1){2,}\s*$/;
const FENCE = /^\s*(```|~~~)\s*([\w+#.-]*)\s*$/;

export const Markdown = ({ text }: { text: string }) => {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let k = 0;

  while (i < lines.length) {
    const line = lines[i];
    const key = `b${k++}`;

    const fence = FENCE.exec(line);
    if (fence) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !new RegExp(`^\\s*${fence[1]}\\s*$`).test(lines[i])) {
        code.push(lines[i]);
        i++;
      }
      i++; // skip closing fence (or run past the end while streaming)
      blocks.push(<CodeBlock key={key} code={code.join("\n")} language={fence[2]} />);
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    if (HR.test(line)) {
      blocks.push(<hr key={key} />);
      i++;
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      const level = Math.min(heading[1].length + 2, 6); // keep headings small inside a bubble
      blocks.push(
        React.createElement(
          `h${level}`,
          { key, className: "chat-md-heading" },
          renderInline(heading[2], key),
        ),
      );
      i++;
      continue;
    }

    if (/^\s*>/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        quote.push(lines[i].replace(/^\s*>\s?/, ""));
        i++;
      }
      blocks.push(
        <blockquote key={key}>
          <Markdown text={quote.join("\n")} />
        </blockquote>,
      );
      continue;
    }

    const item = LIST_ITEM.exec(line);
    if (item) {
      const ordered = /\d/.test(item[2]);
      const items: string[][] = [];
      while (i < lines.length) {
        const m = LIST_ITEM.exec(lines[i]);
        if (m && /\d/.test(m[2]) === ordered && (items.length === 0 || m[1].length < 2)) {
          items.push([m[3]]);
        } else if (items.length && lines[i].trim() && /^\s+/.test(lines[i])) {
          items[items.length - 1].push(lines[i].trim()); // continuation or nested line
        } else {
          break;
        }
        i++;
      }
      const start = ordered ? parseInt(item[2], 10) : undefined;
      const children = items.map((it, j) => (
        <li key={`${key}-${j}`}>{renderLines(it.join("\n"), `${key}-${j}`)}</li>
      ));
      blocks.push(
        ordered ? (
          <ol key={key} start={start !== 1 ? start : undefined}>
            {children}
          </ol>
        ) : (
          <ul key={key}>{children}</ul>
        ),
      );
      continue;
    }

    // Paragraph: consecutive lines that do not start another block.
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !FENCE.test(lines[i]) &&
      !HEADING.test(lines[i]) &&
      !LIST_ITEM.test(lines[i]) &&
      !/^\s*>/.test(lines[i]) &&
      !HR.test(lines[i])
    ) {
      para.push(lines[i]);
      i++;
    }
    blocks.push(<p key={key}>{renderLines(para.join("\n"), key)}</p>);
  }

  return <div className="chat-md">{blocks}</div>;
};

export default Markdown;
