// DJAZZI(24/11/2026): the orb's own types, cut from thinking-orbs' src/types.ts
// (its React canvas props stay upstream: Djazzi draws the orb itself, in
// thinking-orb.tsx and thinking-orb.native.tsx). See ./README.md.
// 30/11/2026: the states stay; drawings.ts draws them for Djazzi.

/** What the agent is doing, as an orb (drawings.ts); `breathing` is drawn as `solving`. */
export type OrbState = 'working' | 'searching' | 'solving' | 'listening' | 'connecting' | 'weaving' | 'composing' | 'breathing' | 'shaping';

/** 64 (an avatar) and 20 (next to text) are two tuned designs, not one scaled: the small one has fewer, bigger dots. */
export type OrbSize = 64 | 20;

/** `auto` follows the page (a `.dark` ancestor, then the system). */
export type OrbTheme = 'auto' | 'dark' | 'light';
