/**
 * Simple toast notification utility
 */

type ToastType = 'success' | 'info' | 'warning' | 'error';

interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

class ToastManager {
  private toasts: Toast[] = [];
  private listeners: Set<(toasts: Toast[]) => void> = new Set();
  private toastIdCounter = 0;

  show(message: string, type: ToastType = 'info', duration: number = 3000) {
    const id = `toast-${this.toastIdCounter++}`;
    const toast: Toast = { id, message, type };
    
    this.toasts = [...this.toasts, toast];
    this.notifyListeners();

    // Auto-remove after duration
    if (duration > 0) {
      setTimeout(() => {
        this.remove(id);
      }, duration);
    }

    return id;
  }

  remove(id: string) {
    this.toasts = this.toasts.filter(t => t.id !== id);
    this.notifyListeners();
  }

  clear() {
    this.toasts = [];
    this.notifyListeners();
  }

  subscribe(listener: (toasts: Toast[]) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners() {
    this.listeners.forEach(listener => listener([...this.toasts]));
  }

  getToasts(): Toast[] {
    return [...this.toasts];
  }
}

export const toastManager = new ToastManager();

// Convenience functions
export const toast = {
  success: (message: string, duration?: number) => toastManager.show(message, 'success', duration),
  info: (message: string, duration?: number) => toastManager.show(message, 'info', duration),
  warning: (message: string, duration?: number) => toastManager.show(message, 'warning', duration),
  error: (message: string, duration?: number) => toastManager.show(message, 'error', duration),
};

