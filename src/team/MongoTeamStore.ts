import type { Db } from "mongodb";
import type { TeamMember, TeamStore } from "@/src/team/types";

const COLLECTION = "team";
const NO_ID = { projection: { _id: 0 } } as const;

export class MongoTeamStore implements TeamStore {
  constructor(private readonly getDb: () => Promise<Db>) {}

  private async col() {
    return (await this.getDb()).collection(COLLECTION);
  }
  async list(): Promise<TeamMember[]> {
    return (await (await this.col()).find({}, NO_ID).sort({ createdAt: 1 }).toArray()) as unknown as TeamMember[];
  }
  async get(id: string): Promise<TeamMember | null> {
    return (await (await this.col()).findOne({ id }, NO_ID)) as unknown as TeamMember | null;
  }
  async getByUsername(username: string): Promise<TeamMember | null> {
    return (await (await this.col()).findOne({ username }, NO_ID)) as unknown as TeamMember | null;
  }
  async getByEmail(email: string): Promise<TeamMember | null> {
    return (await (await this.col()).findOne({ email }, NO_ID)) as unknown as TeamMember | null;
  }
  async save(member: TeamMember): Promise<void> {
    await (await this.col()).replaceOne({ id: member.id }, { ...member }, { upsert: true });
  }
  async count(): Promise<number> {
    return (await this.col()).countDocuments();
  }
}
