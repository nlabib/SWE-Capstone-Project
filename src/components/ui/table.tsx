import { isValidElement, useId, type ReactNode } from "react";

/**
 * A column heading with interactive content (such as a sort link). `label` is
 * the plain column name, used for the stacked phone layout; `sort` sets
 * aria-sort on the <th> so screen readers announce the current order.
 */
export interface HeadCell {
  label: string;
  content: ReactNode;
  sort?: "ascending" | "descending" | "none";
}

function isHeadCell(h: ReactNode | HeadCell): h is HeadCell {
  return typeof h === "object" && h !== null && !Array.isArray(h) && !isValidElement(h) && "label" in h && "content" in h;
}

// Wide tables scroll sideways inside their card on small screens. With
// `stack`, phones get one card per row instead: each cell sits under its
// column name, so nothing is cut off and nothing needs sideways scrolling.
export function Table({
  head,
  children,
  minWidth = 480,
  stack = false,
}: {
  head: (ReactNode | HeadCell)[];
  children: ReactNode;
  minWidth?: number;
  stack?: boolean;
}) {
  const id = `t${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <div className={`-mx-5 overflow-x-auto ${stack ? "table-stack" : ""}`} id={stack ? id : undefined}>
      {stack && <StackLabels id={id} head={head} />}
      <table className="w-full text-left text-sm" style={{ minWidth }}>
        <thead>
          <tr className="border-y border-line bg-zinc-50/80 text-xs font-medium text-muted">
            {head.map((h, i) =>
              isHeadCell(h) ? (
                <th key={i} scope="col" aria-sort={h.sort} className="px-5 py-2.5 font-medium whitespace-nowrap">
                  {h.content}
                </th>
              ) : (
                <th key={i} scope="col" className="px-5 py-2.5 font-medium whitespace-nowrap">
                  {h}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-line [&>tr]:transition-colors [&>tr:hover]:bg-zinc-50/70">{children}</tbody>
      </table>
    </div>
  );
}

// Column names for the stacked phone layout, drawn before each cell by CSS
// (see .table-stack in globals.css). The first column is the row's title, so it
// goes unlabelled, as do headings that aren't plain text.
function StackLabels({ id, head }: { id: string; head: (ReactNode | HeadCell)[] }) {
  const rules = head
    .map((h, i) => {
      const text = isHeadCell(h) ? h.label : h;
      return i > 0 && typeof text === "string" && text.trim()
        ? `#${id} td:nth-child(${i + 1})::before{content:${JSON.stringify(text).replace(/</g, "\\3c ")}}`
        : "";
    })
    .join("");
  return rules ? <style>{`@media (max-width:639.98px){${rules}}`}</style> : null;
}

export function Td({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <td className={`px-5 py-3 align-top ${className}`}>{children}</td>;
}
