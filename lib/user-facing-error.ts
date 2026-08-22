const translations: [RegExp, string][] = [
  [/new password should be different from the old password/i, "Mật khẩu mới phải khác mật khẩu cũ."],
  [/password should contain/i, "Mật khẩu cần có đủ độ mạnh theo yêu cầu bảo mật."],
  [/password should be at least|password must be at least|password is too short|weak password/i, "Mật khẩu cần có ít nhất 6 ký tự."],
  [/invalid login credentials|invalid credentials/i, "Email hoặc mật khẩu không đúng."],
  [/email not confirmed/i, "Email chưa được xác thực. Hãy nhập mã xác thực đã gửi đến email."],
  [/user already registered|email already registered/i, "Email này đã được đăng ký. Hãy đăng nhập hoặc dùng email khác."],
  [/user not found|email not found/i, "Không tìm thấy tài khoản với email này."],
  [/invalid email|email address is invalid|unable to validate email/i, "Địa chỉ email chưa đúng định dạng."],
  [/token has expired|token expired|otp[_ ]expired|invalid token|code has expired/i, "Mã xác thực đã hết hạn hoặc không hợp lệ. Hãy yêu cầu mã mới."],
  [/email rate limit|too many requests|rate limit exceeded|for security purposes/i, "Bạn đã yêu cầu quá nhiều lần. Vui lòng chờ một lát rồi thử lại."],
  [/auth session missing|session missing|jwt expired|refresh token/i, "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."],
  [/failed to fetch|network request failed|network error|fetch failed/i, "Không thể kết nối máy chủ. Hãy kiểm tra Internet và thử lại."],
  [/provider.*not enabled|unsupported provider/i, "Phương thức đăng nhập này chưa được bật trong hệ thống."],
  [/redirect.*url|url.*not.*allow/i, "Liên kết xác thực chưa được cấu hình đúng."],
];

/**
 * Converts provider/HTTP errors to safe Vietnamese copy before they reach a
 * toast, dialog, inline error, or status label. Unknown English errors are
 * intentionally hidden behind a friendly fallback instead of leaking backend
 * implementation details to users.
 */
export function toVietnameseErrorMessage(error: unknown, fallback = "Đã xảy ra lỗi. Vui lòng thử lại.") {
  const raw = typeof error === "string"
    ? error
    : error instanceof Error
      ? error.message
      : error && typeof error === "object" && "message" in error && typeof error.message === "string"
        ? error.message
        : "";
  const message = raw.trim();
  if (!message) return fallback;
  const translation = translations.find(([pattern]) => pattern.test(message));
  if (translation) return translation[1];
  // Vietnamese messages authored by the app should pass through unchanged.
  if (/[À-ỹĐđ]/.test(message)) return message;
  return fallback;
}
