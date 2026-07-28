import type { Translations } from "./vi";

const en: Translations = {
  // General
  loading: "Loading…",
  loggingIn: "Logging in…",
  appName: "Product Document Assistant",
  docAssistant: "Document Assistant",

  // Auth
  login: "Log in",
  loginSubmitting: "Logging in…",
  loginFailed: "Login failed",
  register: "Sign up",
  registerSubmitting: "Sending OTP…",
  registerFailed: "Registration failed",
  createAccount: "Create account",
  verifyEmail: "Verify email",
  continueWithGoogle: "Continue with Google",
  noAccount: "Don't have an account?",
  hasAccount: "Already have an account?",
  confirm: "Confirm",
  otpSent: "A 6-digit OTP has been sent to",
  otpInvalid: "Invalid OTP",
  enterOtp: "Enter OTP",
  logout: "Log out",

  // Validation
  emailInvalid: "Invalid email address",
  passwordMin: "Password must be at least 6 characters",
  nameTooShort: "Name is too short",
  passwordMismatch: "Passwords do not match",

  // Placeholders
  emailPlaceholder: "Email",
  passwordPlaceholder: "Password",
  namePlaceholder: "Full name",
  confirmPasswordPlaceholder: "Confirm password",

  // Chat
  hideSidebar: "Hide sidebar",
  showSidebar: "Show sidebar",
  newChat: "New chat",
  searchConversation: "Search conversations…",
  noConversationsFound: "No conversations found",
  noConversations: "No conversations yet",
  pinned: "Pinned",
  options: "Options",
  adminRole: "Administrator",
  userRole: "User",
  manageDocuments: "📄 Manage documents",
  lightTheme: "☀️ Light mode",
  darkTheme: "🌙 Dark mode",
  welcomeTitle: "How can I help you?",
  welcomeSubtitle: "Ask anything about your documents, or attach a file to get started.",
  attachDocument: "Attach document",
  attachFailed: "Failed to attach document",
  chatPlaceholder: "Message the assistant…",
  send: "Send",
  chatDisclaimer: "The assistant answers based on uploaded documents — please verify important information.",
  unpin: "📌 Unpin",
  pin: "📍 Pin",
  rename: "✏️ Rename",
  deleteConversation: "✕ Delete",
  processing: "processing…",
  error: "error",
  switchLanguage: "🌐 Tiếng Việt",
  language: "Language",

  // Documents page
  knowledgeBase: "Knowledge Base",
  sharedDocuments: "Shared documents (system-wide)",
  myDocuments: "My documents",
  backToChat: "← Back to chat",
  uploadHint: "Supports PDF, DOCX, TXT, MD — up to 50 MB. Admin documents are shared across all conversations.",
  uploading: "Uploading…",
  chooseDocument: "Choose document",
  uploadFailed: "Upload failed",
  privateDocHint: "Private documents can only be used in one conversation — use the 📎 button in the chat to attach.",
  noDocuments: "No documents yet. Upload a document so the chatbot can answer your questions.",
  deleteDoc: "Delete",
  chunks: "chunks",

  // Document status
  statusUploaded: "Uploaded",
  statusProcessing: "Processing…",
  statusIndexed: "Ready",
  statusFailed: "Failed",

  // Progress messages (keys from backend)
  progress_reading_question: "Reading question…",
  progress_analyzing_question: "Analyzing question…",
  progress_searching_documents: "Searching documents…",
  progress_validating_info: "Validating information…",
  progress_generating_answer: "Generating answer…",
};

export default en;
