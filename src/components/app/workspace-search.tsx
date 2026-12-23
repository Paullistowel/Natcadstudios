"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import { cn } from "@/components/ui/cn";
import type { SearchHit } from "@/lib/workspace/search";
import { ModalLayer } from "./ui/dialog";

const GROUP: Record<SearchHit["type"], string> = { project: "Projects", enquiry: "Enquiries", model: "Models" };

/** Search across the projects, enquiries and models the signed-in user may open. Results are filtered by the server. */
export function WorkspaceSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const list = useId();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [message, setMessage] = useState("");
  const [at, setAt] = useState(0);

  useEffect(() => {
    if (!open) return;
    setQ("");
    setHits([]);
    setState("idle");
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setHits([]);
      setState("idle");
      return;
    }
    setState("loading");
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctl.signal, cache: "no-store" });
        const data = (await res.json()) as { results?: SearchHit[]; error?: string };
        if (!res.ok) throw new Error(data.error);
        setHits(data.results ?? []);
        setAt(0);
        setState("done");
      } catch (e) {
        if (ctl.signal.aborted) return;
        setHits([]);
        setMessage(e instanceof Error && e.message ? e.message : "Search is unavailable.");
        setState("error");
      }
    }, 180);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q]);

  const go = (h: SearchHit) => {
    onClose();
    router.push(h.href);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!hits.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setAt((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(hits[at]);
    }
  };

  return (
    <ModalLayer open={open} onClose={onClose} label="Search the workspace" initialFocus={input} className="max-w-2xl self-start sm:mt-[12vh]">
      <div className="flex items-center gap-3 border-b border-studio-text px-5">
        <Search className="size-5 shrink-0" aria-hidden />
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-expanded={hits.length > 0}
          aria-controls={list}
          aria-activedescendant={hits.length ? `${list}-${at}` : undefined}
          aria-label="Search projects, enquiries and models"
          autoComplete="off"
          spellCheck={false}
          maxLength={100}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Search projects, enquiries and models"
          className="h-16 min-w-0 flex-1 bg-transparent text-[19px] tracking-[-0.02em] text-studio-text outline-none placeholder:text-studio-mute"
        />
        <button type="button" onClick={onClose} className="rounded-full px-2 py-1 text-[13px] font-medium text-studio-mute hover:text-studio-text max-md:min-h-11">Close</button>
      </div>
      <div className="max-h-[60vh] min-h-24 overflow-y-auto px-2 py-2">
        <p role="status" className={cn("px-3 py-4 text-[13.5px] text-studio-mute", state === "done" && hits.length > 0 && "sr-only")}>
          {state === "idle" && "Enter at least two characters."}
          {state === "loading" && "Searching"}
          {state === "error" && message}
          {state === "done" && (hits.length === 0 ? `No records match “${q.trim()}”.` : `${hits.length} results`)}
        </p>
        <ul id={list} role="listbox" aria-label="Results">
          {hits.map((h, i) => (
            <li key={`${h.type}-${h.id}`} role="presentation">
              {(i === 0 || hits[i - 1].type !== h.type) && <p aria-hidden className="px-3 pb-1 pt-3 text-[12.5px] text-studio-mute">{GROUP[h.type]}</p>}
              <button
                type="button"
                id={`${list}-${i}`}
                role="option"
                tabIndex={-1}
                aria-selected={i === at}
                onMouseMove={() => setAt(i)}
                onClick={() => go(h)}
                className={cn("grid min-h-12 w-full grid-cols-[8.5rem_minmax(0,1fr)] items-center gap-3 rounded-[14px] px-3 py-2 text-left max-sm:grid-cols-1 max-sm:gap-0", i === at && "bg-studio-raised")}
              >
                <span className="truncate font-mono text-[12.5px]">{h.code}</span>
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-medium">{h.title}</span>
                  {h.detail && <span className="block truncate text-[12.5px] text-studio-mute">{h.detail}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </ModalLayer>
  );
}
