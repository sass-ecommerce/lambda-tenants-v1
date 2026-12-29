# GET /store/tenants/by-domain: resuelve una tienda por su dominio
# El permiso de invocación lo crea ctv-infrastructure-api-01, dueño de la ruta.

locals {
  function_name = "${var.project}-lambda-get-store-tenant-${var.stage}-01"
  # La llena lambda-event-rule-v1: aquí solo se lee.
  dynamodb_table_tenants_read = "${var.project}-tbl-tenants-read-${var.stage}"
}

module "lambda" {
  source = "sass-ecommerce/ctv-infraestructura-aws/modules/lambda"

  function_name      = local.function_name
  runtime            = "nodejs24.x"
  handler            = "index.handler"
  role_arn           = var.role_arn
  filename           = "${path.module}/../../get-store-tenant.zip"
  source_code_hash   = filebase64sha256("${path.module}/../../get-store-tenant.zip")
  memory_size        = 256
  timeout            = 10
  log_retention_days = 7

  environment_variables = {
    STAGE                       = var.stage
    REGION                      = var.aws_region
    DYNAMODB_TABLE_TENANTS_READ = local.dynamodb_table_tenants_read
  }

  tags = var.tags
}
