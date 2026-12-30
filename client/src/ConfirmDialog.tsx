import { useState } from "react";
import { Modal } from "./Modal";

type Props = {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
};

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: Props) {
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      label={title}
      onClose={onCancel}
      className="items-center justify-center p-4"
      panelClassName="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
    >
      <h2 className="text-lg font-semibold text-stone-800">{title}</h2>
      <p className="mt-2 text-stone-600">{message}</p>

      <div className="mt-6 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg px-4 py-2 text-stone-600 hover:bg-stone-100"
        >
          Mégse
        </button>
        <button
          type="button"
          onClick={confirm}
          disabled={busy}
          className="rounded-lg bg-red-600 px-4 py-2 text-white hover:bg-red-700 disabled:opacity-50"
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
