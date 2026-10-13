export type FeedbackStatus = "new" | "reviewed";

export interface FeedbackEntry {
  id: string;
  createdAt: string;
  /** Opaque anonymous id — lets staff spot a flood from one browser without knowing who it is. */
  visitorId: string;
  question?: string;
  answer: string;
  note?: string;
  status: FeedbackStatus;
}

/** Where "report a wrong answer" submissions live (Mongo in production, in-memory in tests). */
export interface FeedbackStore {
  add(entry: FeedbackEntry): Promise<void>;
  list(limit: number): Promise<FeedbackEntry[]>;
  setStatus(id: string, status: FeedbackStatus): Promise<boolean>;
}
