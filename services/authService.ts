const AUTH_TOKEN_KEY = "tt_ho_chieu_auth_token";

export type AuthenticatorRole = "owner" | "manager" | "staff";

export interface AuthUser {
  email: string;
  authId: string;
  authName: string;
  role: AuthenticatorRole;
}

export interface AuthenticatorItem {
  id: string;
  name: string;
  role: AuthenticatorRole;
  enabled: boolean;
  createdAt: string | null;
  createdBy?: string | null;
  lastUsedAt: string | null;
}

export interface AuthenticatorListResponse {
  authenticators: AuthenticatorItem[];
  currentAuthId: string;
  currentRole: AuthenticatorRole;
}

export interface AuthenticatorQrResponse {
  authenticator: AuthenticatorItem;
  qrCodeUrl: string;
  manualSecret: string;
}

export interface LoginStep1Response {
  require2FA: boolean;
  isSetup: boolean;
  qrCodeUrl?: string;
  manualSecret?: string;
  preAuthToken: string;
}

export const getAuthToken = (): string | null => {
  return localStorage.getItem(AUTH_TOKEN_KEY);
};

export const setAuthToken = (token: string): void => {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
};

export const clearAuthToken = (): void => {
  localStorage.removeItem(AUTH_TOKEN_KEY);
};

const handleUnauthorizedIfNeeded = (status: number) => {
  if (status === 401) {
    clearAuthToken();
    window.dispatchEvent(new Event("auth:unauthorized"));
  }
};

export const canManageAuthenticators = (user: AuthUser | null): boolean => {
  if (!user) return false;
  return user.role === "owner" || user.role === "manager";
};

export const checkAuthSession = async (): Promise<AuthUser | null> => {
  const token = getAuthToken();
  if (!token) return null;

  try {
    const res = await fetch("/api/auth/me", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      clearAuthToken();
      return null;
    }
    const data = await res.json();
    if (data?.authenticated && data?.user) {
      return data.user as AuthUser;
    }
    clearAuthToken();
    return null;
  } catch {
    return null;
  }
};

export const loginWithEmailPassword = async (
  email: string,
  password: string
): Promise<LoginStep1Response> => {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || "Đăng nhập thất bại. Vui lòng thử lại.");
  }
  return data as LoginStep1Response;
};

export const verifyTwoFactorCode = async (
  preAuthToken: string,
  code: string
): Promise<AuthUser> => {
  const res = await fetch("/api/auth/verify-2fa", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ preAuthToken, code }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || "Mã xác thực 6 số không hợp lệ.");
  }

  if (data?.token) {
    setAuthToken(data.token);
  }
  return data.user as AuthUser;
};

export const fetchAuthenticators = async (): Promise<AuthenticatorListResponse> => {
  const token = getAuthToken();
  const res = await fetch("/api/auth/authenticators", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token || ""}`,
    },
  });
  handleUnauthorizedIfNeeded(res.status);
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || "Không thể tải danh sách mã xác thực.");
  }
  return data as AuthenticatorListResponse;
};

export const createAuthenticator = async (
  name: string,
  role: "staff" | "manager"
): Promise<AuthenticatorQrResponse> => {
  const token = getAuthToken();
  const res = await fetch("/api/auth/authenticators", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token || ""}`,
    },
    body: JSON.stringify({ name, role }),
  });
  handleUnauthorizedIfNeeded(res.status);
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || "Không thể tạo mã Google Authenticator mới.");
  }
  return data as AuthenticatorQrResponse;
};

export const fetchAuthenticatorQr = async (id: string): Promise<AuthenticatorQrResponse> => {
  const token = getAuthToken();
  const res = await fetch(`/api/auth/authenticators/${encodeURIComponent(id)}/qr`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token || ""}`,
    },
  });
  handleUnauthorizedIfNeeded(res.status);
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || "Không thể lấy mã QR của người dùng này.");
  }
  return data as AuthenticatorQrResponse;
};

export const deleteAuthenticator = async (id: string): Promise<void> => {
  const token = getAuthToken();
  const res = await fetch(`/api/auth/authenticators/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token || ""}`,
    },
  });
  handleUnauthorizedIfNeeded(res.status);
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || "Không thể thu hồi mã xác thực này.");
  }
};
