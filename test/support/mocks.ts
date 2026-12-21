import type { APIGatewayProxyEvent, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import type { Tenant } from '../../src/models/tenant';

export const SUB = 'sub-1';
export const USER_ID = '3f1e2d4c-5b6a-4789-8abc-def012345678';
export const TENANT_ID = '9a8b7c6d-5e4f-4321-8abc-0123456789ab';

/** Módulos de data/ para jest.mock: sin AWS ni red. */
export const repositoryModule = () => ({
  ...jest.requireActual('../../src/data/tenants.repository'),
  tenantsRepo: {
    findById: jest.fn(),
    findTenantIdByUser: jest.fn(),
    create: jest.fn(),
    undoCreate: jest.fn(),
    updateLogo: jest.fn(),
  },
});

export const identityModule = () => ({
  identityProvider: { setTenantId: jest.fn() },
});

export const tenant = (overrides: Partial<Tenant> = {}): Tenant => ({
  tenantId: TENANT_ID,
  name: 'Mi Tienda',
  domain: 'mi-tienda',
  logoKey: null,
  logoUrl: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

interface EventOptions {
  body?: unknown;
  rawBody?: string;
  /** null = sin contexto del authorizer. */
  authorizer?: Record<string, string> | null;
}

export const httpEvent = ({ body, rawBody, authorizer }: EventOptions = {}) =>
  ({
    httpMethod: 'GET',
    resource: '/tenants/me',
    path: '/tenants/me',
    headers: {},
    pathParameters: null,
    body: rawBody ?? (body === undefined ? null : JSON.stringify(body)),
    isBase64Encoded: false,
    requestContext:
      authorizer === null
        ? {}
        : {
            authorizer: authorizer ?? {
              principalId: SUB,
              sub: SUB,
              userId: USER_ID,
              tenantId: TENANT_ID,
            },
          },
  }) as unknown as APIGatewayProxyEvent;

/** Token de un usuario que todavía no creó su tienda. */
export const NO_TENANT = { sub: SUB, userId: USER_ID, tenantId: '' };
/** Token sin claim id (usuario aún no sincronizado). */
export const NO_USER_ID = { sub: SUB, userId: '', tenantId: '' };

export const parse = (result: APIGatewayProxyStructuredResultV2) => ({
  status: result.statusCode,
  body: JSON.parse(result.body as string),
});

export const silenceConsole = () => {
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
};
