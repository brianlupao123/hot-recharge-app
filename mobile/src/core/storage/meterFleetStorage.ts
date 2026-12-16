import type { SavedMeter } from '../../domain/entities/recharge';
import { readLocal, removeLocal, updateLocal } from './localStorage';

export async function getSavedMeters(scope: string) {
  if (scope === 'signed_out') return [];
  const legacy = scope === 'preview' ? await readLocal<SavedMeter[]>('@hot_recharge_saved_meters', []) : [];
  return readLocal<SavedMeter[]>('@hot_recharge_saved_meters:' + scope, legacy);
}

export function saveSavedMeters(scope: string, meters: SavedMeter[]) {
  if (scope === 'signed_out') return Promise.reject(new Error('Sign in required to save fleet meters.'));
  return updateLocal<SavedMeter[]>('@hot_recharge_saved_meters:' + scope, [], () => meters);
}

export function purgeSavedMeters(scope: string) {
  if (scope === 'signed_out') return Promise.resolve();
  return removeLocal('@hot_recharge_saved_meters:' + scope);
}
