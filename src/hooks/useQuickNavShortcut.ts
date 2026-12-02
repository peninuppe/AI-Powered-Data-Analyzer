import { useEffect } from 'react';
import { isQuickNavToggleEvent } from './quickNavUtils';

interface UseQuickNavShortcutOptions {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
}

/**
 * Global keyboard shortcut hook listening for Ctrl+K / Cmd+K to toggle quick
 * workspace navigation, and Escape to dismiss it when open.
 */
export function useQuickNavShortcut({ isOpen, onToggle, onClose }: UseQuickNavShortcutOptions): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isQuickNavToggleEvent(event)) {
        event.preventDefault();
        onToggle();
        return;
      }

      if (isOpen && event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onToggle, onClose]);
}
