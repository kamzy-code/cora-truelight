import { getDb } from "@/src/lib/mongodb";
import { getAudit } from "@/src/server/audit/container";
import { CachingMemberReader } from "@/src/team/CachingMemberReader";
import { MongoTeamStore } from "@/src/team/MongoTeamStore";
import { TeamService } from "@/src/team/TeamService";

export interface TeamModule {
  service: TeamService;
  /** Per-request "is this person still active, and as what?" — cached, invalidated by any change made here. */
  reader: CachingMemberReader;
}

function build(): TeamModule {
  const store = new MongoTeamStore(getDb);
  const reader = new CachingMemberReader(store);
  return { service: new TeamService(store, getAudit(), (id) => reader.invalidate(id)), reader };
}

declare global {
  var _coraTeam: TeamModule | undefined;
}

export function getTeam(): TeamModule {
  return (globalThis._coraTeam ??= build());
}
