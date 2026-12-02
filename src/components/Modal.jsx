import { useEffect, useRef } from "react";
import { X } from "@phosphor-icons/react";

export default function Modal({
  title,
  closeLabel,
  onClose,
  children,
  className = "",
  dismissible = true,
}) {
  const dialogRef = useRef(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    dialog.querySelector("#modal-title")?.focus({ preventScroll: true });
    dialog.scrollTop = 0;
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={dialogRef}
      className={`modal ${className}`}
      aria-labelledby="modal-title"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !dismissible) event.preventDefault();
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose();
      }}
      onClose={(event) => {
        // Browsers can close a dialog without a cancellable event, such as on a
        // second Escape or Android Back. Never leave the form locked behind it.
        if (event.target !== event.currentTarget || event.currentTarget.open)
          return;
        if (dismissible) onClose();
        else event.currentTarget.showModal();
      }}
      onClick={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal-content">
        <div className="modal-header">
          <h2 id="modal-title" tabIndex={-1}>
            {title}
          </h2>
          {dismissible && (
            <button
              type="button"
              className="icon-button"
              onClick={onClose}
              aria-label={closeLabel}
            >
              <X size={20} />
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}
