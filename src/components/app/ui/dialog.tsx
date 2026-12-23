"use client";

import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, X } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Button } from "@/components/ui/button";
import { act } from "../ui";

const EXIT_MS = 220;
const FOCUSABLE =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

/**
 * Mount → "open" on the next frame (so the enter transition runs), "closed" → unmount after the exit
 * transition. Uses a timer rather than transitionend so reduced motion (≈0 ms transitions) still unmounts.
 */
export function usePresence(open: boolean, exitMs = EXIT_MS) {
  const [mounted, setMounted] = useState(open);
  const [state, setState] = useState<"open" | "closed">("closed");
  useLayoutEffect(() => {
    if (open) {
      setMounted(true);
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setState("open")));
      return () => cancelAnimationFrame(raf);
    }
    setState("closed");
    const t = setTimeout(() => setMounted(false), exitMs);
    return () => clearTimeout(t);
  }, [open, exitMs]);
  return { mounted, state };
}

/** Traps Tab inside `ref` while active, focuses the first control, and restores focus on release. */
export function useFocusTrap(ref: React.RefObject<HTMLElement | null>, active: boolean, initial?: React.RefObject<HTMLElement | null>, isTop: () => boolean = () => true) {
  const top = useRef(isTop);
  top.current = isTop;
  useEffect(() => {
    if (!active) return;
    const root = ref.current;
    if (!root) return;
    const previous = document.activeElement as HTMLElement | null;
    const first = initial?.current ?? root.querySelector<HTMLElement>("[data-autofocus]") ?? root.querySelector<HTMLElement>(FOCUSABLE) ?? root;
    first.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !top.current()) return;
      const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (items.length === 0) {
        e.preventDefault();
        root.focus();
        return;
      }
      const a = items[0];
      const z = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === a || !root.contains(document.activeElement))) {
        e.preventDefault();
        z.focus();
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault();
        a.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (previous && document.contains(previous)) previous.focus({ preventScroll: true });
    };
  }, [active, ref, initial]);
}

/** Open layers, oldest first. Only the top one answers Escape and traps Tab, so a confirmation can sit over a sheet. */
const layers: symbol[] = [];

/** Portalled layers sit outside the page root, so they read its theme when they open (the Studio may be dark). */
function pageIsDark() {
  return typeof document !== "undefined" && document.querySelector(".ws.theme-dark:not([data-layer]), .theme-dark .ws:not([data-layer])") !== null;
}

type LayerVariant = "dialog" | "drawer-left" | "drawer-right";

/**
 * Modal layer used by Dialog and Drawer: portal, backdrop, Esc / backdrop close, focus trap,
 * scroll lock and enter/exit transitions (scale+fade for dialogs, slide for drawers).
 */
export function ModalLayer({
  open,
  onClose,
  variant = "dialog",
  labelledBy,
  label,
  describedBy,
  className,
  children,
  initialFocus,
  role = "dialog",
}: {
  open: boolean;
  onClose: () => void;
  variant?: LayerVariant;
  labelledBy?: string;
  label?: string;
  describedBy?: string;
  className?: string;
  children: React.ReactNode;
  initialFocus?: React.RefObject<HTMLElement | null>;
  role?: "dialog" | "alertdialog";
}) {
  const { mounted, state } = usePresence(open);
  const panel = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [id] = useState(() => Symbol("layer"));
  const [dark, setDark] = useState(false);
  useFocusTrap(panel, mounted && open, initialFocus, () => layers.at(-1) === id);

  useLayoutEffect(() => {
    if (open) setDark(pageIsDark());
  }, [open]);

  useEffect(() => {
    if (!open) return;
    layers.push(id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && layers.at(-1) === id) {
        e.stopImmediatePropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener("keydown", onKey, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      layers.splice(layers.indexOf(id), 1);
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prev;
    };
  }, [open, id]);

  if (!mounted || typeof document === "undefined") return null;
  const drawer = variant !== "dialog";
  return createPortal(
    // The inline transparent background keeps the theme class from painting the full-screen layer.
    <div data-layer className={cn("ws theme-studio fixed inset-0 z-[80]", dark && "theme-dark")} style={{ background: "transparent" }}>
      <div data-state={state} className="ws-overlay absolute inset-0 bg-[#0a1118]/45" aria-hidden onClick={() => onCloseRef.current()} />
      <div
        className={cn(
          "absolute inset-0 pointer-events-none flex",
          variant === "dialog" ? "items-center justify-center p-4 max-sm:items-end" : variant === "drawer-left" ? "justify-start" : "justify-end",
        )}
      >
        <div
          ref={panel}
          role={role}
          aria-modal="true"
          aria-labelledby={labelledBy}
          aria-label={labelledBy ? undefined : label}
          aria-describedby={describedBy}
          tabIndex={-1}
          data-state={state}
          className={cn(
            "glass ws-glass pointer-events-auto outline-none",
            drawer ? cn("flex h-full max-w-full flex-col [--r-glass:0px]", variant === "drawer-left" ? "ws-drawer-left" : "ws-drawer-right") : "ws-dialog w-full max-w-md max-h-full overflow-y-auto [--r-glass:26px]",
            className,
          )}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function CloseButton({ onClick, label = "Close" }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="-mr-2 -mt-1 grid size-10 shrink-0 place-items-center rounded-full text-studio-text transition-colors hover:bg-studio-raised max-md:size-11">
      <X className="size-[18px]" aria-hidden />
    </button>
  );
}

/** Centered modal dialog with header, body and optional footer. */
export function Dialog({
  open,
  onClose,
  title,
  eyebrow,
  description,
  children,
  footer,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  eyebrow?: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  const tid = useId();
  const did = useId();
  return (
    <ModalLayer open={open} onClose={onClose} labelledBy={tid} describedBy={description ? did : undefined} className={className}>
      <div className="flex items-start justify-between gap-4 px-6 pt-5">
        <div className="min-w-0">
          {eyebrow && <p className="mb-1 text-[13px] text-studio-mute">{eyebrow}</p>}
          <h2 id={tid} className="text-[22px] font-medium leading-tight tracking-[-0.03em] text-studio-text">{title}</h2>
        </div>
        <CloseButton onClick={onClose} />
      </div>
      {description && <div id={did} className="mt-2 px-6 text-[13.5px] leading-relaxed text-studio-mute">{description}</div>}
      {children && <div className="mt-5 px-6">{children}</div>}
      {footer ? <div className="mt-6 flex flex-wrap items-center justify-end gap-2 px-6 pb-6">{footer}</div> : <div className="h-6" />}
    </ModalLayer>
  );
}

/** Edge drawer (mobile navigation, side forms). */
export function Drawer({ open, onClose, side = "left", label, children, className }: { open: boolean; onClose: () => void; side?: "left" | "right"; label: string; children: React.ReactNode; className?: string }) {
  return (
    <ModalLayer open={open} onClose={onClose} variant={side === "left" ? "drawer-left" : "drawer-right"} label={label} className={cn("w-80", className)}>
      {children}
    </ModalLayer>
  );
}

// ── Confirmation (replaces window.confirm with an accessible, styled dialog) ──

export type ConfirmOptions = { message: string; title?: string; confirmLabel?: string; cancelLabel?: string; tone?: "default" | "danger" };
type ConfirmFn = (o: ConfirmOptions | string) => Promise<boolean>;

const ConfirmCtx = createContext<ConfirmFn | null>(null);

/** Falls back to window.confirm when no provider is mounted, so callers work everywhere. */
export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmCtx);
  return useCallback<ConfirmFn>(
    (o) => {
      if (ctx) return ctx(o);
      return Promise.resolve(window.confirm(typeof o === "string" ? o : o.message));
    },
    [ctx],
  );
}

const DANGER = /\b(delete|remove|cancel|decline|reject|revoke|deactivate|discard)\b/i;

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [req, setReq] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const [open, setOpen] = useState(false);
  const confirmBtn = useRef<HTMLButtonElement>(null);
  const confirm = useCallback<ConfirmFn>((o) => {
    const opts = typeof o === "string" ? { message: o } : o;
    return new Promise<boolean>((resolve) => {
      setReq({ ...opts, resolve });
      setOpen(true);
    });
  }, []);
  const settle = (v: boolean) => {
    req?.resolve(v);
    setOpen(false);
  };
  const tone = req?.tone ?? (req && DANGER.test(req.message) ? "danger" : "default");
  const tid = useId();
  const did = useId();
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <ModalLayer open={open} onClose={() => settle(false)} labelledBy={tid} describedBy={did} role="alertdialog" initialFocus={confirmBtn}>
        <div className="px-6 pt-6">
          <h2 id={tid} className="flex items-center gap-2.5 text-[22px] font-medium leading-tight tracking-[-0.03em] text-studio-text">
            {tone === "danger" && <AlertTriangle className="size-5 shrink-0 text-bad" aria-hidden />}
            {req?.title ?? "Confirm this action"}
          </h2>
          <p id={did} className="mt-3 whitespace-pre-line text-[14px] leading-relaxed text-studio-text">{req?.message}</p>
        </div>
        <div className="mt-7 flex flex-wrap items-center justify-end gap-2 px-6 pb-6">
          <Button type="button" size="sm" variant="studio-ghost" onClick={() => settle(false)}>
            {req?.cancelLabel ?? (req && /cancel/i.test(req.message) ? "Go back" : "Cancel")}
          </Button>
          <Button ref={confirmBtn} type="button" size="sm" variant={tone === "danger" ? "danger" : "studio"} onClick={() => settle(true)}>
            {req?.confirmLabel ?? "Confirm"}
          </Button>
        </div>
      </ModalLayer>
    </ConfirmCtx.Provider>
  );
}

// ── Sheet: an action form opened from a button, so records stay readable while nothing is being edited ──

const SheetCtx = createContext<{ close: () => void } | null>(null);
/** Available to forms rendered inside a Sheet, so they can close it after saving. */
export const useSheet = () => useContext(SheetCtx);

export function Sheet({
  trigger,
  title,
  description,
  children,
  variant = "studio-ghost",
  className,
  wide = false,
  triggerLabel,
}: {
  trigger: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  /** `text` renders the in-row text action. */
  variant?: "action" | "studio" | "studio-ghost" | "text";
  className?: string;
  wide?: boolean;
  /** Accessible name when the visible trigger text is not unique on the page. */
  triggerLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const dirty = useRef(false);
  const ask = useConfirm();
  const tid = useId();
  const did = useId();
  const show = () => {
    dirty.current = false;
    setOpen(true);
  };
  const close = useCallback(() => setOpen(false), []);
  const requestClose = async () => {
    if (dirty.current && !(await ask({ title: "Discard changes?", message: "The details you entered have not been saved.", confirmLabel: "Discard", cancelLabel: "Keep editing", tone: "danger" }))) return;
    close();
  };
  return (
    <>
      {variant === "text" ? (
        <button type="button" onClick={show} aria-haspopup="dialog" aria-label={triggerLabel} className={cn(act, className)}>{trigger}</button>
      ) : (
        <Button type="button" size="sm" variant={variant} onClick={show} aria-haspopup="dialog" aria-label={triggerLabel} className={className}>{trigger}</Button>
      )}
      <ModalLayer open={open} onClose={() => void requestClose()} variant="drawer-right" labelledBy={tid} describedBy={description ? did : undefined} className={cn("w-full", wide ? "sm:w-[44rem]" : "sm:w-[32rem]")}>
        <SheetCtx.Provider value={{ close }}>
          <div className="flex items-start justify-between gap-4 px-5 pb-5 pt-5 sm:px-7 sm:pt-6">
            <div className="min-w-0">
              <h2 id={tid} className="text-[26px] font-medium leading-[1.05] tracking-[-0.035em] text-studio-text">{title}</h2>
              {description && <div id={did} className="mt-2 text-[13.5px] leading-relaxed text-studio-mute">{description}</div>}
            </div>
            <CloseButton onClick={() => void requestClose()} />
          </div>
          <div onChange={() => { dirty.current = true; }} className="min-h-0 flex-1 overflow-y-auto border-t border-studio-line px-5 pb-10 pt-6 sm:px-7">{children}</div>
        </SheetCtx.Provider>
      </ModalLayer>
    </>
  );
}
