import type { TeamMember, TeamStore } from "@/src/team/types";

export class MemoryTeamStore implements TeamStore {
  private readonly members = new Map<string, TeamMember>();
  async list() {
    return [...this.members.values()].map((m) => ({ ...m })).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  async get(id: string) {
    const m = this.members.get(id);
    return m ? { ...m } : null;
  }
  async getByUsername(username: string) {
    return (await this.list()).find((m) => m.username === username) ?? null;
  }
  async getByEmail(email: string) {
    return (await this.list()).find((m) => m.email === email) ?? null;
  }
  async save(member: TeamMember) {
    this.members.set(member.id, { ...member });
  }
  async count() {
    return this.members.size;
  }
}
