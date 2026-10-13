export type AnnouncementStatus = "draft" | "published" | "archived";

export interface Announcement {
  id: string;
  title: string;
  body: string;
  status: AnnouncementStatus;
  /** Set when first published; an announcement is "live" from this moment. */
  publishedAt: string | null;
  /** After this moment it stops being live (and stops overriding older information). null = until archived. */
  expiresAt: string | null;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

/** The only thing the agent needs from announcements — kept narrow (interface segregation). */
export interface ActiveAnnouncementReader {
  listActive(now: Date): Promise<Announcement[]>;
}

/** Full persistence for the admin UI. */
export interface AnnouncementStore extends ActiveAnnouncementReader {
  list(): Promise<Announcement[]>;
  get(id: string): Promise<Announcement | null>;
  save(announcement: Announcement): Promise<void>;
}

/** Live = published, already started, not expired. Newest first, so the latest word wins when several overlap. */
export function selectActive(all: Announcement[], now: Date): Announcement[] {
  const t = now.getTime();
  return all
    .filter(
      (a) =>
        a.status === "published" &&
        a.publishedAt !== null &&
        Date.parse(a.publishedAt) <= t &&
        (a.expiresAt === null || Date.parse(a.expiresAt) > t)
    )
    .sort((a, b) => Date.parse(b.publishedAt!) - Date.parse(a.publishedAt!));
}
