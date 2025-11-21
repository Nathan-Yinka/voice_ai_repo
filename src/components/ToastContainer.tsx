import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toastManager } from '../utils/toast';
import './ToastContainer.css';

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'info' | 'warning' | 'error';
}

export const ToastContainer: React.FC = () => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    
    // Initialize with current toasts
    const initialToasts = toastManager.getToasts();
    setToasts(initialToasts);
    
    // Subscribe to updates
    const unsubscribe = toastManager.subscribe((newToasts) => {
      setToasts([...newToasts]);
    });

    return unsubscribe;
  }, []);

  const handleRemove = (id: string) => {
    toastManager.remove(id);
  };

  if (!mounted) {
    return null;
  }

  const content = (
    <div className="toast-container">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`toast toast-${toast.type}`}
          onClick={() => handleRemove(toast.id)}
        >
          <span className="toast-message">{toast.message}</span>
          <button className="toast-close" onClick={(e) => {
            e.stopPropagation();
            handleRemove(toast.id);
          }}>×</button>
        </div>
      ))}
    </div>
  );

  // Use portal to render at document body level
  return createPortal(content, document.body);
};

