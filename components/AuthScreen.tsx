import React, { useState, useRef, useEffect } from "react";
import {
  Lock,
  Mail,
  ShieldCheck,
  KeyRound,
  AlertCircle,
  Eye,
  EyeOff,
  ArrowLeft,
  Copy,
  Check,
  Smartphone,
} from "lucide-react";
import {
  AuthUser,
  loginWithEmailPassword,
  verifyTwoFactorCode,
} from "../services/authService";
import logoImg from "../assets/logo_drto.png";

interface AuthScreenProps {
  onSuccess: (user: AuthUser) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onSuccess }) => {
  const [step, setStep] = useState<"credentials" | "totp">("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // 2FA state
  const [preAuthToken, setPreAuthToken] = useState("");
  const [isSetup2FA, setIsSetup2FA] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState<string | undefined>(undefined);
  const [manualSecret, setManualSecret] = useState<string | undefined>(undefined);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const digitRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (step === "totp") {
      setTimeout(() => {
        digitRefs.current[0]?.focus();
      }, 80);
    }
  }, [step]);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Vui lòng nhập đầy đủ Email và Mật khẩu.");
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const res = await loginWithEmailPassword(email.trim(), password);
      setPreAuthToken(res.preAuthToken);
      setIsSetup2FA(res.isSetup);
      setQrCodeUrl(res.qrCodeUrl);
      setManualSecret(res.manualSecret);
      setDigits(["", "", "", "", "", ""]);
      setStep("totp");
    } catch (err: any) {
      setError(err.message || "Đăng nhập thất bại.");
    } finally {
      setIsLoading(false);
    }
  };

  const submitTotpCode = async (codeStr: string) => {
    if (codeStr.length !== 6) {
      setError("Vui lòng nhập đủ 6 chữ số từ Google Authenticator.");
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const user = await verifyTwoFactorCode(preAuthToken, codeStr);
      onSuccess(user);
    } catch (err: any) {
      setError(err.message || "Mã xác thực 6 số không đúng.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleTotpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitTotpCode(digits.join(""));
  };

  const handleDigitChange = (index: number, value: string) => {
    const numeric = value.replace(/\D/g, "");
    if (!numeric) {
      const next = [...digits];
      next[index] = "";
      setDigits(next);
      return;
    }

    // Handle multi-digit input (e.g. mobile autocomplete)
    if (numeric.length > 1) {
      const sliced = numeric.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      sliced.forEach((char, idx) => {
        next[idx] = char;
      });
      setDigits(next);
      const focusIdx = Math.min(sliced.length, 5);
      digitRefs.current[focusIdx]?.focus();
      if (sliced.length === 6) {
        submitTotpCode(next.join(""));
      }
      return;
    }

    const next = [...digits];
    next[index] = numeric;
    setDigits(next);

    if (index < 5) {
      digitRefs.current[index + 1]?.focus();
    } else if (next.every((d) => d.length === 1)) {
      submitTotpCode(next.join(""));
    }
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      digitRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    const next = ["", "", "", "", "", ""];
    pasted.split("").forEach((char, idx) => {
      next[idx] = char;
    });
    setDigits(next);
    const focusIdx = Math.min(pasted.length, 5);
    digitRefs.current[focusIdx]?.focus();
    if (pasted.length === 6) {
      submitTotpCode(next.join(""));
    }
  };

  const handleCopySecret = () => {
    if (!manualSecret) return;
    navigator.clipboard.writeText(manualSecret);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 2000);
  };

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#f5f5f7] flex flex-col items-center justify-center px-4 py-8 font-sans text-[#1d1d1f] antialiased">
      {/* Brand Header */}
      <div className="flex flex-wrap items-center justify-center gap-3 mb-6">
        <div className="inline-flex items-center px-4 py-2.5 rounded-full bg-white/90 backdrop-blur-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] border border-[rgba(0,0,0,0.06)]">
          <img src={logoImg} alt="drTo" className="h-6 sm:h-7 w-auto object-contain select-none" />
        </div>
        <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-white/90 backdrop-blur-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] border border-[rgba(0,0,0,0.06)]">
          <h1 className="text-base sm:text-lg font-semibold text-[#1d1d1f] tracking-tight">
            Trung Tâm Hộ Chiếu Việt Nam
          </h1>
          <span className="text-[11px] font-medium text-[#0071e3] px-2 py-0.5 rounded-full bg-[#e8f4fd]">
            AI
          </span>
        </div>
      </div>

      {/* Card */}
      <div className="w-full max-w-md bg-white rounded-3xl shadow-[0_8px_32px_rgba(0,0,0,0.08)] border border-[rgba(0,0,0,0.06)] p-6 sm:p-8">
        {step === "credentials" ? (
          <>
            <div className="text-center mb-6">
              <div className="w-12 h-12 rounded-2xl bg-[#e8f4fd] text-[#0071e3] flex items-center justify-center mx-auto mb-3">
                <Lock className="w-6 h-6" strokeWidth={1.75} />
              </div>
              <h2 className="text-[20px] font-semibold text-[#1d1d1f]">Đăng nhập hệ thống</h2>
              <p className="text-[13px] text-[#6e6e73] mt-1">
                Bảo mật 2 lớp (Email + Google Authenticator)
              </p>
            </div>

            {error && (
              <div className="mb-5 p-3.5 bg-[#fff5f5] text-[#ff3b30] rounded-xl flex items-start gap-2.5 text-[13px] border border-[#ffcccc]">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" strokeWidth={1.75} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleCredentialsSubmit} className="space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-[#6e6e73] uppercase tracking-wider mb-1.5">
                  Email quản trị
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-[#86868b] absolute left-3.5 top-1/2 -translate-y-1/2"
                    strokeWidth={1.5}
                  />
                  <input
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="visaketqua@gmail.com"
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#f5f5f7] border border-transparent focus:bg-white focus:border-[#0071e3] focus:outline-none text-[14px] text-[#1d1d1f] transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#6e6e73] uppercase tracking-wider mb-1.5">
                  Mật khẩu
                </label>
                <div className="relative">
                  <KeyRound
                    className="w-4 h-4 text-[#86868b] absolute left-3.5 top-1/2 -translate-y-1/2"
                    strokeWidth={1.5}
                  />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu"
                    className="w-full pl-10 pr-11 py-3 rounded-xl bg-[#f5f5f7] border border-transparent focus:bg-white focus:border-[#0071e3] focus:outline-none text-[14px] text-[#1d1d1f] transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#86868b] hover:text-[#1d1d1f]"
                    aria-label="Hiện/ẩn mật khẩu"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={1.5} />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className={`w-full mt-2 py-3.5 rounded-xl font-semibold text-[15px] transition-all flex items-center justify-center gap-2 ${
                  isLoading
                    ? "bg-[#e5e5ea] text-[#86868b] cursor-not-allowed"
                    : "bg-[#0071e3] text-white hover:bg-[#0077ed] shadow-[0_4px_12px_rgba(0,113,227,0.3)]"
                }`}
              >
                {isLoading ? "Đang kiểm tra..." : "Tiếp tục"}
              </button>
            </form>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                setStep("credentials");
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#6e6e73] hover:text-[#1d1d1f] mb-4 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={1.5} /> Quay lại
            </button>

            <div className="text-center mb-5">
              <div className="w-12 h-12 rounded-2xl bg-[#e8f4fd] text-[#0071e3] flex items-center justify-center mx-auto mb-3">
                <ShieldCheck className="w-6 h-6" strokeWidth={1.75} />
              </div>
              <h2 className="text-[19px] font-semibold text-[#1d1d1f]">
                {isSetup2FA ? "Kích hoạt Google Authenticator" : "Xác thực 2 lớp (2FA)"}
              </h2>
              <p className="text-[13px] text-[#6e6e73] mt-1">
                {isSetup2FA
                  ? "Quét mã QR Quản trị gốc bên dưới bằng Google Authenticator. Sau khi vào trang, bạn có thể tạo thêm mã QR riêng cho Sếp & từng Nhân viên."
                  : "Nhập mã 6 chữ số từ ứng dụng Google Authenticator đã được cấp trên điện thoại của bạn."}
              </p>
            </div>

            {isSetup2FA && qrCodeUrl && (
              <div className="mb-6 p-4 rounded-2xl bg-[#f5f5f7] border border-[rgba(0,0,0,0.06)] flex flex-col items-center">
                <div className="bg-white p-2.5 rounded-2xl shadow-sm border border-[rgba(0,0,0,0.06)] mb-3">
                  <img
                    src={qrCodeUrl}
                    alt="Google Authenticator QR Code"
                    className="w-44 h-44 object-contain"
                  />
                </div>
                {manualSecret && (
                  <div className="w-full text-center">
                    <p className="text-[11px] text-[#6e6e73] mb-1 flex items-center justify-center gap-1">
                      <Smartphone className="w-3.5 h-3.5" strokeWidth={1.5} />
                      Hoặc nhập mã khóa thủ công:
                    </p>
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-[rgba(0,0,0,0.08)] text-[12px] font-mono text-[#1d1d1f]">
                      <span className="select-all tracking-wider">{manualSecret}</span>
                      <button
                        type="button"
                        onClick={handleCopySecret}
                        className="text-[#0071e3] hover:opacity-80 p-0.5"
                        title="Sao chép mã khóa"
                      >
                        {copiedSecret ? (
                          <Check className="w-3.5 h-3.5 text-[#34c759]" strokeWidth={2} />
                        ) : (
                          <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="mb-5 p-3.5 bg-[#fff5f5] text-[#ff3b30] rounded-xl flex items-start gap-2.5 text-[13px] border border-[#ffcccc]">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" strokeWidth={1.75} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleTotpSubmit}>
              <div className="flex justify-center gap-2 sm:gap-2.5 mb-6" onPaste={handlePaste}>
                {digits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      digitRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={digit}
                    onChange={(e) => handleDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                    className="w-11 h-13 sm:w-12 sm:h-14 text-center text-[20px] font-semibold rounded-xl bg-[#f5f5f7] border border-[rgba(0,0,0,0.08)] focus:bg-white focus:border-[#0071e3] focus:ring-2 focus:ring-[#0071e3]/20 focus:outline-none text-[#1d1d1f] transition-all"
                  />
                ))}
              </div>

              <button
                type="submit"
                disabled={isLoading || digits.join("").length !== 6}
                className={`w-full py-3.5 rounded-xl font-semibold text-[15px] transition-all flex items-center justify-center gap-2 ${
                  isLoading || digits.join("").length !== 6
                    ? "bg-[#e5e5ea] text-[#86868b] cursor-not-allowed"
                    : "bg-[#0071e3] text-white hover:bg-[#0077ed] shadow-[0_4px_12px_rgba(0,113,227,0.3)]"
                }`}
              >
                {isLoading
                  ? "Đang xác thực..."
                  : isSetup2FA
                  ? "Kích hoạt & Đăng nhập"
                  : "Xác nhận mã 6 số"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
