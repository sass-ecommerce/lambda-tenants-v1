output "api_tenants_base_url" {
  description = "URL base del API de tenants (<base>/tenants/...)"
  value       = aws_api_gateway_stage.this.invoke_url
}

output "lambda_names" {
  description = "Lambdas del repositorio"
  value = [
    module.get_my_tenant.lambda_name,
    module.update_my_tenant.lambda_name,
    module.get_onboarding.lambda_name,
    module.create_tenant.lambda_name,
    module.stream_tenants.lambda_name,
    module.get_store_tenant.lambda_name,
  ]
}
