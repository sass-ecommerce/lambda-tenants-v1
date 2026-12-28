# lambda-tenants-v1

Módulo `tenants` de Chapa Tu Venta en Lambdas + DynamoDB. Reemplaza `/api/tenants` del backend Nest con el mismo contrato (salvo `by-domain`, público, que está en `lambda-users-products-v1`).

| Ruta | Lambda |
| --- | --- |
| `GET /tenants/me` | `ctv-lambda-get-my-tenant-<env>-01` |
| `PATCH /tenants/me` | `ctv-lambda-update-my-tenant-<env>-01` |
| `GET /tenants/onboarding` | `ctv-lambda-get-onboarding-<env>-01` |
| `POST /tenants` | `ctv-lambda-create-tenant-<env>-01` |
| `GET /store/tenants/by-domain` (pública) | `ctv-lambda-get-store-tenant-<env>-01` |
| stream de `ctv-tbl-tenants-write-<env>` | `ctv-lambda-stream-tenants-<env>-01` |

Todas las rutas requieren `Authorization: Bearer <accessToken>` de Cognito, validado por `lambda-authorizer-v1`.

## Desarrollo

```bash
npm ci
npm test
# Local (puerto 3010): exportar COGNITO_USER_POOL_ID, COGNITO_CLIENT_ID y CLOUDFRONT_DOMAIN (ver config/dev.yml).
npm run dev
```

## Despliegue

Terraform desde GitHub Actions: `develop` → dev, `staging` → staging, `main` → prod. Requiere `ctv-infraestructura-aws`, `lambda-authorizer-v1` y `lambda-users-products-v1` (consumidor de eventos) desplegados antes. La URL del API queda en el output `api_tenants_base_url`.

Carga inicial desde Postgres, después del primer despliegue: `npm run backfill -- --stage dev` (simula) y luego con `--apply`.
