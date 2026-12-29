import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export default function Modal({ open, onClose, title, wide = false, children, footer }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose?.();
    };

    // Light dismiss fallback for browsers lacking closedBy support
    let pressedOutside = false;
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const handlePointerDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('close', handleClose);
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      dialog.addEventListener('pointerdown', handlePointerDown);
      dialog.addEventListener('pointerup', handlePointerUp);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [onClose]);

  const titleId = `modal-title-${String(title || 'dialog').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  return (
    <dialog
      ref={ref}
      className={`modal-dialog${wide ? ' wide' : ''}`}
      aria-labelledby={titleId}
      closedby="any"
    >
      <div className="modal-header no-print">
        <h1 id={titleId}>{title}</h1>
        <button type="button" className="icon-btn" onClick={() => ref.current?.close()} aria-label="Dialog band karein">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="modal-body">{children}</div>
      {footer ? <div className="modal-footer no-print">{footer}</div> : null}
    </dialog>
  );
}

export function ConfirmModal({
  open,
  title = 'Confirm Karein',
  message = '',
  confirmLabel = 'Haan, Continue',
  cancelLabel = 'Cancel',
  tone = 'primary',
  onConfirm,
  onCancel
}) {
  return (
    <Modal
      open={Boolean(open)}
      onClose={() => onCancel?.()}
      title={title}
      footer={
        <>
          <button type="button" className="btn" onClick={() => onCancel?.()}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
            onClick={() => onConfirm?.()}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p style={{ margin: 0, whiteSpace: 'pre-line', lineHeight: 1.55 }}>{message}</p>
    </Modal>
  );
}
