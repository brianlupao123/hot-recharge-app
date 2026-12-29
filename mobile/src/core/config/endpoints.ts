export function normalizeServerRoot(value: string) {
  return value.trim().replace(/\/+$/, '').replace(/\/api\/(?:v3|auth)$/i, '').replace(/\/+$/, '');
}

export const productionBuild = process.env.EXPO_PUBLIC_APP_ENV === 'production';
export const SERVER_ROOT_URL = normalizeServerRoot(process.env.EXPO_PUBLIC_API_URL || 'http://localhost:5000');
export const isolatedPreview = SERVER_ROOT_URL === 'https://preview-gateway.invalid';
if (productionBuild) {
  const origin = new URL(SERVER_ROOT_URL);
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.search || origin.hash) {
    throw new Error('A verified HTTPS gateway is required for the release build.');
  }
}
export const API_V3_BASE_URL = SERVER_ROOT_URL + '/api/v3';
export const AUTH_BASE_URL = SERVER_ROOT_URL + '/api/auth';
