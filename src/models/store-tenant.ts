/** Lo que la tienda pública (/store) necesita saber de una tienda. */
export interface StoreTenant {
  tenantId: string;
  name: string;
  logoUrl: string | null;
}
