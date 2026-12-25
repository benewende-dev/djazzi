import { describe, expect, it } from 'vitest';
import { approvalDetails, argumentLabel } from '../assets/mobile/approval-details.js';

const shown = (d: { args: Record<string, unknown> }) => Object.entries(d.args).map(([name, value]) => [argumentLabel(name), value]);

describe('what the phone\'s approval card says', () => {
  it('shows whom an email goes to and its subject', () => {
    const d = approvalDetails({ toolName: 'gmail_send', request: { kind: 'tool', toolName: 'gmail_send' } }, { subject: 'Votre facture', to: 'client@example.com' });
    expect(d.action).toBe('Send an email');
    expect(shown(d)).toEqual([['To', 'client@example.com'], ['Subject', 'Votre facture']]);
  });

  it('opens a Composio call: the arguments are inside its own', () => {
    const d = approvalDetails(
      { toolName: 'composio-execute-tool', request: { kind: 'composio', toolkitSlug: 'gmail', toolSlug: 'GMAIL_SEND_EMAIL' } },
      { toolkitSlug: 'gmail', toolSlug: 'GMAIL_SEND_EMAIL', arguments: { body: 'Bonjour', recipient_email: 'a@b.fr', extra_recipients: ['c@d.fr'] } },
    );
    expect(d.action).toBe('Send an email');
    expect(shown(d)).toEqual([['To', 'a@b.fr'], ['Message', 'Bonjour'], ['App', 'gmail'], ['Extra recipients', ['c@d.fr']]]);
  });

  it('opens an MCP call, and leaves the arguments of a tool attached to a bot as they are', () => {
    const request = { kind: 'mcp', serverName: 'crm', toolName: 'create_contact' };
    expect(approvalDetails({ toolName: 'executeMcpTool', request }, { serverName: 'crm', toolName: 'create_contact', arguments: { name: 'Awa' } }))
      .toEqual({ action: 'Create contact', args: { name: 'Awa', serverName: 'crm' } });
    expect(approvalDetails({ toolName: 'create_contact', request }, { name: 'Awa', arguments: 'x' }).args).toEqual({ name: 'Awa', arguments: 'x' });
  });

  it('shows a command whole, and the files as the checker resolved them', () => {
    expect(approvalDetails({ toolName: 'executeCommand', request: { kind: 'command' } }, { cwd: '/x', command: 'rm -rf build' }))
      .toEqual({ action: 'Run a command', args: { command: 'rm -rf build', cwd: '/x' } });
    expect(approvalDetails({ toolName: 'file-remove', request: { kind: 'file', operation: 'delete', paths: ['/home/a.txt'], pathPrefix: '/home' } }, { path: '~/a.txt' }))
      .toEqual({ action: 'Delete a file', args: { path: '/home/a.txt' } });
  });

  it('does not call every « send » an email, and survives a call without arguments', () => {
    expect(approvalDetails({ toolName: 'slack_send_message' }, undefined)).toEqual({ action: 'Slack send message', args: {} });
    expect(approvalDetails({ toolName: 'GMAIL_SEND_DRAFT' }, { draft_id: 'd1' })).toEqual({ action: 'Gmail send draft', args: { draft_id: 'd1' } });
  });
});
