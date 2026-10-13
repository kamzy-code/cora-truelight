import type { Db } from "mongodb";
import { selectActive, type Announcement, type AnnouncementStore } from "@/src/announcements/types";

const COLLECTION = "announcements";

export class MongoAnnouncementStore implements AnnouncementStore {
  constructor(private readonly getDb: () => Promise<Db>) {}

  private async col() {
    return (await this.getDb()).collection(COLLECTION);
  }

  async list(): Promise<Announcement[]> {
    return (await (await this.col()).find({}, { projection: { _id: 0 } }).sort({ updatedAt: -1 }).toArray()) as unknown as Announcement[];
  }

  async get(id: string): Promise<Announcement | null> {
    return (await (await this.col()).findOne({ id }, { projection: { _id: 0 } })) as unknown as Announcement | null;
  }

  async save(announcement: Announcement): Promise<void> {
    await (await this.col()).replaceOne({ id: announcement.id }, { ...announcement }, { upsert: true });
  }

  /** Narrow query (published only) then the shared pure filter — one definition of "live". */
  async listActive(now: Date): Promise<Announcement[]> {
    const published = (await (await this.col()).find({ status: "published" }, { projection: { _id: 0 } }).toArray()) as unknown as Announcement[];
    return selectActive(published, now);
  }
}
