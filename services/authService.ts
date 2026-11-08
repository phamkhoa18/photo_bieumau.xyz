const AUTH_TOKEN_KEY = "tt_ho_chieu_auth_token";

export interface AuthUser {
  email: string;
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
