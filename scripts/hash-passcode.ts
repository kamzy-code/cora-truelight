/**
 * Prints an ADMIN_PASSCODE_HASH value for the offline event-laptop sign-in.
 *   npm run admin:hash-passcode -- "a long passcode of 12+ characters"
 * The passcode is never stored — only this salted scrypt hash goes in the environment.
 */
import { hashPasscode } from "@/src/server/auth/passcode";

const passcode = process.argv[2];
if (!passcode) {
  console.error('Usage: npm run admin:hash-passcode -- "<passcode, 12+ characters>"');
  process.exit(1);
}
hashPasscode(passcode).then(
  (hash) => console.log(`ADMIN_PASSCODE_HASH=${hash}`),
  (error: Error) => {
    console.error(error.message);
    process.exit(1);
  }
);
