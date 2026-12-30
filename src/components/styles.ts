/**
 * The shared visual vocabulary, as class strings.
 *
 * Separate from `ui.tsx` for two reasons. The mechanical one is that a module
 * exporting both components and plain functions breaks React Fast Refresh, and
 * the lint rule says so. The real one is that these are the design system
 * itself: a view that needs a card surface but not a `<Card>` should be able to
 * reach for the same tokens rather than re-typing a background, a border and a
 * radius — which is how two shades of the same surface came to sit side by side
 * on components meant to look identical.
 *
 * Colours here are all semantic tokens from index.css, so none of them carries
 * a `dark:` variant: one class follows the theme by itself.
 */

/**
 * Visible focus, named against the page rather than inherited.
 *
 * `outline-current` is right for ordinary text and wrong for a filled control:
 * a control whose own ink matches the page behind it draws a ring nobody can
 * see, which is a 2.4.7 failure.
 */
export const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current';

/** One card surface, used by every panel in the app. */
export const SURFACE = 'rounded-card border border-line bg-surface';

/** The same surface, when the whole card is a link or a button. */
export const SURFACE_INTERACTIVE = `${SURFACE} transition-colors hover:bg-raised ${FOCUS}`;

/**
 * Every control that takes typing or a choice. One height, one radius.
 *
 * Split into a base and its spacing so a tighter variant can be *chosen*
 * rather than overridden. Appending `px-2` to a string that already says
 * `px-3` does not win: both sit in the utilities layer and the cascade decides
 * between them by their order in the generated stylesheet, not by their order
 * in the class attribute. The focus bar was written that way and rendered at
 * the full padding — the same trap the card helper below exists to avoid, and
 * it cost the bar 16px of a 240px line at 200% text.
 */
const CONTROL_BASE =
  'block w-full min-w-0 max-w-full min-h-11 rounded-control border border-line-strong bg-surface text-ink';

export const CONTROL = `${CONTROL_BASE} px-3 py-2 text-base`;

/**
 * The same control, tightened for a bar rather than a form.
 *
 * Only the horizontal padding changes. The height — and with it the touch
 * target — is the shared `min-h-11`, because a compact bar is a narrower place
 * to put a control, not a smaller thing to hit.
 */
export const CONTROL_COMPACT = `${CONTROL_BASE} px-2 py-2 text-sm`;

/**
 * The classes for one card, tone included — never a base plus an override.
 *
 * That distinction is the whole reason this is a function. Appending
 * `bg-accent-soft` after a string already containing `bg-surface` does NOT win:
 * both are background utilities, and Tailwind decides between them by their
 * order in the generated stylesheet, not by their order in the class attribute.
 * The featured card on the front page was written that way and rendered with
 * the ordinary surface colour — looking, once again, like the other three.
 *
 * So the tone is chosen once and exactly one background class is emitted.
 */
export function cardClasses({
  featured = false,
  interactive = false,
}: { featured?: boolean; interactive?: boolean } = {}): string {
  const tone = featured
    ? `border-accent bg-accent-soft${interactive ? ' hover:brightness-[0.97]' : ''}`
    : `border-line bg-surface${interactive ? ' hover:bg-raised' : ''}`;
  return `rounded-card border ${tone}${interactive ? ` transition-colors ${FOCUS}` : ''}`;
}

/**
 * Equal-width actions in a row, stacking when the words stop fitting.
 *
 * `auto-fit` with a `minmax` floor, deliberately instead of a breakpoint. A
 * breakpoint asks how wide the SCREEN is, which is the wrong question: the row
 * must stack for a reader at 200% text on a laptop exactly as it does on a
 * narrow phone.
 *
 * The floor is in `ch`, and that unit is the whole point. `auto-fit` decides
 * how many columns to make from the FLOOR, never from the text — so a floor
 * smaller than the longest label does not stack the row, it squeezes the label
 * onto two lines. The floor therefore has to be at least as wide as the words,
 * in whatever font is actually rendering them, and `ch` is the only unit that
 * tracks that. A `rem` floor was tried first: 10rem was measured in a browser
 * on macOS and was correct there, and CI on Linux — with a wider fallback font
 * — wrapped both labels. The length was right about one machine and wrong
 * about the rule.
 *
 * 17ch was measured against the longest label this row once held, "Import
 * church notes", which needed 16.64ch of the row's own font. The owner
 * shortened that label to "Import notes" on 2026-12-30 — in their words, "use
 * 'Import notes' so both buttons fit side by side" — and the floor was left at
 * 17ch, which quietly kept the row stacked on a phone anyway. The label was
 * the half of the problem made of words; this is the other half.
 *
 * 14ch, measured rather than guessed, on a 390px phone:
 *
 *   row 350px, gap 12px
 *   "Import notes"  85px of text + 34px of padding and border = 119px
 *   "Scan notes"    74px + 34px = 108px
 *   the row's own font is 16px, so 119px is 11.5ch
 *
 * 14ch is 145px, a fifth wider than the longest label needs, and that margin
 * is for a wider font on another machine — the mistake a `rem` floor made
 * once already. Two columns then want 2 × 145 + 12 = 302px of the 350 a phone
 * gives, and the columns they actually get are 169px each.
 *
 * At 320px the row is 280px, 302 does not fit, and it stacks — the honest
 * answer at that width rather than two squeezed columns.
 * `tests/e2e/sermon-layout.spec.ts` re-measures at four widths and at 200%
 * text, and fails if a label ever wraps or if a phone stops showing the two
 * side by side.
 *
 * `1fr` columns, so the actions are the same width whatever they are called,
 * and `auto-fit` rather than `auto-fill`, so a single action fills the row
 * instead of sitting beside an empty column.
 *
 * `min(14ch, 100%)` rather than a bare `14ch`, and this is not a detail. A
 * minmax floor is a floor: when the container is narrower than it, the column
 * keeps the floor and overflows. At 200% text the floor is wider than a
 * phone's content column, and the row pushed itself off the side of the
 * screen — a 1.4.10 reflow failure, reported identically by `reflow.spec.ts`.
 * Capping the floor at the container's own width keeps one column that fits.
 */
export const ACTION_ROW =
  'grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(14ch,100%),1fr))]';
