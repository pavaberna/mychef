import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

const FOCUSABLE =
  "a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)";

// A nyitott ablakok sorrendben. Az Esc és a Tab mindig csak a legfelsőre hat.
const openModals: symbol[] = [];

type Props = {
  label: string;
  onClose: () => void;
  closeOnBackdrop?: boolean;
  className: string;
  panelClassName: string;
  children: ReactNode;
};

export function Modal({
  label,
  onClose,
  closeOnBackdrop = true,
  className,
  panelClassName,
  children,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const id = Symbol();
    const panel = panelRef.current;
    const previousFocus = document.activeElement;

    openModals.push(id);
    document.documentElement.style.overflow = "hidden";
    if (!panel?.contains(document.activeElement)) panel?.focus();

    function handleKey(e: KeyboardEvent) {
      if (openModals.at(-1) !== id || !panel) return;
      if (e.key === "Escape" && !e.defaultPrevented) {
        // Ugyanaz az Esc ne zárja be az alatta lévő ablakot is.
        e.preventDefault();
        onCloseRef.current();
      }
      if (e.key === "Tab") keepFocusInside(e, panel);
    }
    document.addEventListener("keydown", handleKey);

    return () => {
      document.removeEventListener("keydown", handleKey);
      openModals.splice(openModals.indexOf(id), 1);
      if (openModals.length === 0) document.documentElement.style.overflow = "";
      if (previousFocus instanceof HTMLElement) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  return createPortal(
    <div
      onClick={(e) => {
        e.stopPropagation();
        if (closeOnBackdrop && e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-0 z-50 flex overscroll-contain bg-black/40 ${className}`}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={`outline-none ${panelClassName}`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

function keepFocusInside(e: KeyboardEvent, panel: HTMLElement) {
  const items = panel.querySelectorAll<HTMLElement>(FOCUSABLE);
  const first = items[0];
  const last = items[items.length - 1];
  const current = document.activeElement;
  if (!first) return;

  if (e.shiftKey && (current === first || current === panel)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && current === last) {
    e.preventDefault();
    first.focus();
  }
}
