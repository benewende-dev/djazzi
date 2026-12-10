import { describe, expect, it } from 'vitest';
import { FR } from '../src/i18n/fr.js';
import { translate } from '../src/i18n/translate.js';
import { awaitingThem, fill, fileTitle, nameInitials, nextMeeting, pickSuggestions, senderName } from '../assets/mobile/home-suggestions.js';

const NOW = Date.parse('2026-12-08T09:00:00Z');
const H = 3600_000;

describe('home suggestions', () => {
  it('reads the sender and its initials', () => {
    expect(senderName('"Jane Doe" <jane@example.com>')).toBe('Jane Doe');
    expect(senderName('billing@example.com')).toBe('billing');
    expect(nameInitials('Jane Doe')).toBe('JD');
    expect(nameInitials('billing')).toBe('BI');
    expect(nameInitials('')).toBe('·');
  });

  it('names a file by its title', () => {
    expect(fileTitle('knowledge/Projects/launch-plan.md')).toBe('launch plan');
    expect(fileTitle('generated_images/poster_v2.png')).toBe('poster v2');
    expect(fileTitle('generated_images/chat-roux-1796519658560-3c6009.png')).toBe('chat roux');
  });

  it('finds the next meeting, the declined, cancelled, past and far ones aside', () => {
    const at = (h: number) => ({ dateTime: new Date(NOW + h * H).toISOString() });
    const next = nextMeeting([
      { id: 'past', summary: 'Past', start: at(-1) },
      { id: 'cancelled', summary: 'Cancelled', status: 'cancelled', start: at(1) },
      { id: 'declined', summary: 'Declined', start: at(2), attendees: [{ self: true, responseStatus: 'declined' }] },
      { id: 'far', summary: 'Far', start: at(24 * 5) },
      { id: 'later', summary: 'Later', start: at(5) },
      { id: 'soon', summary: 'Soon', start: at(3) },
    ], NOW);
    expect(next?.id).toBe('soon');
  });

  it('puts the email, the meeting, then the image before the note', () => {
    const list = pickSuggestions({
      threads: [{ threadId: 't1', from: 'Jane Doe <jane@example.com>', subject: 'Quote for March' }],
      events: [{ id: 'e1', summary: 'Weekly review', start: { dateTime: new Date(NOW + 2 * H).toISOString() } }],
      images: [{ path: 'generated_images/poster.png', modified: NOW - H }],
      notes: [{ path: 'knowledge/plan.md', modified: NOW }],
      now: NOW,
    });
    expect(list.map((s) => s.kind)).toEqual(['email', 'meeting', 'image']);
    expect(fill(list[0].prompt)).toBe('Help me reply to the email from Jane Doe about « Quote for March ».');
  });

  it('skips a thread the person already answered, and replies to the last other writer', () => {
    const me = 'me@example.com';
    const answered = { threadId: 'a', from: 'Jane Doe <jane@example.com>', subject: 'Done', messages: [{ from: 'Jane Doe <jane@example.com>' }, { from: 'Me <me@example.com>' }] };
    const open = { threadId: 'b', from: 'Me <me@example.com>', subject: 'Quote', messages: [{ from: 'Me <me@example.com>' }, { from: 'John Roe <john@example.com>' }] };
    expect(awaitingThem(answered, me)).toBe(true);
    expect(awaitingThem(open, me)).toBe(false);
    // Unknown address: nothing is hidden.
    expect(awaitingThem(answered, null)).toBe(false);
    const [first] = pickSuggestions({ threads: [answered, open], self: me, now: NOW });
    expect(first.key).toBe('email:b');
    expect(fill(first.prompt)).toBe('Help me reply to the email from John Roe about « Quote ».');
  });

  it('falls back to the recent note, and to nothing when all is old', () => {
    const old = NOW - 30 * 24 * H;
    expect(pickSuggestions({ notes: [{ path: 'knowledge/plan.md', modified: NOW - H }], now: NOW }).map((s) => s.kind)).toEqual(['note']);
    expect(pickSuggestions({ images: [{ path: 'generated_images/a.png', modified: old }], notes: [{ path: 'knowledge/a.md', modified: old }], now: NOW })).toEqual([]);
  });

  it('has every label and prompt in French', () => {
    const list = pickSuggestions({
      threads: [{ threadId: 't1', from: 'jane@example.com' }, { threadId: 't2', from: 'x', subject: 's' }],
      events: [{ start: { dateTime: new Date(NOW + H).toISOString() } }],
      images: [{ path: 'generated_images/a.png', modified: NOW }],
      now: NOW,
    });
    const note = pickSuggestions({ notes: [{ path: 'knowledge/a.md', modified: NOW }], now: NOW });
    for (const s of [...list, ...note]) {
      expect(translate(FR, s.label)).toBeTruthy();
      expect(translate(FR, fill(s.prompt))).toBeTruthy();
    }
    expect(translate(FR, 'Meeting')).toBeTruthy();
  });
});
