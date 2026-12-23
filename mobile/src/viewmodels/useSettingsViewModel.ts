import { useCallback, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useConnectivity } from './useConnectivity';
import { useOutboxCount } from './useOutboxCount';
import { NEUTRAL, type StatusTone } from '../copy/plainWords';

export interface ConnectionStatus {
  label: string;
  tone: StatusTone;
}

/** Settings: appearance lives in the theme context; this model owns account details, connection status and sign out. */
export function useSettingsViewModel() {
  const { user, logout } = useAuth();
  const connectivity = useConnectivity();
  const pendingOrders = useOutboxCount();
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [qrVisible, setQrVisible] = useState(false);

  const connection: ConnectionStatus =
    connectivity.state === 'online' || connectivity.state === 'checking'
      ? { label: 'Online', tone: 'success' }
      : connectivity.state === 'offline'
        ? { label: 'Offline', tone: 'danger' }
        : { label: 'Slow right now', tone: 'warning' };

  const account = {
    name: user?.fullName || user?.name || NEUTRAL,
    phone: user?.phoneNumber || user?.phone || NEUTRAL,
    institution: user?.institution || '',
    role: user?.accountType || user?.role || NEUTRAL,
    email: user?.email || ''
  };

  const requestSignOut = useCallback(() => setConfirmingSignOut(true), []);
  const cancelSignOut = useCallback(() => setConfirmingSignOut(false), []);
  const confirmSignOut = useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
      setConfirmingSignOut(false);
    }
  }, [logout, signingOut]);

  return {
    account,
    connection,
    pendingOrders,
    confirmingSignOut,
    signingOut,
    requestSignOut,
    cancelSignOut,
    confirmSignOut,
    qrVisible,
    openQr: () => setQrVisible(true),
    closeQr: () => setQrVisible(false)
  };
}
