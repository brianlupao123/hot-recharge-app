import type { StoredToken } from '../../domain/entities/recharge';
import { readLocal, updateLocal } from './localStorage';

export function vaultStorage(scope: string) {
  const key = '@hot_recharge_offline_vault:' + scope;
  const legacy = scope === 'preview' ? readLocal<StoredToken[]>('@hot_recharge_offline_vault', []).then(items =>
    items.map(item => item.syncStatus === 'QUEUED_OFFLINE'
      ? { ...item, status: 'PENDING' as const, token: undefined, pin: undefined, pinSerial: undefined }
      : item)) : Promise.resolve([]);
  return {
    async list() { return readLocal<StoredToken[]>(key, await legacy); },
    async save(item: StoredToken) {
      await updateLocal<StoredToken[]>(key, await legacy, rows => [
        item, ...rows.filter(row => row.id !== item.id && row.receiptNumber !== item.receiptNumber
          && (!item.agentReference || row.agentReference !== item.agentReference))
      ]);
    }
  };
}
