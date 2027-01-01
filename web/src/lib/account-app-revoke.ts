export interface AccountApplication {
  client_id: string;
  device_id: string;
  device_name: string;
  revoked: boolean;
  device_revoked: boolean;
}

/** Accept only server-confirmed targets, once per client/device. */
export function activeAccountApplications(rows: unknown): AccountApplication[] {
  if (!Array.isArray(rows) || rows.length > 1000) throw new Error('INVALID_RESPONSE');
  const result: AccountApplication[] = [];
  const seen = new Set<string>();
  for (const value of rows) {
    if (!value || typeof value !== 'object' || typeof value.client_id !== 'string' || !/^https:\/\/[^?#\s]{1,512}$/.test(value.client_id) ||
      typeof value.device_id !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value.device_id) ||
      typeof value.device_name !== 'string' || value.device_name.length > 160 || typeof value.revoked !== 'boolean' || typeof value.device_revoked !== 'boolean')
      throw new Error('INVALID_RESPONSE');
    const key = JSON.stringify([value.client_id, value.device_id]);
    if (!value.revoked && !value.device_revoked && !seen.has(key)) { seen.add(key); result.push(value); }
  }
  return result;
}
