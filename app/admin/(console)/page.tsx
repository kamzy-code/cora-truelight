import Link from "next/link";

const CARDS = [
  { href: "/admin/knowledge", title: "Knowledge", body: "What CORA knows: sources, sync status, and re-syncing from the website." },
  { href: "/admin/announcements", title: "Announcements", body: "Time-sensitive notices (schedule changes, room moves) that override older information." },
  { href: "/admin/reports", title: "Reports", body: "Answers visitors flagged as wrong, to review and correct at the source." },
];

export default function AdminHome() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {CARDS.map((card) => (
        <Link
          key={card.href}
          href={card.href}
          className="rounded-2xl border border-white/10 p-5 transition-colors hover:border-primary/60"
        >
          <h2 className="font-medium">{card.title}</h2>
          <p className="mt-1 text-sm text-muted">{card.body}</p>
        </Link>
      ))}
    </div>
  );
}
