// DJAZZI(08/12/2026): the home's suggestions, taken from what the person really
// has (the founder's call): the email that needs a reply, the next meeting,
// the latest image an agent made, the note last worked on. Each carries a
// thumbnail drawn from that content itself (the sender's initials, the day of
// the meeting, the image, the note's name), never a decorative picture. The
// fixed ideas stay when there is nothing yet. Shared by the computer's home
// (renderer lib/home-suggestions.ts) and the phone's (mobile lib).

/** A sentence with its values, translated as a template (`$1`, `$2`) on each side. */
export type Phrase = { text: string; values: string[] };

export type Suggestion =
  | { kind: 'email'; key: string; label: string; title: string; initials: string; prompt: Phrase }
  | { kind: 'meeting'; key: string; label: string; title: string; start: number; prompt: Phrase }
  | { kind: 'image'; key: string; label: string; title: string; path: string; prompt: Phrase }
  | { kind: 'note'; key: string; label: string; title: string; path: string; prompt: Phrase };

export type ThreadInput = { threadId: string; from?: string; subject?: string; summary?: string; messages?: Array<{ from?: string }> };
export type EventInput = { id?: string; summary?: string; status?: string; start?: { dateTime?: string; date?: string }; attendees?: Array<{ self?: boolean; responseStatus?: string }> };
export type FileInput = { path: string; modified: number };

export const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|heic)$/i;
export const VIDEO_EXT = /\.(mp4|mov|m4v|webm)$/i;
/** Where the agents' images land (core runtime/tools/domains/image.ts). */
export const IMAGES_DIR = 'generated_images';
/** Meetings further than this are not « next ». */
const MEETING_HORIZON_MS = 3 * 24 * 3600_000;
/** A note or an image older than this is not « recent ». */
const RECENT_MS = 14 * 24 * 3600_000;

/** « Name Surname <name@…> » → Name Surname; a bare address keeps its local part. */
export function senderName(from: string | undefined): string {
  const raw = (from ?? '').trim();
  const named = /^"?([^"<]+?)"?\s*<[^>]+>$/.exec(raw);
  if (named) return named[1].trim();
  const address = /<?([^<>\s@]+)@[^<>\s]+>?/.exec(raw);
  return address ? address[1] : raw;
}

/** Two letters for the sender's badge: the first and last name, or the start of the address. */
export function nameInitials(name: string): string {
  const words = name.split(/[\s._\-+]+/).filter((w) => /\p{L}/u.test(w));
  const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? '').slice(0, 2);
  return letters.toUpperCase() || '·';
}

/**
 * « knowledge/Projets/Plan de lancement.md » → Plan de lancement. A generated
 * image is saved as name-<time>-<6 hex> (core runtime/tools/domains/image.ts):
 * that tail is left out.
 */
export function fileTitle(path: string): string {
  const base = path.split('/').pop() ?? path;
  return base.replace(/\.[a-z0-9]+$/i, '').replace(/-\d{13}-[0-9a-f]{6}$/i, '').replace(/[-_]+/g, ' ').trim() || base;
}

function eventStart(e: EventInput): number | null {
  const at = e.start?.dateTime ?? (e.start?.date ? `${e.start.date}T00:00:00` : undefined);
  const t = at ? new Date(at).getTime() : NaN;
  return Number.isNaN(t) ? null : t;
}

/** The meeting coming next (still to start, within three days), the declined and cancelled aside. */
export function nextMeeting(events: EventInput[], now: number): (EventInput & { at: number }) | null {
  let best: (EventInput & { at: number }) | null = null;
  for (const e of events) {
    if (e.status === 'cancelled') continue;
    if (e.attendees?.find((a) => a.self)?.responseStatus === 'declined') continue;
    const at = eventStart(e);
    if (at === null || at < now || at - now > MEETING_HORIZON_MS) continue;
    if (!best || at < best.at) best = { ...e, at };
  }
  return best;
}

/**
 * The person sent the latest message and someone else is in the thread: the
 * ball is in their court (the Mail page's « Waiting », renderer email-view.tsx
 * isAwaitingThem). Such a thread is not waiting for the person's reply.
 */
export function awaitingThem(thread: ThreadInput, self: string | null | undefined): boolean {
  const me = (self ?? '').trim().toLowerCase();
  const messages = thread.messages ?? [];
  if (!me || messages.length === 0) return false;
  if (!(messages[messages.length - 1].from ?? '').toLowerCase().includes(me)) return false;
  return messages.some((m) => m.from && !m.from.toLowerCase().includes(me));
}

/** Who wrote last, the person aside: the one the reply goes to. */
function replyTo(thread: ThreadInput, self: string | null | undefined): string | undefined {
  const me = (self ?? '').trim().toLowerCase();
  const others = (thread.messages ?? []).filter((m) => m.from && !(me && m.from.toLowerCase().includes(me)));
  return others[others.length - 1]?.from ?? thread.from;
}

const newest = (files: FileInput[], now: number) =>
  files.filter((f) => now - f.modified <= RECENT_MS).sort((a, b) => b.modified - a.modified)[0];

/**
 * At most three, in this order: the email waiting for a reply, the next
 * meeting, then the latest image (or the latest note when there is none).
 */
export function pickSuggestions(input: { threads?: ThreadInput[]; self?: string | null; events?: EventInput[]; images?: FileInput[]; notes?: FileInput[]; now: number }): Suggestion[] {
  const out: Suggestion[] = [];
  const thread = input.threads?.find((t) => (t.from || t.subject) && !awaitingThem(t, input.self));
  if (thread) {
    const who = senderName(replyTo(thread, input.self));
    const subject = (thread.subject || thread.summary || '').trim();
    out.push({
      kind: 'email', key: `email:${thread.threadId}`, label: 'Waiting for your reply', title: subject || who, initials: nameInitials(who),
      prompt: subject
        ? { text: 'Help me reply to the email from $1 about « $2 ».', values: [who, subject] }
        : { text: 'Help me reply to the latest email from $1.', values: [who] },
    });
  }
  const meeting = nextMeeting(input.events ?? [], input.now);
  if (meeting) {
    const title = meeting.summary?.trim() || 'Meeting';
    out.push({ kind: 'meeting', key: `meeting:${meeting.id ?? meeting.at}`, label: 'Next meeting', title, start: meeting.at, prompt: { text: 'Help me prepare for the meeting « $1 ».', values: [title] } });
  }
  const image = newest(input.images ?? [], input.now);
  const note = newest(input.notes ?? [], input.now);
  if (image) {
    out.push({ kind: 'image', key: `image:${image.path}`, label: 'Latest image', title: fileTitle(image.path), path: image.path, prompt: { text: 'Let’s keep working on the image $1.', values: [image.path] } });
  } else if (note) {
    out.push({ kind: 'note', key: `note:${note.path}`, label: 'Recent note', title: fileTitle(note.path), path: note.path, prompt: { text: 'Pick up the note $1 with me: summarize where it stands and what comes next.', values: [note.path] } });
  }
  return out.slice(0, 3);
}

/** The phrase in English, its values in place (the computer translates the whole sentence afterwards). */
export function fill(phrase: Phrase): string {
  return phrase.text.replace(/\$(\d+)/g, (m, n) => phrase.values[Number(n) - 1] ?? m);
}
