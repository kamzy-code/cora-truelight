import type { Db } from "mongodb";
import type { FeedbackEntry, FeedbackStatus, FeedbackStore } from "@/src/server/feedback/FeedbackStore";

const COLLECTION = "feedback";

export class MongoFeedbackStore implements FeedbackStore {
  constructor(private readonly getDb: () => Promise<Db>) {}

  async add(entry: FeedbackEntry): Promise<void> {
    await (await this.getDb()).collection(COLLECTION).insertOne({ ...entry });
  }

  async list(limit: number): Promise<FeedbackEntry[]> {
    const docs = await (await this.getDb())
      .collection(COLLECTION)
      .find({}, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();
    return docs as unknown as FeedbackEntry[];
  }

  async setStatus(id: string, status: FeedbackStatus): Promise<boolean> {
    const result = await (await this.getDb()).collection(COLLECTION).updateOne({ id }, { $set: { status } });
    return result.matchedCount > 0;
  }
}
