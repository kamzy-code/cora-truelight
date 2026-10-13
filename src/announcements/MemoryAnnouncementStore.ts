import { selectActive, type Announcement, type AnnouncementStore } from "@/src/announcements/types";

export class MemoryAnnouncementStore implements AnnouncementStore {
  private readonly items = new Map<string, Announcement>();
  async list() {
    return [...this.items.values()].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }
  async get(id: string) {
    return this.items.get(id) ?? null;
  }
  async save(announcement: Announcement) {
    this.items.set(announcement.id, { ...announcement });
  }
  async listActive(now: Date) {
    return selectActive([...this.items.values()], now);
  }
}
