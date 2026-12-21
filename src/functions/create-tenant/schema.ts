import { z } from 'zod';
import { domainField } from '../../shared/validation';

/** CreateTenantDto: name @IsString @IsNotEmpty; domain normalizado (ver domainField). */
export const createTenantSchema = z.strictObject({
  name: z
    .string({ error: 'name must be a string' })
    .trim()
    .min(1, { error: 'name should not be empty' })
    .max(255, { error: 'name must be shorter than or equal to 255 characters' }),
  domain: domainField,
});
