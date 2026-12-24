import { ReactNode, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

const cn = (...inputs: any[]) => twMerge(clsx(inputs));

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  showCloseButton?: boolean;
  closeOnOverlayClick?: boolean;
  closeOnEscape?: boolean;
}

export function Modal({ isOpen, onClose, title, description, children, size = 'md', showCloseButton = true, closeOnOverlayClick = true, closeOnEscape = true }: ModalProps) {
  const handleEscape = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape' && closeOnEscape) onClose();
  }, [closeOnEscape, onClose]);

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, handleEscape]);

  if (!isOpen) return null;

  const sizes = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    full: 'max-w-4xl',
  };

  const modalContent = (
    <div className='fixed inset-0 z-50 flex items-center justify-center p-4'>
      <div className='fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity' onClick={closeOnOverlayClick ? onClose : undefined} aria-hidden='true' />
      <div className={cn('relative w-full bg-[#16213e]/80 backdrop-blur-xl border border-[#2a2a4a] rounded-2xl shadow-[0_4px_20px_rgba(0,0,0,0.4)] overflow-hidden animate-in fade-in zoom-in-95 duration-200', sizes[size])} role='dialog' aria-modal='true' aria-labelledby={title ? 'modal-title' : undefined} aria-describedby={description ? 'modal-description' : undefined}>
        {(title || showCloseButton) && (
          <div className='flex items-start justify-between p-6 border-b border-[#2a2a4a]'>
            <div>
              {title && <h2 id='modal-title' className='text-lg font-semibold text-white'>{title}</h2>}
              {description && <p id='modal-description' className='mt-1 text-sm text-[#a0a0b0]'>{description}</p>}
            </div>
            {showCloseButton && <button onClick={onClose} className='p-1.5 rounded-lg text-[#a0a0b0] hover:text-white hover:bg-white/5 transition-colors' aria-label='Close modal'><X className='w-5 h-5' /></button>}
          </div>
        )}
        <div className='p-6'>{children}</div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'primary';
  loading?: boolean;
}

export function ConfirmDialog({ isOpen, onClose, onConfirm, title, message, confirmText = 'Confirm', cancelText = 'Cancel', variant = 'primary', loading = false }: ConfirmDialogProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size='sm'>
      <p className='text-[#a0a0b0] mb-6'>{message}</p>
      <div className='flex justify-end gap-3'>
        <button onClick={onClose} disabled={loading} className='px-4 py-2 rounded-lg font-medium transition-all duration-200 bg-[#0f3460] text-white border border-[#2a2a4a] hover:border-[#e94560] hover:bg-[#16213e]'>{cancelText}</button>
        <button onClick={onConfirm} disabled={loading} className={variant === 'danger' ? 'bg-red-500/20 hover:bg-red-500/30 text-red-400 hover:text-red-300 border border-red-500/30 px-6 py-3 rounded-lg font-medium transition-all duration-200' : 'px-6 py-3 rounded-lg font-medium transition-all duration-200 bg-gradient-to-r from-[#e94560] to-[#c73659] text-white shadow-[0_0_20px_rgba(233,69,96,0.3)] hover:shadow-[0_0_30px_rgba(233,69,96,0.5)] hover:-translate-y-0.5 active:translate-y-0'}> {loading ? 'Processing...' : confirmText} </button>
      </div>
    </Modal>
  );
}
