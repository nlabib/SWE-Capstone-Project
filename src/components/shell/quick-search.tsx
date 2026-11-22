"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { openHashTarget } from "@/components/shell/open-on-hash";
import { Icon, type IconName } from "@/components/ui/icon";
import { quickSearchConferences, type QuickSearchHit } from "@/lib/actions/quick-search";
import { configurationNav, workspaceNav } from "@/lib/nav";

// Ctrl+K / ⌘K quick search: jump to any page, a conference, or a common
// action from anywhere. Opened by the shortcut or by <QuickSearchButton>.

const OPEN_EVENT = "cipp:open-quick-search";

export interface QuickAction {
  label: string;
  href: string;
  icon: IconName;
  keywords?: string;
}

type Item = { key: string; label: string; hint?: string; href: string; icon: IconName; group: string };

function matches(text: string, q: string) {
  const hay = text.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word));
}

export function QuickSearchButton({ variant = "sidebar" }: { variant?: "sidebar" | "topbar" }) {
  const open = () => window.dispatchEvent(new Event(OPEN_EVENT));
  if (variant === "topbar") {
    return (
      <button
        type="button"
        onClick={open}
        className="ml-auto rounded-md p-2 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-gold"
      >
        <Icon name="search" className="h-5 w-5" />
        <span className="sr-only">Search</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={open}
      className="flex w-full items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-left text-sm text-zinc-400 transition-colors hover:border-white/20 hover:text-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
    >
      <Icon name="search" className="h-4 w-4" />
      <span className="flex-1">Search…</span>
      <kbd className="rounded border border-white/15 px-1.5 py-0.5 font-sans text-[10px] font-medium text-zinc-400">Ctrl K</kbd>
    </button>
  );
}

export function QuickSearch({ actions, showAdmin }: { actions: QuickAction[]; showAdmin: boolean }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  // Results remember the term they answer, so a newer query never shows them.
  const [found, setFound] = useState<{ term: string; hits: QuickSearchHit[] }>({ term: "", hits: [] });
  const [searching, startSearch] = useTransition();

  const open = () => {
    const d = dialog.current;
    if (!d || d.open) return;
    setQ("");
    setFound({ term: "", hits: [] });
    setActive(0);
    d.showModal();
    input.current?.focus();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else open();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, open);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, open);
    };
  }, []);

  // Conference lookups, debounced so typing doesn't send a request per key.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    let current = true;
    const t = window.setTimeout(() => {
      startSearch(async () => {
        const hits = await quickSearchConferences(term);
        if (current) setFound({ term, hits });
      });
    }, 200);
    return () => {
      current = false;
      window.clearTimeout(t);
    };
  }, [q]);

  const items = useMemo<Item[]>(() => {
    const term = q.trim();
    const pages = [...workspaceNav, ...(showAdmin ? configurationNav : [])]
      .filter((n) => !term || matches(`${n.label} ${n.description}`, term))
      .map((n) => ({ key: `page:${n.href}`, label: n.label, hint: n.description, href: n.href, icon: n.icon, group: "Pages" }));
    const acts = actions
      .filter((a) => !term || matches(`${a.label} ${a.keywords ?? ""}`, term))
      .map((a) => ({ key: `action:${a.href}`, label: a.label, href: a.href, icon: a.icon, group: "Actions" }));
    const confs = (found.term === term ? found.hits : []).map((h) => ({
      key: `conf:${h.id}`,
      label: h.acronym ? `${h.acronym} · ${h.name}` : h.name,
      hint: h.latestYear ? `Latest edition ${h.latestYear}` : undefined,
      href: `/catalog/${h.id}`,
      icon: "catalog" as IconName,
      group: "Conferences",
    }));
    const searchAll: Item[] = term
      ? [{ key: "search", label: `Search the catalog for “${term}”`, href: `/catalog?q=${encodeURIComponent(term)}`, icon: "search", group: "Catalog" }]
      : [];
    return [...confs, ...pages, ...acts, ...searchAll];
  }, [q, found, actions, showAdmin]);

  const go = (item: Item | undefined) => {
    if (!item) return;
    dialog.current?.close();
    router.push(item.href);
    // A same-page shortcut like /deadlines#add-deadline only changes the
    // fragment, which fires no event, so open the target form directly.
    if (item.href.includes("#")) {
      window.setTimeout(openHashTarget, 100);
      window.setTimeout(openHashTarget, 600);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(items[Math.min(active, items.length - 1)]);
    }
  };

  // Keep the highlighted row in view while arrowing through a long list.
  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  let lastGroup = "";
  return (
    <dialog
      ref={dialog}
      aria-label="Quick search"
      onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      className="m-auto mt-[12vh] w-[min(36rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-line bg-white p-0 text-foreground shadow-2xl backdrop:bg-black/40"
    >
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Icon name="search" className="h-4 w-4 shrink-0 text-zinc-400" />
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Search conferences, pages and actions"
          className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-400"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={items.length ? `${listId}-${Math.min(active, items.length - 1)}` : undefined}
          aria-autocomplete="list"
        />
        {searching && <span className="text-xs text-muted">Searching…</span>}
        <kbd className="hidden rounded border border-line px-1.5 py-0.5 text-[10px] font-medium text-muted sm:inline">Esc</kbd>
      </div>
      <ul id={listId} role="listbox" className="max-h-[min(60vh,26rem)] overflow-y-auto p-2">
        {items.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">No matches.</li>}
        {items.map((item, i) => {
          const header = item.group !== lastGroup ? item.group : null;
          lastGroup = item.group;
          const selected = i === Math.min(active, items.length - 1);
          return (
            <li key={item.key} role="presentation">
              {header && (
                <p className="px-3 pt-2 pb-1 text-[10px] font-semibold tracking-widest text-zinc-400 uppercase" aria-hidden>
                  {header}
                </p>
              )}
              <div
                id={`${listId}-${i}`}
                role="option"
                aria-selected={selected}
                onMouseMove={() => setActive(i)}
                onClick={() => go(item)}
                className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm ${selected ? "bg-zinc-100 text-ink" : "text-zinc-700"}`}
              >
                <Icon name={item.icon} className="h-4 w-4 shrink-0 text-zinc-500" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{item.label}</span>
                  {item.hint && <span className="block truncate text-xs text-muted">{item.hint}</span>}
                </span>
                {selected && <Icon name="arrowRight" className="h-3.5 w-3.5 shrink-0 text-zinc-400" />}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="hidden border-t border-line bg-zinc-50 px-4 py-2 text-xs text-muted sm:block">
        <kbd className="font-sans">↑</kbd> <kbd className="font-sans">↓</kbd> to move · <kbd className="font-sans">Enter</kbd> to open ·{" "}
        <kbd className="font-sans">Ctrl K</kbd> anywhere to search
      </p>
    </dialog>
  );
}
