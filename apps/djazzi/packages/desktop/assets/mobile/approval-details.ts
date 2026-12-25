// DJAZZI(25/12/2026): what an approval is about, in the phone's card. It named
// the tool alone (« gmail_send »): the person agreed to an email without seeing
// whom it went to. The action comes from the checker's request (core
// real-permission-checker.ts), the details from the tool call itself, which is
// what will run.

export interface ApprovalDetails {
  /** In English: the view translates it. */
  action: string;
  /** Every argument, the ones that say where it goes first. None is left out. */
  args: Record<string, unknown>;
}

type Bag = Record<string, unknown>;
const bag = (v: unknown): Bag => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Bag) : {});
const words = (slug: string) => slug.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().toLowerCase();
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The names these tools give the same thing, and the word the card shows. In the order it shows them. */
const LABELS: Array<[RegExp, string]> = [
  [/^(to|recipients?|recipient_email|to_email)$/i, 'To'],
  [/^cc$/i, 'Cc'],
  [/^bcc$/i, 'Bcc'],
  [/^subject$/i, 'Subject'],
  [/^(body|message|text|message_body)$/i, 'Message'],
  [/^command$/i, 'Command'],
  [/^(path|file_?path)$/i, 'Path'],
  [/^toolkitSlug$/i, 'App'],
  [/^serverName$/i, 'Server'],
];
const rank = (name: string) => {
  const i = LABELS.findIndex(([names]) => names.test(name));
  return i < 0 ? LABELS.length : i;
};

/** An argument's name as the card shows it, in English. */
export function argumentLabel(name: string): string {
  return LABELS[rank(name)]?.[1] ?? capital(words(name));
}

function actionOf(toolName: string, request: Bag): string {
  if (request.kind === 'command') return 'Run a command';
  if (request.kind === 'file' && typeof request.operation === 'string') {
    return ({ read: 'Read a file', list: 'List files', search: 'Search files', write: 'Write a file', delete: 'Delete a file' } as Record<string, string>)[request.operation] ?? capital(words(toolName));
  }
  const slug = request.kind === 'composio' && typeof request.toolSlug === 'string' ? request.toolSlug
    : request.kind === 'mcp' && typeof request.toolName === 'string' ? request.toolName
    : toolName;
  if (/^(gmail|outlook)?_?send(_an?)?(_(e?mail|message))?$/i.test(slug) && /mail|outlook/i.test(slug)) return 'Send an email';
  return capital(words(slug));
}

export function approvalDetails(pending: { toolName: string; request?: unknown }, input: unknown): ApprovalDetails {
  const request = bag(pending.request);
  const call = bag(input);
  // These two carry the real tool's arguments inside their own; what surrounds them stays shown.
  const wraps = (request.kind === 'composio' || request.kind === 'mcp') && ('toolSlug' in call || 'serverName' in call);
  const { arguments: inner, toolSlug: _slug, toolName: _name, ...around } = call;
  let args: Bag = wraps ? { ...bag(inner) } : { ...call };
  if (wraps) for (const [name, value] of Object.entries(around)) if (!(name in args)) args[name] = value;
  // Input that is no object, still being what will run.
  if (!Object.keys(args).length && input !== undefined && input !== null && typeof input !== 'object') args = { input };
  // The files the checker resolved, which a relative path in the call does not say.
  if (request.kind === 'file' && Array.isArray(request.paths) && request.paths.length) {
    delete args.path;
    args = { path: request.paths.join('\n'), ...args };
  }
  return {
    action: actionOf(pending.toolName, request),
    args: Object.fromEntries(Object.entries(args).sort(([a], [b]) => rank(a) - rank(b))),
  };
}
