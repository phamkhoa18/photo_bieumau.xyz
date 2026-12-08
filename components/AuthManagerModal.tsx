import React, { useEffect, useState } from "react";
import {
  ShieldCheck,
  X,
  Plus,
  QrCode,
  Download,
  Copy,
  Check,
  Trash2,
  User,
  Clock,
  AlertCircle,
  RefreshCw,
  Smartphone,
} from "lucide-react";
import {
  AuthenticatorItem,
  AuthenticatorQrResponse,
  AuthenticatorRole,
  createAuthenticator,
  deleteAuthenticator,
  fetchAuthenticatorQr,
  fetchAuthenticators,
} from "../services/authService";

interface AuthManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const formatDateTime = (iso: string | null): string => {
  if (!iso) return "Chưa đăng nhập lần nào";
  try {
    const d = new Date(iso);
    return d.toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
};

const getRoleLabel = (role: AuthenticatorRole) => {
  switch (role) {
    case "owner":
      return {
        text: "Quản trị gốc",
        className: "bg-[#fff4e5] text-[#b25000] border-[#ffd599]",
      };
    case "manager":
      return {
        text: "Quản lý / Sếp",
        className: "bg-[#e8f4fd] text-[#0071e3] border-[#b6dcfe]",
      };
    case "staff":
    default:
      return {
        text: "Nhân viên",
        className: "bg-[#f5f5f7] text-[#6e6e73] border-[rgba(0,0,0,0.08)]",
      };
  }
};

export const AuthManagerModal: React.FC<AuthManagerModalProps> = ({ isOpen, onClose }) => {
  const [items, setItems] = useState<AuthenticatorItem[]>([]);
  const [currentAuthId, setCurrentAuthId] = useState<string>("");
  const [currentRole, setCurrentRole] = useState<AuthenticatorRole>("manager");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Create form state
  const [newName, setNewName] = useState<string>("");
  const [newRole, setNewRole] = useState<"staff" | "manager">("staff");
  const [isCreating, setIsCreating] = useState<boolean>(false);

  // Active QR display state
  const [activeQr, setActiveQr] = useState<AuthenticatorQrResponse | null>(null);
  const [loadingQrId, setLoadingQrId] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState<boolean>(false);

  // Delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadList = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetchAuthenticators();
      setItems(res.authenticators);
      setCurrentAuthId(res.currentAuthId);
      setCurrentRole(res.currentRole);
    } catch (err: any) {
      setError(err.message || "Không thể tải danh sách mã Auth.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setActiveQr(null);
      setConfirmDeleteId(null);
      setError(null);
      loadList();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setError("Vui lòng nhập tên gợi nhớ cho người dùng (ví dụ: Sếp Tuấn, NV Lan).");
      return;
    }

    setIsCreating(true);
    setError(null);
    try {
      const created = await createAuthenticator(newName.trim(), newRole);
      setItems((prev) => [...prev, created.authenticator]);
      setActiveQr(created);
      setNewName("");
      setNewRole("staff");
    } catch (err: any) {
      setError(err.message || "Tạo mã QR thất bại.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleShowQr = async (id: string) => {
    setLoadingQrId(id);
    setError(null);
    try {
      const qrData = await fetchAuthenticatorQr(id);
      setActiveQr(qrData);
    } catch (err: any) {
      setError(err.message || "Không thể lấy mã QR.");
    } finally {
      setLoadingQrId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setError(null);
    try {
      await deleteAuthenticator(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      if (activeQr?.authenticator.id === id) {
        setActiveQr(null);
      }
      setConfirmDeleteId(null);
    } catch (err: any) {
      setError(err.message || "Xóa mã Auth thất bại.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopySecret = () => {
    if (!activeQr?.manualSecret) return;
    navigator.clipboard.writeText(activeQr.manualSecret);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 2000);
  };

  const handleDownloadQr = () => {
    if (!activeQr?.qrCodeUrl) return;
    const safeName = activeQr.authenticator.name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const link = document.createElement("a");
    link.href = activeQr.qrCodeUrl;
    link.download = `QR-2FA-${safeName || "nhan-vien"}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/45 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] bg-white rounded-3xl shadow-[0_16px_48px_rgba(0,0,0,0.18)] border border-[rgba(0,0,0,0.08)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 sm:px-6 sm:py-5 border-b border-[rgba(0,0,0,0.08)] flex items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#e8f4fd] text-[#0071e3] flex items-center justify-center flex-shrink-0">
              <ShieldCheck className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2 className="text-[17px] sm:text-[18px] font-semibold text-[#1d1d1f] truncate">
                Quản lý mã Google Authenticator
              </h2>
              <p className="text-[12px] text-[#6e6e73] truncate">
                Cấp mã QR riêng cho Sếp & từng Nhân viên (dùng chung 1 tài khoản Email)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#f5f5f7] hover:bg-[#e5e5ea] flex items-center justify-center text-[#6e6e73] hover:text-[#1d1d1f] transition-colors flex-shrink-0"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6 overscroll-contain">
          {error && (
            <div className="p-3.5 bg-[#fff5f5] text-[#ff3b30] rounded-2xl flex items-start gap-2.5 text-[13px] border border-[#ffcccc]">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          {/* Active QR Box (Shown right after creating or clicking "Xem QR") */}
          {activeQr && (
            <div className="p-4 sm:p-5 rounded-2xl bg-[#f0f7ff] border border-[#0071e3]/30 relative">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[15px] font-semibold text-[#1d1d1f]">
                      Mã QR của: {activeQr.authenticator.name}
                    </span>
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                        getRoleLabel(activeQr.authenticator.role).className
                      }`}
                    >
                      {getRoleLabel(activeQr.authenticator.role).text}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#424245] mt-1">
                    Tải ảnh QR này gửi qua Zalo cho{" "}
                    <strong>{activeQr.authenticator.name}</strong> quét bằng app{" "}
                    <strong>Google Authenticator</strong>. Quét xong là tự đăng nhập được ngay!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveQr(null)}
                  className="text-[12px] font-medium text-[#6e6e73] hover:text-[#1d1d1f] px-2.5 py-1 rounded-lg hover:bg-white/70 transition-colors flex-shrink-0"
                >
                  Ẩn QR
                </button>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="bg-white p-2.5 rounded-2xl shadow-sm border border-[rgba(0,0,0,0.06)] flex-shrink-0">
                  <img
                    src={activeQr.qrCodeUrl}
                    alt={`QR ${activeQr.authenticator.name}`}
                    className="w-40 h-40 object-contain"
                  />
                </div>

                <div className="flex-1 w-full space-y-3 text-center sm:text-left">
                  <div>
                    <p className="text-[11px] text-[#6e6e73] mb-1 flex items-center justify-center sm:justify-start gap-1">
                      <Smartphone className="w-3.5 h-3.5" strokeWidth={1.5} />
                      Mã khóa nhập thủ công (nếu không quét được camera):
                    </p>
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-[rgba(0,0,0,0.1)] text-[12px] font-mono text-[#1d1d1f] max-w-full">
                      <span className="select-all tracking-wider break-all">
                        {activeQr.manualSecret}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadQr}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0071e3] hover:bg-[#0077ed] text-white text-[13px] font-medium shadow-sm transition-all"
                    >
                      <Download className="w-4 h-4" strokeWidth={1.75} />
                      Tải ảnh QR gửi Zalo
                    </button>
                    <button
                      type="button"
                      onClick={handleCopySecret}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#f5f5f7] text-[#1d1d1f] border border-[rgba(0,0,0,0.12)] text-[13px] font-medium transition-all"
                    >
                      {copiedSecret ? (
                        <>
                          <Check className="w-4 h-4 text-[#34c759]" strokeWidth={2} />
                          Đã sao chép mã
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 text-[#0071e3]" strokeWidth={1.75} />
                          Copy mã khóa
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Create New Authenticator Form */}
          <form
            onSubmit={handleCreate}
            className="p-4 sm:p-5 rounded-2xl bg-[#f5f5f7] border border-[rgba(0,0,0,0.06)] space-y-4"
          >
            <h3 className="text-[14px] font-semibold text-[#1d1d1f] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#0071e3]" strokeWidth={2} />
              Tạo thêm mã Google Authenticator mới
            </h3>

            <div>
              <label className="block text-[12px] font-medium text-[#6e6e73] mb-1.5">
                Tên người dùng / nhân viên
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ví dụ: Sếp Tuấn, Nhân viên Lan, Máy quầy số 1..."
                maxLength={60}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[rgba(0,0,0,0.1)] focus:border-[#0071e3] focus:outline-none text-[14px] text-[#1d1d1f]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#6e6e73] mb-1.5">
                Phân quyền cho mã này
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setNewRole("staff")}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    newRole === "staff"
                      ? "bg-white border-[#0071e3] ring-2 ring-[#0071e3]/15"
                      : "bg-white/60 border-[rgba(0,0,0,0.08)] hover:bg-white"
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold text-[13px] text-[#1d1d1f]">
                    <User className="w-4 h-4 text-[#6e6e73]" strokeWidth={1.75} />
                    Nhân viên
                  </div>
                  <p className="text-[11px] text-[#6e6e73] mt-0.5">
                    Chỉ vào xử lý ảnh AI, không thấy mục tạo/xóa mã của người khác.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setNewRole("manager")}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    newRole === "manager"
                      ? "bg-white border-[#0071e3] ring-2 ring-[#0071e3]/15"
                      : "bg-white/60 border-[rgba(0,0,0,0.08)] hover:bg-white"
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold text-[13px] text-[#1d1d1f]">
                    <ShieldCheck className="w-4 h-4 text-[#0071e3]" strokeWidth={1.75} />
                    Quản lý / Sếp
                  </div>
                  <p className="text-[11px] text-[#6e6e73] mt-0.5">
                    Được phép tự tạo thêm mã QR mới và thu hồi mã của nhân viên.
                  </p>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isCreating || !newName.trim()}
              className={`w-full sm:w-auto px-5 py-2.5 rounded-xl font-semibold text-[14px] inline-flex items-center justify-center gap-2 transition-all ${
                isCreating || !newName.trim()
                  ? "bg-[#e5e5ea] text-[#86868b] cursor-not-allowed"
                  : "bg-[#0071e3] hover:bg-[#0077ed] text-white shadow-[0_4px_12px_rgba(0,113,227,0.25)]"
              }`}
            >
              <QrCode className="w-4 h-4" strokeWidth={1.75} />
              {isCreating ? "Đang tạo mã QR..." : "Tạo mã QR"}
            </button>
          </form>

          {/* Existing Authenticators List */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[14px] font-semibold text-[#1d1d1f]">
                Danh sách mã Auth đang có ({items.length})
              </h3>
              <button
                type="button"
                onClick={loadList}
                disabled={isLoading}
                className="inline-flex items-center gap-1 text-[12px] text-[#0071e3] hover:underline disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`}
                  strokeWidth={1.75}
                />
                Làm mới
              </button>
            </div>

            {isLoading && items.length === 0 ? (
              <div className="py-8 text-center text-[13px] text-[#6e6e73]">
                Đang tải danh sách...
              </div>
            ) : (
              <div className="space-y-2.5">
                {items.map((item) => {
                  const roleBadge = getRoleLabel(item.role);
                  const isSelf = item.id === currentAuthId;
                  const isOwnerItem = item.role === "owner" || item.id === "owner";
                  const canViewQr = !isOwnerItem || currentRole === "owner";
                  const canDelete = !isOwnerItem && !isSelf;

                  return (
                    <div
                      key={item.id}
                      className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[rgba(0,0,0,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[rgba(0,0,0,0.16)] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[14px] font-semibold text-[#1d1d1f] truncate">
                            {item.name}
                          </span>
                          <span
                            className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${roleBadge.className}`}
                          >
                            {roleBadge.text}
                          </span>
                          {isSelf && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#eafbe7] text-[#1d7a27] border border-[#b7ebaf]">
                              Đang đăng nhập
                            </span>
                          )}
                        </div>
                        <div className="text-[12px] text-[#6e6e73] mt-1 flex items-center gap-1.5 flex-wrap">
                          <Clock className="w-3.5 h-3.5 text-[#86868b]" strokeWidth={1.5} />
                          <span>Lần vào gần nhất: {formatDateTime(item.lastUsedAt)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        {canViewQr && (
                          <button
                            type="button"
                            onClick={() => handleShowQr(item.id)}
                            disabled={loadingQrId === item.id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#f5f5f7] hover:bg-[#e8f4fd] text-[#1d1d1f] hover:text-[#0071e3] text-[12px] font-medium transition-colors"
                          >
                            <QrCode className="w-3.5 h-3.5" strokeWidth={1.75} />
                            {loadingQrId === item.id ? "Đang mở..." : "Xem QR"}
                          </button>
                        )}

                        {canDelete && (
                          <>
                            {confirmDeleteId === item.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleDelete(item.id)}
                                  disabled={deletingId === item.id}
                                  className="px-2.5 py-1.5 rounded-xl bg-[#ff3b30] hover:bg-[#e0352b] text-white text-[12px] font-semibold transition-colors"
                                >
                                  {deletingId === item.id ? "Đang xóa..." : "Xác nhận xóa"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2.5 py-1.5 rounded-xl bg-[#f5f5f7] text-[#6e6e73] text-[12px] font-medium"
                                >
                                  Hủy
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#fff5f5] hover:bg-[#ffe5e5] text-[#ff3b30] text-[12px] font-medium transition-colors"
                                title="Thu hồi quyền đăng nhập của người này"
                              >
                                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                                Thu hồi
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
