import { z } from 'zod';

/** UpdateTenantDto: logoKey opcional y nullable (null quita el logo). */
export const updateMyTenantSchema = z.strictObject({
  logoKey: z
    .string({ error: 'logoKey must be a string' })
    .max(500, { error: 'logoKey must be shorter than or equal to 500 characters' })
    .nullable()
    .optional(),
});
