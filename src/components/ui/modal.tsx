"use client";

/** Okno modalne (natywny <dialog>, pułapka fokusu, Esc) i okno potwierdzenia. */
import clsx from "clsx";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button, IconButton } from "./button";

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = "md",
  dismissable = true,
  sheet = false,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  dismissable?: boolean;
  /** na telefonie: arkusz od dołu ekranu */
  sheet?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissable) onClose();
      }}
      onClick={(e) => {
        if (dismissable && e.target === ref.current) onClose();
      }}
      className={clsx(
        "bg-card text-ink border border-line p-0 backdrop:bg-black/70 max-h-[calc(100dvh-32px)]",
        sheet
          ? "mt-auto mb-0 mx-0 w-full max-w-none rounded-t-[20px] sm:m-auto sm:rounded-[20px] sm:w-[calc(100vw-24px)] pb-[env(safe-area-inset-bottom)]"
          : "m-auto rounded-[20px] w-[calc(100vw-24px)]",
        { sm: "sm:max-w-[420px]", md: "sm:max-w-[560px]", lg: "sm:max-w-[820px]" }[size],
        !sheet && { sm: "max-w-[420px]", md: "max-w-[560px]", lg: "max-w-[820px]" }[size],
      )}
    >
      {open && (
        <div className="flex flex-col max-h-[calc(100dvh-32px)]">
          <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-3">
            <h2 id={titleId} className="text-[19px] font-bold">
              {title}
            </h2>
            {dismissable && <IconButton icon="x" label="Zamknij" size={40} onClick={onClose} />}
          </div>
          <div className="px-5 pb-5 overflow-y-auto">{children}</div>
          {footer && (
            <div className="px-5 py-4 border-t border-line flex flex-wrap justify-end gap-2.5">{footer}</div>
          )}
        </div>
      )}
    </dialog>
  );
}

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel = "Potwierdź",
  cancelLabel = "Anuluj",
  danger,
  loading,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-[15px] text-ink/85 leading-relaxed">{children}</div>
    </Modal>
  );
}
