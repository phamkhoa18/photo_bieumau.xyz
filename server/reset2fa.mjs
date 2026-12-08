import { loadEnvFile, getAuthState, saveAuthState, generateBase32Secret } from "./apiHandler.mjs";

const args = process.argv.slice(2);
const wipeAll = args.includes("--all");

const env = loadEnvFile();
const adminEmail = (env.ADMIN_EMAIL || "visaketqua@gmail.com").trim();
const envTotpSecret = env.ADMIN_TOTP_SECRET ? env.ADMIN_TOTP_SECRET.trim() : undefined;

const state = getAuthState(adminEmail, envTotpSecret);
const newOwnerSecret = envTotpSecret || generateBase32Secret(20);

if (wipeAll) {
  state.authenticators = [
    {
      id: "owner",
      name: "Quản trị gốc (Owner)",
      role: "owner",
      secret: newOwnerSecret,
      enabled: false,
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
    },
  ];
} else {
  let owner = state.authenticators.find((a) => a.id === "owner" || a.role === "owner");
  if (!owner) {
    owner = {
      id: "owner",
      name: "Quản trị gốc (Owner)",
      role: "owner",
      secret: newOwnerSecret,
      enabled: false,
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
    };
    state.authenticators.unshift(owner);
  } else {
    owner.secret = newOwnerSecret;
    owner.enabled = false;
  }
}

saveAuthState(state);

console.log("✅ Đã mở khóa thiết lập lại mã QR Quản trị gốc (Owner)!");
console.log(`   • Email quản trị : ${adminEmail}`);
console.log(`   • Secret mới     : ${newOwnerSecret}`);
if (wipeAll) {
  console.log("   • Đã xóa toàn bộ các mã nhân viên/quản lý cũ (--all).");
} else {
  console.log(`   • Giữ nguyên ${Math.max(0, state.authenticators.length - 1)} mã nhân viên/quản lý khác.`);
}
console.log("👉 Bây giờ hãy mở trang web, nhập Email + Mật khẩu để quét mã QR mới trên màn hình.");
