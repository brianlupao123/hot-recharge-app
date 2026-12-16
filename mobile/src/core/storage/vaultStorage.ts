import type { StoredToken } from '../../domain/entities/recharge';
import { readLocal, removeLocal, updateLocal } from './localStorage';
import {
  decryptVaultSecret,
  destroyVaultScopeKey,
  encryptVaultSecret,
  isNativeVaultEncryptionAvailable
} from './protectedVaultCipher';

async function protectItem(item: StoredToken, scope: string): Promise<StoredToken> {
  if (scope === 'signed_out') {
    throw new Error('Cannot save Vault receipts while signed out.');
  }
  const hasNativeProtection = await isNativeVaultEncryptionAvailable();
  if (!hasNativeProtection) {
    // Web localStorage / unprotected targets must never persist raw tokens/PINs or claim hardware encryption.
    return {
      ...item,
      token: undefined,
      pin: undefined,
      pinSerial: undefined,
      storageWarning:
        item.token || item.pin
          ? 'Hardware secret storage is unavailable on this platform; sensitive token/PIN values were omitted from persistent cache and must be queried online.'
          : item.storageWarning
    };
  }

  return {
    ...item,
    token: item.token ? await encryptVaultSecret(item.token, scope) : undefined,
    pin: item.pin ? await encryptVaultSecret(item.pin, scope) : undefined,
    pinSerial: item.pinSerial ? await encryptVaultSecret(item.pinSerial, scope) : undefined
  };
}

async function unprotectItem(item: StoredToken, scope: string): Promise<StoredToken> {
  const token = await decryptVaultSecret(item.token, scope);
  const pin = await decryptVaultSecret(item.pin, scope);
  const pinSerial = await decryptVaultSecret(item.pinSerial, scope);
  return {
    ...item,
    token,
    pin,
    pinSerial
  };
}

export function vaultStorage(scope: string) {
  if (scope === 'signed_out') {
    return {
      async list(): Promise<StoredToken[]> {
        return [];
      },
      async save(): Promise<void> {
        throw new Error('Sign in required to save receipts.');
      },
      async purge(): Promise<void> {}
    };
  }

  const key = '@hot_recharge_offline_vault:' + scope;
  const legacy = scope === 'preview'
    ? readLocal<StoredToken[]>('@hot_recharge_offline_vault', []).then(items =>
        items.map(item =>
          item.syncStatus === 'QUEUED_OFFLINE'
            ? { ...item, status: 'PENDING' as const, token: undefined, pin: undefined, pinSerial: undefined }
            : item
        )
      )
    : Promise.resolve([]);

  return {
    async list(): Promise<StoredToken[]> {
      const rawRows = await readLocal<StoredToken[]>(key, await legacy);
      return Promise.all(rawRows.map(row => unprotectItem(row, scope)));
    },
    async save(item: StoredToken) {
      const sealed = await protectItem(item, scope);
      await updateLocal<StoredToken[]>(key, await legacy, rows => [
        sealed,
        ...rows.filter(
          row =>
            row.id !== sealed.id &&
            row.receiptNumber !== sealed.receiptNumber &&
            (!sealed.agentReference || row.agentReference !== sealed.agentReference)
        )
      ]);
    },
    async purge() {
      await removeLocal(key);
      await destroyVaultScopeKey(scope);
    }
  };
}
