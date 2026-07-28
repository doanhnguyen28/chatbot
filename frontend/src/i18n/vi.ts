const vi = {
  // General
  loading: "Đang tải…",
  loggingIn: "Đang đăng nhập…",
  appName: "Trợ lý tài liệu sản phẩm",
  docAssistant: "Trợ lý tài liệu",

  // Auth
  login: "Đăng nhập",
  loginSubmitting: "Đang đăng nhập…",
  loginFailed: "Đăng nhập thất bại",
  register: "Đăng ký",
  registerSubmitting: "Đang gửi OTP…",
  registerFailed: "Đăng ký thất bại",
  createAccount: "Tạo tài khoản",
  verifyEmail: "Xác thực email",
  continueWithGoogle: "Tiếp tục với Google",
  noAccount: "Chưa có tài khoản?",
  hasAccount: "Đã có tài khoản?",
  confirm: "Xác nhận",
  otpSent: "Mã OTP 6 số đã được gửi tới",
  otpInvalid: "OTP không đúng",
  enterOtp: "Nhập mã OTP",
  logout: "Đăng xuất",

  // Validation
  emailInvalid: "Email không hợp lệ",
  passwordMin: "Mật khẩu tối thiểu 6 ký tự",
  nameTooShort: "Tên quá ngắn",
  passwordMismatch: "Mật khẩu nhập lại không khớp",

  // Placeholders
  emailPlaceholder: "Email",
  passwordPlaceholder: "Mật khẩu",
  namePlaceholder: "Họ tên",
  confirmPasswordPlaceholder: "Nhập lại mật khẩu",

  // Chat
  hideSidebar: "Ẩn thanh bên",
  showSidebar: "Hiện thanh bên",
  newChat: "Hội thoại mới",
  searchConversation: "Tìm hội thoại…",
  noConversationsFound: "Không tìm thấy hội thoại",
  noConversations: "Chưa có hội thoại nào",
  pinned: "Đã ghim",
  options: "Tùy chọn",
  adminRole: "Quản trị viên",
  userRole: "Người dùng",
  manageDocuments: "📄 Quản lý tài liệu",
  lightTheme: "☀️ Giao diện sáng",
  darkTheme: "🌙 Giao diện tối",
  welcomeTitle: "Tôi có thể giúp gì cho bạn?",
  welcomeSubtitle: "Hỏi bất cứ điều gì về tài liệu, hoặc đính kèm một file để bắt đầu.",
  attachDocument: "Đính kèm tài liệu",
  attachFailed: "Đính kèm tài liệu thất bại",
  chatPlaceholder: "Nhắn tin cho trợ lý…",
  send: "Gửi",
  chatDisclaimer: "Trợ lý trả lời dựa trên tài liệu đã nạp — hãy kiểm chứng thông tin quan trọng.",
  unpin: "📌 Bỏ ghim",
  pin: "📍 Ghim",
  rename: "✏️ Đổi tên",
  deleteConversation: "✕ Xóa",
  processing: "đang xử lý…",
  error: "lỗi",
  switchLanguage: "🌐 English",
  language: "Ngôn ngữ",

  // Documents page
  knowledgeBase: "Kho tri thức",
  sharedDocuments: "Tài liệu dùng chung (toàn hệ thống)",
  myDocuments: "Tài liệu của tôi",
  backToChat: "← Quay lại chat",
  uploadHint: "Hỗ trợ PDF, DOCX, TXT, MD — tối đa 50 MB. Tài liệu admin nạp sẽ dùng chung cho mọi cuộc trò chuyện.",
  uploading: "Đang tải lên…",
  chooseDocument: "Chọn tài liệu",
  uploadFailed: "Tải lên thất bại",
  privateDocHint: "Tài liệu riêng chỉ dùng được trong 1 cuộc hội thoại — hãy dùng nút 📎 ngay trong khung chat để đính kèm.",
  noDocuments: "Chưa có tài liệu nào. Tải tài liệu lên để chatbot có thể trả lời.",
  deleteDoc: "Xóa",
  chunks: "đoạn",

  // Document status
  statusUploaded: "Đã tải lên",
  statusProcessing: "Đang xử lý…",
  statusIndexed: "Sẵn sàng",
  statusFailed: "Lỗi",

  // Progress messages (keys from backend)
  progress_reading_question: "Đang đọc câu hỏi…",
  progress_analyzing_question: "Đang phân tích câu hỏi…",
  progress_searching_documents: "Đang tìm trong tài liệu…",
  progress_validating_info: "Đang kiểm tra thông tin…",
  progress_generating_answer: "Đang tổng hợp câu trả lời…",
} as const;

export type Translations = typeof vi;
export default vi;
