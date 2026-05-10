// Auth-domain barrel. Add new send* helpers from authEmails.ts (or sibling
// *Emails.ts files) here as they're authored.
export {
  sendPasswordResetEmail,
  type SendPasswordResetEmailInput,
  sendWelcomeEmail,
  type SendWelcomeEmailInput,
} from './authEmails';
