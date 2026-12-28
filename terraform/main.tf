# Una carpeta por Lambda (igual que lambda-users-v1), cada una con el módulo
# compartido ctv-infraestructura-aws/modules/lambda y el rol compartido.
# Añadir un endpoint: carpeta en src/functions/ y en terraform/, su module aquí
# y su ruta en api-gateway.yaml.

module "get_my_tenant" {
  source = "./get-my-tenant"

  project           = local.project
  role_arn          = data.aws_ssm_parameter.lambda_role_arn.value
  stage             = local.stage
  aws_region        = var.aws_region
  api_execution_arn = aws_api_gateway_rest_api.this.execution_arn
  tags              = local.tags
}

module "update_my_tenant" {
  source = "./update-my-tenant"

  project           = local.project
  role_arn          = data.aws_ssm_parameter.lambda_role_arn.value
  stage             = local.stage
  aws_region        = var.aws_region
  api_execution_arn = aws_api_gateway_rest_api.this.execution_arn
  cloudfront_domain = data.aws_ssm_parameter.cdn_domain.value
  tags              = local.tags
}

module "get_onboarding" {
  source = "./get-onboarding"

  project           = local.project
  role_arn          = data.aws_ssm_parameter.lambda_role_arn.value
  stage             = local.stage
  aws_region        = var.aws_region
  api_execution_arn = aws_api_gateway_rest_api.this.execution_arn
  tags              = local.tags
}

module "create_tenant" {
  source = "./create-tenant"

  project              = local.project
  role_arn             = data.aws_ssm_parameter.lambda_role_arn.value
  stage                = local.stage
  aws_region           = var.aws_region
  api_execution_arn    = aws_api_gateway_rest_api.this.execution_arn
  cognito_user_pool_id = data.aws_ssm_parameter.cognito_user_pool_id.value
  tags                 = local.tags
}

module "stream_tenants" {
  source = "./stream-tenants"

  project    = local.project
  role_arn   = data.aws_ssm_parameter.lambda_role_arn.value
  stage      = local.stage
  aws_region = var.aws_region
  tags       = local.tags
}

module "get_store_tenant" {
  source = "./get-store-tenant"

  project    = local.project
  role_arn   = data.aws_ssm_parameter.lambda_role_arn.value
  stage      = local.stage
  aws_region = var.aws_region
  tags       = local.tags
}
