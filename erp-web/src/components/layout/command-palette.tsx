"use client";

import { ArrowUpRight, CornerDownLeft, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import {
  getAccessibleModules,
  getSearchableDestinations,
  MODULE_META,
  type WorkspaceKey,
} from "@/lib/navigation";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { setCommandOpen } from "@/store/ui-slice";

interface Destination {
  module: WorkspaceKey;
  label: string;
  href: string;
  hint?: string;
}

const MODULE_ORDER: WorkspaceKey[] = ["HRMS", "CRM", "CMS", "ADMIN"];

export function CommandPalette() {
  const open = useAppSelector((state) => state.ui.commandOpen);
  const dispatch = useAppDispatch();
  const router = useRouter();
  const currentUser = useCurrentUser();
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const close = () => dispatch(setCommandOpen(false));

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        dispatch(setCommandOpen(!open));
        return;
      }
      if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        dispatch(setCommandOpen(true));
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [dispatch, open]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const destinations = useMemo<Destination[]>(() => {
    if (!open) return [];
    const items: Destination[] = [
      { module: "ADMIN", label: "All modules", href: "/", hint: "Module launcher" },
    ];
    const accessible = new Set(getAccessibleModules(currentUser.me));
    const ordered = [...getSearchableDestinations(currentUser.me)].sort(
      (a, b) => MODULE_ORDER.indexOf(a.module) - MODULE_ORDER.indexOf(b.module),
    );
    for (const item of ordered) {
      const moduleKey = item.module === "ADMIN" && !accessible.has("ADMIN") ? null : item.module;
      const hint =
        item.href === "/profile" ? "Account" : moduleKey ? MODULE_META[moduleKey].label : undefined;
      items.push({ module: item.module, label: item.label, href: item.href, hint });
    }
    const needle = query.trim().toLowerCase();
    if (needle && can(currentUser.me, "crm.emails.view")) {
      items.unshift({
        module: "CRM",
        label: `Search inbox for “${query.trim()}”`,
        href: `/workspace/crm/emails?q=${encodeURIComponent(query.trim())}`,
        hint: "CRM emails",
      });
    }
    return items;
  }, [currentUser.me, open, query]);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return destinations;
    return destinations.filter((item) => {
      if (item.label.toLowerCase().includes(`search inbox for`)) return true;
      const haystack = `${item.label} ${item.hint ?? ""}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [destinations, query]);

  useEffect(() => {
    if (activeIndex > results.length - 1) setActiveIndex(Math.max(0, results.length - 1));
  }, [activeIndex, results.length]);

  if (!open) return null;

  function select(item: Destination | undefined) {
    if (!item) return;
    close();
    router.push(item.href);
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh] sm:pt-[16vh]">
      <button
        type="button"
        aria-label="Close command menu"
        tabIndex={-1}
        onClick={close}
        className="absolute inset-0 cursor-default bg-[var(--ds-overlay)] backdrop-blur-[2px] animate-fade-in"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command menu"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            close();
          } else if (event.key === "ArrowDown") {
            event.preventDefault();
            setActiveIndex((index) => (results.length ? (index + 1) % results.length : 0));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((index) =>
              results.length ? (index - 1 + results.length) % results.length : 0,
            );
          } else if (event.key === "Enter") {
            event.preventDefault();
            select(results[activeIndex]);
          }
        }}
        className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-pop animate-slide-up"
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-4 shrink-0 text-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={
              results[activeIndex] ? `${listId}-option-${activeIndex}` : undefined
            }
            placeholder="Jump to a screen or search the inbox…"
            className="h-13 w-full bg-transparent py-3.5 text-sm text-ink outline-none placeholder:text-muted/70"
          />
          <kbd className="hidden shrink-0 rounded-md border border-line bg-subtle px-1.5 py-0.5 text-[10px] font-semibold text-muted sm:block">
            Esc
          </kbd>
        </div>

        <div
          id={listId}
          role="listbox"
          aria-label="Destinations"
          className="scrollbar-thin max-h-[min(56vh,26rem)] overflow-y-auto p-1.5"
        >
          {results.length === 0 ? (
            <p className="px-3 py-10 text-center text-sm text-muted">
              No screens match “{query.trim()}”.
            </p>
          ) : (
            results.map((item, index) => {
              const active = index === activeIndex;
              return (
                <button
                  key={`${item.href}-${item.label}`}
                  id={`${listId}-option-${index}`}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => select(item)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors",
                    active ? "bg-subtle text-ink" : "text-ink/85 hover:bg-subtle",
                  )}
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-[10px] font-semibold text-muted">
                    {item.module === "ADMIN" && item.href === "/"
                      ? "N"
                      : (item.hint?.slice(0, 2) ?? "Go")}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{item.label}</span>
                    {item.hint ? (
                      <span className="block truncate text-[11px] text-muted">{item.hint}</span>
                    ) : null}
                  </span>
                  {active ? (
                    <CornerDownLeft className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
                  ) : (
                    <ArrowUpRight className="size-3.5 shrink-0 text-muted/60" aria-hidden="true" />
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line bg-subtle/60 px-4 py-2.5 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <kbd className="rounded border border-line bg-surface px-1 py-0.5 text-[10px]">↑</kbd>
            <kbd className="rounded border border-line bg-surface px-1 py-0.5 text-[10px]">↓</kbd>
            to navigate
          </span>
          <span className="inline-flex items-center gap-1.5">
            <kbd className="rounded border border-line bg-surface px-1 py-0.5 text-[10px]">
              Enter
            </kbd>
            to open
          </span>
          <span className="ml-auto hidden sm:inline">Ctrl / ⌘ + K</span>
        </div>
      </div>
    </div>
  );
}
