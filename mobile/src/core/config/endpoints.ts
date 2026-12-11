export function normalizeServerRoot(value: string) {
  return value.trim().replace(/\/+$/, '').replace(/\/api\/(?:v3|auth)$/i, '').replace(/\/+$/, '');
}

export const SERVER_ROOT_URL = normalizeServerRoot(process.env.EXPO_PUBLIC_API_URL || 'http://localhost:5000');
export const API_V3_BASE_URL = SERVER_ROOT_URL + '/api/v3';
export const AUTH_BASE_URL = SERVER_ROOT_URL + '/api/auth';
