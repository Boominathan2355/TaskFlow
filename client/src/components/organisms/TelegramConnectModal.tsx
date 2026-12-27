import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { AxiosError } from 'axios';
import {
  X,
  Send,
  CheckCircle2,
  ExternalLink,
  Loader2,
  AlertCircle,
  Unlink,
  RefreshCw,
} from 'lucide-react';
import Button from '../atoms/Button';
import { telegramAPI, TelegramBotInfo } from '../../services';
import { useSocket } from '../../contexts/SocketContext';

export interface TelegramConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const TelegramConnectModal: React.FC<TelegramConnectModalProps> = ({ isOpen, onClose }) => {
  const [configured, setConfigured] = useState(true);
  const [connected, setConnected] = useState(false);
  const [connectedAt, setConnectedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [connectData, setConnectData] = useState<{
    url: string;
    bot: TelegramBotInfo;
    expiresAt: string;
  } | null>(null);
  const [manualChatId, setManualChatId] = useState('');
  const [error, setError] = useState('');
  const socket = useSocket();

  const fetchStatus = useCallback(async (): Promise<void> => {
    try {
      setLoading(true);
      setError('');
      const { data } = await telegramAPI.getStatus();
      setConfigured(data.configured);
      setConnected(data.connected);
      setConnectedAt(data.connectedAt);
      if (data.connected) {
        setConnectData(null);
      }
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: string }>;
      setError(axiosErr.response?.data?.error || 'Failed to load Telegram status');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      void fetchStatus();
    }
  }, [isOpen, fetchStatus]);

  useEffect(() => {
    if (!socket || !isOpen) return;

    const handleConnected = (): void => {
      void fetchStatus();
    };

    socket.on('telegram_connected', handleConnected);
    return () => {
      socket.off('telegram_connected', handleConnected);
    };
  }, [socket, isOpen, fetchStatus]);

  useEffect(() => {
    if (!isOpen || !connectData || connected) return;

    const interval = setInterval(() => {
      void telegramAPI
        .getStatus()
        .then(({ data }) => {
          if (data.connected) {
            setConnected(true);
            setConnectedAt(data.connectedAt);
            setConnectData(null);
          }
        })
        .catch(() => {});
    }, 3000);

    return () => clearInterval(interval);
  }, [isOpen, connectData, connected]);

  const handleConnect = async (): Promise<void> => {
    try {
      setActionLoading(true);
      setError('');
      const { data } = await telegramAPI.connect();
      setConnectData(data);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: string }>;
      setError(axiosErr.response?.data?.error || 'Could not generate Telegram connection link');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDisconnect = async (): Promise<void> => {
    try {
      setActionLoading(true);
      setError('');
      await telegramAPI.disconnect();
      setConnected(false);
      setConnectedAt(null);
      setConnectData(null);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: string }>;
      setError(axiosErr.response?.data?.error || 'Failed to disconnect Telegram');
    } finally {
      setActionLoading(false);
    }
  };

  const handleManualLink = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const parsed = Number(manualChatId.trim());
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setError('Please enter a valid numeric Telegram Chat ID');
      return;
    }
    try {
      setActionLoading(true);
      setError('');
      const { data } = await telegramAPI.linkChat(parsed);
      setConnected(data.connected);
      setConnectedAt(data.connectedAt);
      setManualChatId('');
      setConnectData(null);
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: string }>;
      setError(axiosErr.response?.data?.error || 'Failed to link Chat ID');
    } finally {
      setActionLoading(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 animate-in fade-in duration-200">
      <div className="bg-card w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-border flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border bg-muted/10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Send className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight">Telegram Integration</h2>
              <p className="text-xs text-muted-foreground">Receive task alerts &amp; approvals</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} className="h-8 w-8">
            <X className="w-5 h-5" />
          </Button>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="bg-destructive/10 text-destructive text-xs p-3 rounded-lg flex items-center gap-2 border border-destructive/20">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center py-8 gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <p className="text-xs text-muted-foreground">Checking Telegram status...</p>
            </div>
          ) : !configured ? (
            <div className="bg-muted/30 border border-border rounded-xl p-4 text-xs text-muted-foreground leading-relaxed">
              Telegram bot integration is not configured on this server yet. Set{' '}
              <code className="font-mono text-foreground">TELEGRAM_BOT_SERVER_URL</code> and{' '}
              <code className="font-mono text-foreground">TELEGRAM_BACKEND_SECRET</code> in your
              backend environment.
            </div>
          ) : connected ? (
            <div className="space-y-4">
              <div className="bg-success/10 border border-success/20 rounded-xl p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-success shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-foreground">Telegram Connected</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    You will receive task assignment, mention, and approval notifications in
                    Telegram.
                  </p>
                  {connectedAt && (
                    <p className="text-[11px] text-muted-foreground mt-2">
                      Connected on {new Date(connectedAt).toLocaleDateString()}
                    </p>
                  )}
                </div>
              </div>

              <Button
                variant="outline"
                onClick={() => void handleDisconnect()}
                disabled={actionLoading}
                className="w-full text-destructive border-destructive/30 hover:bg-destructive/10"
              >
                <Unlink className="w-4 h-4 mr-2" />
                {actionLoading ? 'Disconnecting...' : 'Disconnect Telegram'}
              </Button>
            </div>
          ) : connectData ? (
            <div className="space-y-4">
              <div className="bg-muted/30 border border-border rounded-xl p-4 space-y-2">
                <p className="text-xs font-semibold text-foreground">
                  Bot: {connectData.bot.name} (@{connectData.bot.username})
                </p>
                <p className="text-xs text-muted-foreground">
                  Open the link below in Telegram and tap <strong>Accept</strong>. The link expires
                  in 10 minutes.
                </p>
              </div>

              <a
                href={connectData.url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-10 bg-primary text-primary-foreground rounded-lg font-medium text-sm flex items-center justify-center gap-2 hover:bg-primary/90 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                Open in Telegram
              </a>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => void fetchStatus()}
                  className="flex-1 text-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-2" />
                  Refresh Status
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => setConnectData(null)}
                  className="text-xs"
                >
                  Back
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground leading-relaxed">
                Link your Telegram account to receive real-time task notifications and respond to
                approvals directly from Telegram.
              </p>
              <Button
                onClick={() => void handleConnect()}
                disabled={actionLoading}
                className="w-full"
              >
                {actionLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Generating link...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 mr-2" />
                    Connect Telegram
                  </>
                )}
              </Button>

              <form onSubmit={(e) => void handleManualLink(e)} className="pt-3 border-t border-border space-y-2">
                <label className="block text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Or link with Chat ID (for local testing)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={manualChatId}
                    onChange={(e) => setManualChatId(e.target.value)}
                    placeholder="e.g. 987654321"
                    className="flex-1 h-9 rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  />
                  <Button type="submit" variant="outline" size="sm" disabled={actionLoading || !manualChatId.trim()}>
                    Link
                  </Button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default TelegramConnectModal;
