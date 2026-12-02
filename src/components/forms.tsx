"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { CheckCircle2, AlertCircle, X, Loader2 } from "lucide-react";
import { initialResult, type ActionResult } from "@/lib/forms";
import { Button, Field, cx } from "./ui";

// ───────── Toasts ─────────

type ToastMsg = { id: number; ok: boolean; text: string };
export function toast(text: string, ok = true) {
  window.dispatchEvent(new CustomEvent("bks-toast", { detail: { text, ok } }));
}

export function Toaster() {
  const [items, setItems] = useState<ToastMsg[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const { text, ok } = (e as CustomEvent).detail as { text: string; ok: boolean };
      const id = Date.now() + Math.random();
      setItems((s) => [...s.slice(-2), { id, ok, text }]);
      setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), 4200);
    };
    window.addEventListener("bks-toast", on);
    return () => window.removeEventListener("bks-toast", on);
  }, []);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4 sm:bottom-6">
      {items.map((t) => (
        <div
          key={t.id}
          className={cx(
            "pointer-events-auto flex max-w-md items-start gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium shadow-lift animate-[toast-in_.35s_var(--ease-out-soft)]",
            t.ok ? "bg-ink text-ivory" : "bg-danger text-white",
          )}
        >
          {t.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-saffron" /> : <AlertCircle className="mt-0.5 size-4 shrink-0" />}
          <span>{t.text}</span>
        </div>
      ))}
      <style>{`@keyframes toast-in{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:none}}`}</style>
    </div>
  );
}

// ───────── Action form ─────────

const ErrorsCtx = createContext<Record<string, string> | undefined>(undefined);
const PendingCtx = createContext(false);
export const useFieldError = (name: string) => useContext(ErrorsCtx)?.[name];

type ServerAction = (prev: ActionResult, form: FormData) => Promise<ActionResult>;

export function ActionForm({
  action,
  children,
  className,
  reset = true,
  onSuccess,
  quiet = false,
  id,
}: {
  action: ServerAction;
  children: ReactNode;
  className?: string;
  reset?: boolean;
  onSuccess?: (r: ActionResult) => void;
  quiet?: boolean;
  id?: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialResult);
  const ref = useRef<HTMLFormElement>(null);
  const seen = useRef<ActionResult | null>(null);

  useEffect(() => {
    if (state === initialResult || seen.current === state) return;
    seen.current = state;
    if (state.ok) {
      if (!quiet && state.message) toast(state.message);
      if (reset) ref.current?.reset();
      onSuccess?.(state);
    } else if (state.message) {
      toast(state.message, false);
    }
  }, [state, quiet, reset, onSuccess]);

  return (
    <ErrorsCtx.Provider value={state.ok ? undefined : state.errors}>
      <PendingCtx.Provider value={pending}>
        {/* Submitting via onSubmit (not the `action` prop) stops React from clearing
            the fields when the server returns validation errors. */}
        <form
          id={id}
          ref={ref}
          className={className}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (pending) return;
            const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
            startTransition(() => formAction(fd));
          }}
        >
          {children}
        </form>
      </PendingCtx.Provider>
    </ErrorsCtx.Provider>
  );
}

/** Field that picks up its validation message from the surrounding ActionForm. */
export function FormField({ name, label, hint, children, className }: { name: string; label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  const error = useFieldError(name);
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {children}
    </Field>
  );
}

export function SubmitButton({ children, pendingText = "Saving…", ...props }: React.ComponentProps<typeof Button> & { pendingText?: string }) {
  const status = useFormStatus();
  const pending = useContext(PendingCtx) || status.pending;
  return (
    <Button type="submit" disabled={pending || props.disabled} aria-busy={pending} {...props}>
      {pending ? (
        <>
          <Loader2 className="size-4 animate-spin" /> {pendingText}
        </>
      ) : (
        children
      )}
    </Button>
  );
}

/** One-click server action button (toggle, delete…) with optional confirmation. */
export function ActionButton({
  action,
  fields,
  children,
  confirm,
  variant = "secondary",
  size = "sm",
  className,
  title,
}: {
  action: ServerAction;
  fields: Record<string, string>;
  children: ReactNode;
  confirm?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
  title?: string;
}) {
  return (
    <ActionForm action={action} reset={false} className="inline">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <SubmitButton
        variant={variant}
        size={size}
        className={className}
        title={title}
        pendingText="…"
        onClick={(e) => {
          if (confirm && !window.confirm(confirm)) e.preventDefault();
        }}
      >
        {children}
      </SubmitButton>
    </ActionForm>
  );
}

// ───────── Dialog ─────────

export function Dialog({
  trigger,
  title,
  children,
  wide,
  open: controlledOpen,
  onOpenChange,
}: {
  trigger?: (open: () => void) => ReactNode;
  title: string;
  children: (close: () => void) => ReactNode;
  wide?: boolean;
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [inner, setInner] = useState(false);
  const isOpen = controlledOpen ?? inner;
  const set = (v: boolean) => (onOpenChange ? onOpenChange(v) : setInner(v));

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (isOpen && !d.open) d.showModal();
    if (!isOpen && d.open) d.close();
  }, [isOpen]);

  return (
    <>
      {trigger?.(() => set(true))}
      <dialog
        ref={ref}
        onClose={() => set(false)}
        onClick={(e) => {
          if (e.target === ref.current) set(false);
        }}
        className={cx(
          "m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-hidden rounded-3xl border border-line bg-paper p-0 text-ink shadow-lift backdrop:bg-ink/35 backdrop:backdrop-blur-[2px]",
          wide ? "max-w-3xl" : "max-w-lg",
        )}
      >
        {isOpen ? (
          <div className="flex max-h-[92dvh] flex-col">
            <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
              <h2 className="text-lg font-bold tracking-tight">{title}</h2>
              <button type="button" onClick={() => set(false)} className="grid size-9 place-items-center rounded-full text-muted hover:bg-cream" aria-label="Close">
                <X className="size-5" />
              </button>
            </div>
            <div className="overflow-y-auto px-5 py-5 sm:px-6" data-lenis-prevent>
              {children(() => set(false))}
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
