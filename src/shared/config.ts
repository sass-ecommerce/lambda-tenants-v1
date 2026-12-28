const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

/** Acepta el dominio con o sin esquema: "xxx.cloudfront.net" o "https://xxx.cloudfront.net/". */
const toBaseUrl = (domain: string): string =>
  (/^https?:\/\//i.test(domain) ? domain : `https://${domain}`).replace(/\/+$/, '');

/**
 * Variables de entorno. Cada función recibe solo las que usa (Terraform), por
 * eso se leen al acceder y no al importar el módulo.
 */
export const config = {
  region: process.env.REGION ?? process.env.AWS_REGION ?? 'us-east-1',
  /** ctv-tbl-tenants-write-<env>. */
  get tenantsTable(): string {
    return requireEnv('DYNAMODB_TABLE_TENANTS_WRITE');
  },
  /** ctv-tbl-tenants-read-<env> (la llena lambda-event-rule-v1; solo lectura, para /store). */
  get tenantsReadTable(): string {
    return requireEnv('DYNAMODB_TABLE_TENANTS_READ');
  },
  /** ctv-tbl-users-write-<env>: create-tenant comprueba que el dueño exista. */
  get usersTable(): string {
    return requireEnv('DYNAMODB_TABLE_USERS_WRITE');
  },
  /** User pool: custom:tenantId (y validación del token en local). */
  get cognitoUserPoolId(): string {
    return requireEnv('COGNITO_USER_POOL_ID');
  },
  /** Solo en local (serverless-offline): en AWS el token lo valida lambda-authorizer-v1. */
  get cognitoClientId(): string {
    return requireEnv('COGNITO_CLIENT_ID');
  },
  /** CDN de los archivos subidos (logoUrl). */
  get cloudfrontBaseUrl(): string {
    return toBaseUrl(requireEnv('CLOUDFRONT_DOMAIN'));
  },
  /** Bus de EventBridge (stream-tenants). */
  get eventBusArn(): string {
    return requireEnv('EVENT_BUS_ARN');
  },
};
