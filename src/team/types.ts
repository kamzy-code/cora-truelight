import type { Role } from "@/src/server/auth/permissions";

/** A person with their own access to the admin. Stored with only a HASH of their passcode — the passcode itself is never kept. */
export interface TeamMember {
  id: string;
  name: string;
  /** For passcode sign-in. Optional if the person signs in with Google only. */
  username: string | null;
  /** For Google sign-in. Optional if the person uses a passcode only. */
  email: string | null;
  role: Role;
  active: boolean;
  passcodeHash: string | null;
  passcodeChangedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

/** What the UI and API ever see: no hash, just whether a passcode exists. */
export type TeamMemberView = Omit<TeamMember, "passcodeHash"> & { hasPasscode: boolean };

export interface TeamStore {
  list(): Promise<TeamMember[]>;
  get(id: string): Promise<TeamMember | null>;
  getByUsername(username: string): Promise<TeamMember | null>;
  getByEmail(email: string): Promise<TeamMember | null>;
  save(member: TeamMember): Promise<void>;
  count(): Promise<number>;
}

/** The only thing per-request session checks need: is this person still active, and what can they do NOW? */
export interface ActiveMemberReader {
  getActive(id: string): Promise<{ role: Role } | null>;
}

/** Who is making a change: a label for the audit trail, and their member id (if they are a member) for self-protection rules. */
export interface Actor {
  label: string;
  id: string | null;
}
