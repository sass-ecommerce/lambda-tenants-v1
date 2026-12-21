# GET /tenants/me: la tienda del usuario (claim tenantId).

locals {
  function_name                = "${var.project}-lambda-get-my-tenant-${var.stage}-01"
  dynamodb_table_tenants_write = "${var.project}-tbl-tenants-write-${var.stage}"
}

module "lambda" {
  source = "sass-ecommerce/ctv-infraestructura-aws/modules/lambda"

  function_name      = local.function_name
  runtime            = "nodejs24.x"
  handler            = "index.handler"
  role_arn           = var.role_arn
  filename           = "${path.module}/../../get-my-tenant.zip"
  source_code_hash   = filebase64sha256("${path.module}/../../get-my-tenant.zip")
  memory_size        = 256
  timeout            = 10
  log_retention_days = 7

  environment_variables = {
    STAGE                        = var.stage
    REGION                       = var.aws_region
    DYNAMODB_TABLE_TENANTS_WRITE = local.dynamodb_table_tenants_write
  }

  # Solo su método y su ruta de la API pueden invocarla.
  permissions = {
    allow_api_gateway = {
      action     = "lambda:InvokeFunction"
      principal  = "apigateway.amazonaws.com"
      source_arn = "${var.api_execution_arn}/*/GET/tenants/me"
    }
  }

  tags = var.tags
}
