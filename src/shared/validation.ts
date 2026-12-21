import { z } from 'zod';
import { ValidationError } from './errors';

/**
 * Validación con los mismos textos de class-validator que usaba Nest
 * (DTOs de tenants con ValidationPipe { whitelist, forbidNonWhitelisted }):
 * `errors` lista "property X should not exist" para cada campo desconocido y
 * luego un mensaje por cada regla que no se cumple.
 */

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Valida el body con el esquema; lanza ValidationError (400) con los mensajes de Nest. */
export const parseBody = <T extends z.ZodType>(schema: T, body: unknown): z.output<T> => {
  const result = schema.safeParse(isPlainObject(body) ? body : {});
  if (result.success) {
    return result.data;
  }
  const unknownKeys = result.error.issues.flatMap((issue) =>
    issue.code === 'unrecognized_keys'
      ? issue.keys.map((key) => `property ${key} should not exist`)
      : [],
  );
  const rules = result.error.issues
    .filter((issue) => issue.code !== 'unrecognized_keys')
    .map((issue) => issue.message);
  throw new ValidationError([...unknownKeys, ...rules]);
};

const DOMAIN_PATTERN = /^[a-z0-9-]+$/;

/** Igual que el @Transform de CreateTenantDto: sin tildes, minúsculas, solo [a-z0-9-]. */
export const normalizeDomain = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]/g, '');

/** domain: @Transform(normalizeDomain) @IsString() @IsNotEmpty() @Matches(/^[a-z0-9-]+$/). */
export const domainField = z
  .string({ error: 'domain must be a string' })
  .transform(normalizeDomain)
  .pipe(
    z
      .string()
      .min(1, { error: 'domain should not be empty' })
      .max(255, { error: 'domain must be shorter than or equal to 255 characters' })
      .regex(DOMAIN_PATTERN, {
        error: 'domain solo puede contener letras minúsculas, números y guiones',
      }),
  );
