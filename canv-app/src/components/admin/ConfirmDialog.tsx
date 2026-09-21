import { useState } from 'react';
import AdminModal from './AdminModal';

interface ConfirmDialogProps {
  isOpen: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
}

export default function ConfirmDialog({
  isOpen,
  onConfirm,
  onCancel,
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  variant = 'danger',
}: ConfirmDialogProps) {
  const [loading, setLoading] = useState(false);

  const handleConfirm = async () => {
    setLoading(true);
    try {
      await onConfirm();
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminModal isOpen={isOpen} onClose={onCancel} title={title} size="md">
      <p
        style={{
          marginBottom: 'var(--space-5)',
          color: 'var(--color-text-muted)',
          lineHeight: 1.6,
        }}
      >
        {message}
      </p>
      <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
        <button
          className={variant === 'danger' ? 'btn btn-danger' : 'btn btn-primary'}
          onClick={handleConfirm}
          disabled={loading}
        >
          {loading ? (
            <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
          ) : (
            confirmLabel
          )}
        </button>
        <button className="btn btn-outline" onClick={onCancel} disabled={loading}>
          {cancelLabel}
        </button>
      </div>
    </AdminModal>
  );
}
