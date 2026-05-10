/**
 * The PUBLIC email module. The single import path the rest of the app uses:
 *
 *   import { sendPasswordResetEmail, sendWelcomeEmail, sendSignalAlertEmail }
 *     from '../config/emails';
 *
 * Importing this module:
 *   - transitively loads `./base`, which calls `sgMail.setApiKey(...)` once;
 *   - re-exports every public `send*` helper from each domain folder.
 *
 * IMPORT RULE for services / controllers / routes / workers / scripts
 * --------------------------------------------------------------------
 *  GOOD   import { sendWelcomeEmail } from '../config/emails';
 *  BAD    import { sendMail } from '../config/emails/base';
 *  BAD    import { sendWelcomeEmail } from '../config/emails/auth/authEmails';
 *  BAD    import sgMail from '@sendgrid/mail';
 *
 * Both bad cases are caught in CI by `architecture.test.ts`.
 *
 * Adding a new domain (e.g. `organization`, `billing`, `security`):
 *   1. Create `src/config/emails/<domain>/<domain>Emails.ts` with `send*` helpers
 *      that import from `../base`.
 *   2. Create `src/config/emails/<domain>/index.ts` re-exporting them.
 *   3. Add `export * from './<domain>';` below.
 */

// Side-effect import: triggers sgMail.setApiKey at module load.
import './base';

export type { SendMailResult } from './base';

export * from './auth';
export * from './signals';
