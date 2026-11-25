export type PrincipalType = "USER" | "ADMIN";

/** What the authentication strategy attaches to `request.user`. Loaded fresh from the database, never trusted from the client. */
export interface Principal {
  id: string;
  type: PrincipalType;
  email: string;
  roles: string[];
  permissions: string[];
  sessionId?: string;
  /** For app users: the business they own, if any. */
  businessId?: string | null;
}
