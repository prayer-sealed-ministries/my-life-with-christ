/**
 * The phone's navigation: five destinations, along the bottom.
 *
 * Below `md` this is the navigation. The header's own nav row is hidden there
 * and always has been — a phone reached everything through the hamburger, which
 * meant two taps to the journal and two to the Bible, on the device where
 * almost all of this app's writing happens.
 *
 * Five and no more, because the bar has to hold five labels at 320px with the
 * reader's own text size doubled. "More" is the hamburger, kept as the way to
 * the other nine destinations rather than removed — nothing becomes
 * unreachable, it simply stops being first.
 *
 * Bottom rather than top for the ordinary reason: a thumb reaches the bottom of
 * a phone and does not reach the top of one. `safe-bottom` keeps it clear of
 * the home indicator, which otherwise sits on top of the middle tab.
 *
 * The labels are always visible. An icon-only bar saves a line of height and
 * costs every reader who does not already know what the icons mean, which on a
 * first visit is all of them.
 */

import type { ReactNode } from 'react';

import { Link, type Route } from './router';
import { FOCUS } from '../components/styles';

export interface TabDestination {
  route: Route;
  label: string;
  icon: ReactNode;
}

/** Line art, sized in `em` so it grows with the reader's text. */
function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false"
      className="size-[1.4em]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

export const TABS: TabDestination[] = [
  {
    route: { name: 'home' },
    label: 'Home',
    icon: <Glyph><path d="M3 9l7-6 7 6" /><path d="M5 8v9h10V8" /></Glyph>,
  },
  {
    route: { name: 'write' },
    label: 'Write',
    icon: <Glyph><path d="M3 17l4-1 9-9-3-3-9 9z" /><path d="M13 4l3 3" /></Glyph>,
  },
  {
    route: { name: 'timeline' },
    label: 'My Journal',
    icon: <Glyph><path d="M5 3h10v14H5z" /><path d="M8 3v14" /></Glyph>,
  },
  {
    route: { name: 'browse' },
    label: 'Bible',
    icon: <Glyph><path d="M4 4h5a2 2 0 012 2v10a2 2 0 00-2-2H4z" /><path d="M16 4h-5a2 2 0 00-2 2v10a2 2 0 012-2h5z" /></Glyph>,
  },
];

export interface BottomTabsProps {
  /** Which destination is current, for `aria-current`. */
  isCurrent: (route: Route) => boolean;
  /** The "More" control — the existing menu, rendered as the fifth tab. */
  more: ReactNode;
}

export function BottomTabs({ isCurrent, more }: BottomTabsProps) {
  return (
    <nav
      aria-label="Main"
      className="safe-bottom safe-sides fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface md:hidden"
    >
      <ul className="mx-auto flex max-w-3xl items-stretch">
        {TABS.map((tab) => {
          const current = isCurrent(tab.route);
          return (
            <li key={tab.label} className="min-w-0 flex-1">
              <Link
                to={tab.route}
                aria-current={current ? 'page' : undefined}
                /*
                  `min-h-14` rather than `min-h-11`: the target is the whole
                  column, and a bar a thumb has to aim at is not the place to
                  spend the 44px minimum exactly. The label wraps rather than
                  truncating — "My Journal" on two lines is readable, and an
                  ellipsis is not.
                */
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-center text-[0.7rem] leading-tight transition-colors ${FOCUS} ${
                  // Weight and colour together, never colour alone — and
                  // `aria-current` says it outright for anyone who hears it.
                  current ? 'font-semibold text-ink' : 'text-ink-soft hover:text-ink'
                }`}
              >
                {tab.icon}
                <span className="min-w-0 break-words">{tab.label}</span>
              </Link>
            </li>
          );
        })}
        <li className="min-w-0 flex-1">{more}</li>
      </ul>
    </nav>
  );
}
