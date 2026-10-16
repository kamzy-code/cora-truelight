/**
 * Creates a Team member from the command line — how you make the very first admin on a new
 * deployment (before anyone can use the Team page), or recover if you're locked out.
 *
 *   npm run admin:create-user -- --username grace --name "Grace A." --role admin [--email grace@example.org]
 *
 * Prints the generated passcode ONCE. It is not stored anywhere in plain text.
 */
import { closeDb, getDb } from "@/src/lib/mongodb";
import { getAudit } from "@/src/server/audit/container";
import { MongoTeamStore } from "@/src/team/MongoTeamStore";
import { isTeamError, TeamService } from "@/src/team/TeamService";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const name = arg("name");
  const username = arg("username");
  const email = arg("email");
  const role = arg("role") ?? "admin";
  if (!name || (!username && !email) || (role !== "admin" && role !== "editor")) {
    console.error('Usage: npm run admin:create-user -- --name "Full Name" --username <username> [--email <google email>] [--role admin|editor]');
    process.exitCode = 1;
    return;
  }
  const service = new TeamService(new MongoTeamStore(getDb), getAudit());
  try {
    const { member, passcode } = await service.create({ name, username, email, role }, { label: "cli", id: null });
    console.log(`Created ${member.name} (${member.role}).`);
    if (passcode) {
      console.log(`\n  Username: ${member.username}\n  Passcode: ${passcode}\n\nSave this now — it will not be shown again.`);
    } else {
      console.log("They sign in with Google (no passcode was created).");
    }
  } catch (error) {
    console.error(isTeamError(error) ? error.message : error);
    process.exitCode = 1;
  }
}

main().finally(() => closeDb());
