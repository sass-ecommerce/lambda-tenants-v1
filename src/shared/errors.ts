import { ApiError } from './api-error';

// Códigos 10 y 15–19: los mismos que
// backend-chapa-tu-venta/src/tenants/exceptions/tenant.exceptions.ts.
// 21 es nuevo (Nest permitía varias tiendas por usuario).

export class TenantNotFoundError extends ApiError {
  constructor(id: string) {
    super(10, `Tenant '${id}' not found`, null, 404);
  }
}

export class DomainAlreadyExistsError extends ApiError {
  constructor(domain: string) {
    super(15, `Domain '${domain}' is already in use`, null, 409);
  }
}

/** Nest pasa el id del usuario aunque el mensaje diga "Cognito ID"; se conserva el texto. */
export class TenantOwnerNotFoundError extends ApiError {
  constructor(userId: string) {
    super(16, `User with Cognito ID '${userId}' not found`, null, 404);
  }
}

export class InvalidLogoKeyError extends ApiError {
  constructor(key: string) {
    super(18, `Logo key '${key}' does not belong to this tenant`, null, 400);
  }
}

export class TenantNotAssignedError extends ApiError {
  constructor() {
    super(19, 'The current user has no tenant assigned', null, 403);
  }
}

export class UserAlreadyHasTenantError extends ApiError {
  constructor() {
    super(21, 'The current user already has a tenant', null, 409);
  }
}

/** Equivale al UnauthorizedException del CognitoJwtGuard de Nest. */
export class UnauthorizedError extends ApiError {
  constructor() {
    super(401, 'Invalid or expired token', null, 401);
  }
}

/** Equivale a la respuesta del ValidationPipe de Nest. */
export class ValidationError extends ApiError {
  constructor(messages: string[]) {
    super(400, 'Validation failed', messages, 400);
  }
}

export class InvalidJsonBodyError extends ApiError {
  constructor() {
    super(400, 'Invalid JSON body', null, 400);
  }
}
