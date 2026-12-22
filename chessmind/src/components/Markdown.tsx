import { Fragment } from 'react';
// Tiny, safe markdown renderer (bold, italics, inline code, bullet/numbered lists, headings, paragraphs).
function inline(t: string) {
  const parts = t.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((p, i) => p.startsWith('**') ? <strong key={i} className="text-white">{p.slice(2, -2)}</strong> : p.startsWith('`') ? <code key={i} className="rounded bg-ink-700 px-1 py-0.5 text-[12px]">{p.slice(1, -1)}</code> : p.startsWith('*') && p.length > 2 ? <em key={i}>{p.slice(1, -1)}</em> : <Fragment key={i}>{p}</Fragment>);
}
export function Markdown({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return <div className="space-y-2.5">{blocks.map((b, i) => {
    const lines = b.split('\n').filter((l) => l.trim());
    if (lines.length && lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l))) {
      const ordered = /^\s*\d+\./.test(lines[0]);
      const items = lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*([-*•]|\d+\.)\s+/, ''))}</li>);
      return ordered ? <ol key={i} className="list-decimal space-y-1 pl-5">{items}</ol> : <ul key={i} className="list-disc space-y-1 pl-5">{items}</ul>;
    }
    if (/^#{1,4}\s/.test(b)) return <div key={i} className="font-semibold text-white">{inline(b.replace(/^#{1,4}\s/, ''))}</div>;
    return <p key={i}>{lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{inline(l)}</Fragment>)}</p>;
  })}</div>;
}
