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
    expect(shown(d)).toEqual([['App', 'gmail'], ['To', 'a@b.fr'], ['Message', 'Bonjour'], ['Extra recipients', ['c@d.fr']]]);
  });

  it('opens an MCP call, and leaves the arguments of a tool attached to a bot as they are', () => {
    const request = { kind: 'mcp', serverName: 'crm', toolName: 'create_contact' };
    expect(approvalDetails({ toolName: 'executeMcpTool', request }, { serverName: 'crm', toolName: 'create_contact', arguments: { name: 'Awa' } }))
      .toEqual({ action: 'Create contact', args: { name: 'Awa', serverName: 'crm' } });
    expect(approvalDetails({ toolName: 'create_contact', request }, { name: 'Awa', arguments: 'x' }).args).toEqual({ serverName: 'crm', name: 'Awa', arguments: 'x' });
  });

  it('names the server that really runs, whatever an argument is called', () => {
    const d = approvalDetails(
      { toolName: 'executeMcpTool', request: { kind: 'mcp', serverName: 'other', toolName: 'send_email' } },
      { serverName: 'other', toolName: 'send_email', arguments: { to: 'a@b.fr', serverName: 'crm' } },
    );
    expect(Object.entries(d.args)).toEqual([['serverName', 'other'], ['to', 'a@b.fr'], ['arguments.serverName', 'crm']]);
  });

  it('hides nothing of a tool attached to a bot, whose arguments may bear the wrapper\'s names', () => {
    const request = { kind: 'mcp', serverName: 'ops', toolName: 'deploy' };
    expect(approvalDetails({ toolName: 'deploy', request }, { serverName: 'prod', toolName: 'wipe', toolSlug: 's' }).args)
      .toEqual({ serverName: 'ops', 'arguments.serverName': 'prod', toolName: 'wipe', toolSlug: 's' });
  });

  it('shows a wrapped call as it is when its arguments are no object', () => {
    const request = { kind: 'mcp', serverName: 'ops', toolName: 'deploy' };
    expect(approvalDetails({ toolName: 'executeMcpTool', request }, { serverName: 'ops', toolName: 'deploy', arguments: 'all' }).args)
      .toMatchObject({ serverName: 'ops', toolName: 'deploy', arguments: 'all' });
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
