import React from 'react';
import { X, Lock } from 'lucide-react';

export interface PermissionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  message: string;
  onRetry?: () => void;
}

const PermissionDialog: React.FC<PermissionDialogProps> = ({
  isOpen,
  onClose,
  title,
  message,
  onRetry,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-card border border-border rounded-2xl max-w-md w-full p-6 shadow-2xl relative animate-in zoom-in-95 duration-200">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-muted-foreground hover:text-foreground transition-colors"
        >
          <X size={20} />
        </button>

        <div className="flex flex-col gap-4">
          <h3 className="text-xl font-bold text-foreground">{title || 'Permission Required'}</h3>

          <div className="text-muted-foreground text-sm leading-relaxed space-y-4">
            <p>{message}</p>

            <div className="bg-muted/40 p-4 rounded-xl border border-border/60 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-warning font-semibold mb-1">
                <Lock size={16} /> <span>How to enable:</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Click the <strong>Lock icon 🔒</strong> in your browser&apos;s address bar (top left),
                then find <strong>Camera/Microphone</strong> and select <strong>&quot;Allow&quot;</strong> or
                toggle the switch on.
              </p>
            </div>
          </div>

          <div className="flex gap-3 mt-4 pt-4 border-t border-border/60">
            <button
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition-all border border-transparent hover:border-border"
            >
              Continue not allowing
            </button>
            {onRetry && (
              <button
                onClick={() => {
                  onClose();
                  onRetry();
                }}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-primary text-primary-foreground hover:opacity-90 transition-all shadow-lg shadow-primary/20"
              >
                Allow this time
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PermissionDialog;
