/** Igual que el @Transform de CreateTenantDto: sin tildes, minúsculas, solo [a-z0-9-]. */
export const normalizeDomain = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]/g, '');
