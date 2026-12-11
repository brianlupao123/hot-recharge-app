import type { SavedMeter } from '../../domain/entities/recharge';
import { readLocal, updateLocal } from './localStorage';

export async function getSavedMeters(scope: string) {
  const legacy = scope === 'preview' ? await readLocal<SavedMeter[]>('@hot_recharge_saved_meters', []) : [];
  return readLocal<SavedMeter[]>('@hot_recharge_saved_meters:' + scope, legacy);
}

export function saveSavedMeters(scope: string, meters: SavedMeter[]) {
  return updateLocal<SavedMeter[]>('@hot_recharge_saved_meters:' + scope, [], () => meters);
}
