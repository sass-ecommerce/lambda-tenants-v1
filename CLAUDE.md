# CLAUDE.md

Guía para Claude Code (claude.ai/code) al trabajar en este repositorio.

## Qué es

Migración a serverless del módulo `tenants` de `backend-chapa-tu-venta` (Nest), con escritura en **DynamoDB** (sin espejo en Postgres). Sigue `../LAMBDA-ARCHITECTURE.md`: **una Lambda por endpoint** con hexagonal ligera. Mismo contrato que `/api/tenants`:

| Función (`src/functions/`) | Ruta | Respuesta |
| --- | --- | --- |
| `get-my-tenant` | `GET /tenants/me` | 200, `{ id, name, domain, logoUrl }` |
| `update-my-tenant` | `PATCH /tenants/me` | 200, igual; body `{ logoKey?: string \| null }` |
| `get-onboarding` | `GET /tenants/onboarding` | 200, `{ createTenant: { completed, tenant } }` |
| `create-tenant` | `POST /tenants` | 201, `{ tenantId, name }`; body `{ name, domain }` |
| `get-store-tenant` | `GET /store/tenants/by-domain` (pública) | 200, `{ tenantId, name, logoUrl }`; query `domain` |
| `stream-tenants` | stream de la tabla | publica `tenant.created`, `tenant.updated`, `tenant.deleted` |

Errores de negocio (los de Nest): 10 tienda no encontrada (404), 15 dominio en uso (409), 16 usuario no encontrado (404), 18 logo de otra tienda (400), 19 usuario sin tienda (403). Nuevo: 21 el usuario ya tiene tienda (409), porque el modelo admite **una tienda por usuario**.

**Tienda pública** (`*store*`, la usa customer-web): sin token, así que nunca debe exponer datos internos. `get-store-tenant` se llama en cada visita. Lee `ctv-tbl-tenants-read-<env>`, que llena `event-rule-tenants` (`lambda-event-rule-v1`); el ítem guardado está en `test/data/store-tenants.reader.test.ts`, igual que en el contrato de ese repo. La ruta y su permiso de invocación están en `ctv-infrastructure-api-01`, no aquí.

## Estructura

```
src/
├── functions/<verbo>-<recurso>/   1 carpeta = 1 Lambda (index.ts → export { handler }, handler.ts, schema.ts)
├── data/
│   ├── tenants.table.ts           formato de la tabla
│   ├── tenants.repository.ts      interface TenantsRepository + DynamoDB (tenantsRepo)
│   ├── cognito.tenants.ts         custom:tenantId (identityProvider)
│   └── tenant-events.publisher.ts EventBridge (source ctv.tenants)
├── models/                        tipos sin lógica (tenant, tenant-event)
└── shared/                        config, respuestas/errores HTTP, auth, validación
```

- Una función no importa de otra; lo que usan 2 o más va a `shared/`.
- Las funciones no usan el SDK de AWS: todo pasa por `data/`.

## Diseño

- **Tabla** `ctv-tbl-tenants-write-<env>` (`pk` + `sk`):
  - `TENANT#<tenantId>` / `PROFILE`: la tienda (`deletedAt` solo si está borrada).
  - `DOMAIN#<domain>` / `DOMAIN`: reserva del dominio → `tenantId` (único en todo el sistema).
  - `TENANT#<tenantId>` / `MEMBER#<userId>`: usuario de la tienda y su rol (`ADMINISTRADOR` para el dueño).
  - `USER#<userId>` / `TENANT`: la tienda del usuario (máximo una).
- **POST /tenants**: una transacción escribe los 4 ítems y comprueba que el usuario exista activo en `ctv-tbl-users-write-<env>` (formato de `lambda-users-v1`). Luego pone `custom:tenantId` en Cognito (el trigger pre-token lo copia al claim `tenantId`; la app debe refrescar el token). Si Cognito falla, se deshace: la tienda queda **marcada** con `deletedAt` (no se elimina) y se liberan dominio, miembro y usuario; así el stream publica `tenant.deleted` con un `updatedAt` posterior al alta.
- **PATCH /tenants/me**: la `logoKey` debe empezar con `<tenantId>/stores/` (la sube `lambda-storage-v1`); `logoUrl` = CloudFront + key. Sin `logoKey` solo cambia `updatedAt`, como Nest.
- **Onboarding** se consulta en la tabla (`USER#<userId>/TENANT`), no en el token: justo después de crear la tienda el token todavía no trae `tenantId`.
- **Eventos**: `stream-tenants` lee solo los ítems `PROFILE` (filtro del event source mapping) y publica la tienda completa `{ tenantId, domain, name, logoUrl, createdAt, updatedAt }`. Lo consume `event-rule-tenants` (lambda-event-rule-v1), que guarda la fila del dominio si el `updatedAt` es más nuevo. No cambiar el contrato sin actualizar el consumidor.
- **Auth**: `shared/authenticated-user.ts` lee `{ sub, userId, tenantId }` del authorizer; solo en local (`IS_OFFLINE`) valida el token con `local-token.verifier.ts`.

## Comandos

`npm run typecheck`, `npm run lint`, `npm test`, `npm run build` (a `.build/<función>/`) y `npm run package` (`<función>.zip`). `npm run dev`: serverless-offline en el puerto 3010 contra las tablas y el user pool de dev.

`npm run backfill -- --stage dev [--apply]`: carga inicial Postgres → tabla (mismos UUID; tiendas borradas solo con su PROFILE; miembros activos de tiendas activas; falla si un usuario tiene más de una tienda). No pisa ítems existentes. Ejecutarla **después** del primer despliegue: el stream empieza en `LATEST` y cada alta llena la tabla de lectura.

Tests: uno por función en `test/functions/<función>/` con `tenantsRepo` e `identityProvider` reemplazados por mocks (`test/support/mocks.ts`). `test/data/` es el único que mira el formato de DynamoDB.

## Infraestructura

- **Una carpeta por Lambda** en `terraform/<función>/`, con el módulo compartido `sass-ecommerce/ctv-infraestructura-aws/modules/lambda` (en CI el workflow reescribe el `source` a la rama del ambiente). `terraform/main.tf` las instancia.
- Nombres: `ctv-lambda-<función>-<env>-01`. Handler `index.handler`.
- **Rol IAM compartido** `ctv-lambda-role-<env>`; sus permisos (tablas, stream, cola, bus, `AdminUpdateUserAttributes`) se definen en `ctv-infraestructura-aws/infra/main.tf`.
- Las rutas `/admin/tenants` están en la API única, `ctv-infrastructure-api-01` (`terraform/openapi/admin/tenants.yaml`): authorizer, contrato y permiso de invocación. Orden de despliegue: primero la Lambda, después su ruta.
- `stream-tenants`: event source mapping del stream (SSM `dynamodb/tenants-write-stream-arn`), lotes de 10, `ReportBatchItemFailures`, bisect, 10 reintentos o 1 hora, y cola de fallidos `ctv-sqs-tenants-stream-dlq-<env>` (SSM `sqs/tenants-stream-dlq-arn`).
- State: `ctv-terraform-state-<env>`, key `lambdas/tenants/<env>/terraform.tfstate`. `develop` → dev, `staging` → staging, `main` → prod.
