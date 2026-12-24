import { useState, useEffect, FormEvent } from 'react';
import { UserPlus, ShieldCheck, Loader2 } from 'lucide-react';
import { Modal } from './Modal';
import { Input } from './Input';
import { Button } from './Button';
import { useAuth } from '../hooks/useAuth';
import { useToast } from './Toast';
import { useI18n } from '../i18n';
import { isValidUsername } from '../utils/auth';

export function openAddOfflineModal(): void {
  window.dispatchEvent(new CustomEvent('bust-open-add-offline'));
}

export function openAddElyModal(): void {
  window.dispatchEvent(new CustomEvent('bust-open-add-ely'));
}

export function AccountModals() {
  const { addOfflineProfile, addElyByProfile } = useAuth();
  const { toast } = useToast();
  const { t } = useI18n();

  const [offlineOpen, setOfflineOpen] = useState(false);
  const [elyOpen, setElyOpen] = useState(false);

  const [offlineName, setOfflineName] = useState('');
  const [offlineError, setOfflineError] = useState('');

  const [elyUser, setElyUser] = useState('');
  const [elyPass, setElyPass] = useState('');
  const [elyTotp, setElyTotp] = useState('');
  const [needTotp, setNeedTotp] = useState(false);
  const [elyError, setElyError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onOffline = () => {
      setOfflineError('');
      setOfflineOpen(true);
    };
    const onEly = () => {
      setElyError('');
      setNeedTotp(false);
      setElyTotp('');
      setElyOpen(true);
    };
    window.addEventListener('bust-open-add-offline', onOffline);
    window.addEventListener('bust-open-add-ely', onEly);
    return () => {
      window.removeEventListener('bust-open-add-offline', onOffline);
      window.removeEventListener('bust-open-add-ely', onEly);
    };
  }, []);

  const submitOffline = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidUsername(offlineName)) {
      setOfflineError(t('accounts.invalidUsername'));
      return;
    }
    setBusy(true);
    try {
      await addOfflineProfile(offlineName);
      toast(t('accounts.added'), 'success');
      setOfflineOpen(false);
      setOfflineName('');
    } finally {
      setBusy(false);
    }
  };

  const submitEly = async (e: FormEvent) => {
    e.preventDefault();
    if (!elyUser.trim() || !elyPass) return;
    setBusy(true);
    setElyError('');
    try {
      await addElyByProfile(elyUser, elyPass, needTotp ? elyTotp : undefined);
      toast(t('accounts.added'), 'success');
      setElyOpen(false);
      setElyUser('');
      setElyPass('');
      setElyTotp('');
      setNeedTotp(false);
    } catch (err: any) {
      if (err?.code === 'ELY_2FA') {
        setNeedTotp(true);
        setElyError('');
      } else {
        setElyError(err?.message || t('common.error'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Modal isOpen={offlineOpen} onClose={() => setOfflineOpen(false)} title={t('accounts.addOfflineTitle')} size="sm">
        <form onSubmit={submitOffline} className="space-y-4">
          <p className="text-sm text-[#a0a0b0]">{t('accounts.addOfflineHint')}</p>
          <Input
            label={t('accounts.username')}
            value={offlineName}
            onChange={(e) => {
              setOfflineName(e.target.value);
              setOfflineError('');
            }}
            placeholder="Steve"
            error={offlineError || undefined}
            autoFocus
            maxLength={16}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setOfflineOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={busy} disabled={!offlineName.trim()}>
              <UserPlus className="w-4 h-4 mr-1.5" />
              {t('accounts.addAccount')}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={elyOpen} onClose={() => setElyOpen(false)} title={t('accounts.addElyTitle')} size="sm">
        <form onSubmit={submitEly} className="space-y-4">
          <p className="text-sm text-[#a0a0b0]">{needTotp ? t('accounts.totpHint') : t('accounts.addElyHint')}</p>
          <Input
            label={t('accounts.email')}
            value={elyUser}
            onChange={(e) => setElyUser(e.target.value)}
            placeholder="player@example.com"
            autoFocus
            autoComplete="username"
          />
          <Input
            label={t('accounts.password')}
            type="password"
            value={elyPass}
            onChange={(e) => setElyPass(e.target.value)}
            placeholder="••••••••"
            autoComplete="current-password"
          />
          {needTotp && (
            <Input
              label={t('accounts.totp')}
              value={elyTotp}
              onChange={(e) => setElyTotp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              inputMode="numeric"
              autoFocus
            />
          )}
          {elyError && (
            <p className="text-sm text-[#f87171] bg-[#f87171]/10 border border-[#f87171]/30 rounded-lg px-3 py-2">
              {elyError}
            </p>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setElyOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={busy} disabled={!elyUser.trim() || !elyPass || (needTotp && elyTotp.length < 6)}>
              {busy ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <ShieldCheck className="w-4 h-4 mr-1.5" />}
              {busy ? t('accounts.signingIn') : t('accounts.signIn')}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}