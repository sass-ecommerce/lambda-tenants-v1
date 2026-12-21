import {
  AdminUpdateUserAttributesCommand,
  CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import { config } from '../shared/config';

export interface IdentityProvider {
  /** custom:tenantId: el trigger pre-token lo copia al claim tenantId. */
  setTenantId(sub: string, tenantId: string): Promise<void>;
}

/** Igual que CognitoAdminService.setTenantId de Nest (Username = sub). */
class CognitoIdentityProvider implements IdentityProvider {
  private client?: CognitoIdentityProviderClient;

  private get cognito(): CognitoIdentityProviderClient {
    return (this.client ??= new CognitoIdentityProviderClient({ region: config.region }));
  }

  async setTenantId(sub: string, tenantId: string): Promise<void> {
    await this.cognito.send(
      new AdminUpdateUserAttributesCommand({
        UserPoolId: config.cognitoUserPoolId,
        Username: sub,
        UserAttributes: [{ Name: 'custom:tenantId', Value: tenantId }],
      }),
    );
  }
}

export const identityProvider: IdentityProvider = new CognitoIdentityProvider();
