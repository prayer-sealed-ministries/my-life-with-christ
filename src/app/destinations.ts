/**
 * Everywhere the application can go, in one list.
 *
 * Kept apart from the menu component for the same reason `context.ts` is kept
 * apart from `provider.tsx`: a module that exports both a component and plain
 * data breaks Fast Refresh. It also means a test can read the destinations
 * without rendering anything.
 */

import type { Route } from './router';

export interface MenuDestination {
  route: Route;
  label: string;
}

/**
 * Everything the application can reach, in the order a person meets it.
 *
 * `My Journal` is everything the reader has written. It is deliberately NOT
 * called "My Journey With Christ" — that is the lifelong book the export
 * produces, and conflating the two would make the nav promise a different
 * thing than it opens. The two words are near enough that the distinction has
 * to be kept on purpose: one is a screen, the other is an heirloom.
 */
export const PRIMARY: MenuDestination[] = [
  { route: { name: 'home' }, label: 'Home' },
  { route: { name: 'write' }, label: 'Write' },
  { route: { name: 'browse' }, label: 'Bible' },
  { route: { name: 'topics' }, label: 'Topics' },
  { route: { name: 'timeline' }, label: 'My Journal' },
  { route: { name: 'search', query: '' }, label: 'Search' },
];

export const SECONDARY: MenuDestination[] = [
  /*
     One name for one place, by the owner's rule of 2026-12-31. The menu, the
     button in Settings and the page's own heading all said something
     different — "Data & Backup", "Open Data & Backup", "Your journal" — so a
     reader tapped one name and arrived at another.
  */
  { route: { name: 'data' }, label: 'Backup & Export' },
  { route: { name: 'settings' }, label: 'Settings' },
  { route: { name: 'help' }, label: 'Help' },
  { route: { name: 'about' }, label: 'About' },
  /*
   * Its own line, by the owner's decision of 2026-12-30, and last on purpose.
   *
   * Somebody who has decided to give does not think "that will be under
   * About", so it is reachable without reading anything first. It is last
   * because the app asks for nothing: the line is there to be found, not to
   * be met on the way to Settings.
   */
  { route: { name: 'support' }, label: 'Support this ministry' },
];

