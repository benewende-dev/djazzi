import { describe, it, expect, beforeEach, vi } from 'vitest';

let mockSettings: Record<string, unknown> = {};

vi.mock('./app_settings.js', () => ({
  loadAppSettings: vi.fn(() => mockSettings),
  saveAppSettings: vi.fn((patch: Record<string, unknown>) => {
    mockSettings = { ...mockSettings, ...patch };
  }),
}));

import { isEmailSectionEnabled, loadSidebarSections, setSidebarSection } from './sidebar_sections.js';

describe('sidebar sections', () => {
  beforeEach(() => { mockSettings = {}; });

  // DJAZZI(24/12/2026): Email is always in Djazzi's sidebar, so mail syncs without a switch.
  it('syncs the mail unless it was turned off', () => {
    expect(loadSidebarSections()).toEqual({ todo: false, projects: false, agents: false, apps: false, email: true });
    expect(isEmailSectionEnabled()).toBe(true);
    setSidebarSection('email', false);
    expect(isEmailSectionEnabled()).toBe(false);
  });

  it('persists one section without touching the others or other settings', () => {
    mockSettings = { telemetryOptOut: true };
    expect(setSidebarSection('email', true)).toMatchObject({ email: true, todo: false });
    expect(isEmailSectionEnabled()).toBe(true);
    setSidebarSection('apps', true);
    expect(loadSidebarSections()).toEqual({ todo: false, projects: false, agents: false, apps: true, email: true });
    expect(mockSettings.telemetryOptOut).toBe(true);
  });

  it('treats a hand-edited, malformed value as the default', () => {
    mockSettings = { sidebarSections: { email: 'yes', todo: true, bogus: true } };
    expect(loadSidebarSections()).toEqual({ todo: true, projects: false, agents: false, apps: false, email: true });
  });
});
