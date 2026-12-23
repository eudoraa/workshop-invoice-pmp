export type UserRole = 'admin' | 'user';

export type UserStatus = 'pending' | 'approved' | 'rejected' | 'disabled';

export interface UserProfile {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  status: UserStatus;
  failedLoginAttempts: number;
  isLocked: boolean;
  lockedAt: string | null;
  mustChangePassword: boolean;
  approvedAt: string | null;
  approvedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminManagedUser extends UserProfile {
  tempPassword: string | null;
  tempPasswordExpiresAt: string | null;
  tempPasswordRequestedAt: string | null;
}

export type AdminUserOperation =
  | 'approve'
  | 'reject'
  | 'unlock'
  | 'disable'
  | 'enable'
  | 'set_role'
  | 'generate_temp_password'
  | 'clear_temp_password';

export interface SupabaseSessionPayload {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  expires_at?: number;
  token_type?: string;
  user?: unknown;
}

export interface LoginResult {
  ok: boolean;
  code?:
    | 'INVALID_CREDENTIALS'
    | 'ACCOUNT_LOCKED'
    | 'ACCOUNT_PENDING'
    | 'ACCOUNT_REJECTED'
    | 'ACCOUNT_DISABLED'
    | string;
  error?: string;
  failedAttempts?: number;
  remainingAttempts?: number;
  requiresPasswordChange?: boolean;
  session?: SupabaseSessionPayload;
  profile?: UserProfile;
}

export interface RegisterResult {
  ok: boolean;
  autoApproved?: boolean;
  error?: string;
  code?: string;
  session?: SupabaseSessionPayload;
  profile?: UserProfile;
}
