"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { AlertTriangleIcon, CheckCircle2Icon, InfoIcon, XIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export type ToastVariant = "success" | "error" | "info";

export type ToastInput = {
  title: string;
  description?: string;
  variant?: ToastVariant;
  /** Milliseconds before auto-dismiss; defaults 5000 (error: 8000). */
  duration?: number;
};

type ToastItem = ToastInput & { id: string; variant: ToastVariant };

type ToastApi = {
  /** Show a toast; returns its id. */
  toast: (input: ToastInput) => string;
  dismiss: (id: string) => void;
};

const ToastContext = React.createContext<ToastApi | null>(null);

const MAX_VISIBLE_TOASTS = 4;
const DEFAULT_DURATION: Record<ToastVariant, number> = {
  success: 5000,
  info: 5000,
  error: 8000
};

const VARIANT_ICON = {
  success: CheckCircle2Icon,
  error: AlertTriangleIcon,
  info: InfoIcon
} as const;

const VARIANT_ACCENT = {
  success: "border-l-success text-success",
  error: "border-l-destructive text-destructive",
  info: "border-l-info text-info"
} as const;

let toastCounter = 0;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const [mounted, setMounted] = React.useState(false);
  const timers = React.useRef(new Map<string, ReturnType<typeof setTimeout>>());

  React.useEffect(() => setMounted(true), []);

  const dismiss = React.useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = React.useCallback(
    (input: ToastInput) => {
      const id = `toast-${++toastCounter}`;
      const variant = input.variant ?? "info";
      const duration = input.duration ?? DEFAULT_DURATION[variant];
      setItems((current) => [
        ...current.slice(-(MAX_VISIBLE_TOASTS - 1)),
        { ...input, id, variant }
      ]);
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), duration)
      );
      return id;
    },
    [dismiss]
  );

  React.useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending.values()) clearTimeout(timer);
      pending.clear();
    };
  }, []);

  const api = React.useMemo<ToastApi>(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {mounted
        ? createPortal(
            <div
              data-slot="toast-viewport"
              aria-label="Notifications"
              className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-4 sm:w-96"
            >
              {items.map((item) => {
                const Icon = VARIANT_ICON[item.variant];
                return (
                  <div
                    key={item.id}
                    role={item.variant === "error" ? "alert" : "status"}
                    className={cn(
                      "pointer-events-auto w-full rounded-lg border border-l-4 border-border bg-card p-4 shadow-raised",
                      VARIANT_ACCENT[item.variant]
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-card-foreground [overflow-wrap:anywhere]">
                          {item.title}
                        </p>
                        {item.description && (
                          <p className="mt-1 text-sm leading-6 text-muted-foreground [overflow-wrap:anywhere]">
                            {item.description}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="-mt-1 -mr-1 size-7 shrink-0 rounded-md text-muted-foreground"
                        aria-label="Dismiss notification"
                        onClick={() => dismiss(item.id)}
                      >
                        <XIcon className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>,
            document.body
          )
        : null}
    </ToastContext.Provider>
  );
}

/**
 * Access the toast API. The root layout mounts `<ToastProvider>` for the
 * whole app; standalone mounts (frozen CI suites render components without
 * providers) get a no-op implementation instead of a crash.
 */
export function useToast(): ToastApi {
  return React.useContext(ToastContext) ?? NOOP_TOAST;
}

const NOOP_TOAST: ToastApi = {
  toast: () => "",
  dismiss: () => {}
};
