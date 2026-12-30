/**
 * The row that holds two equal actions, and what makes it stack.
 *
 * jsdom computes no layout, so this does not claim the buttons are the same
 * width on screen — `tests/e2e/sermon-layout.spec.ts` measures that in a real
 * browser at three text sizes. What this holds is the rule itself, which is the
 * part that gets quietly replaced: the row stacks on the width the WORDS need,
 * expressed in `rem`, and not on a screen-size breakpoint.
 *
 * That distinction is the whole reason the component exists. A `sm:` breakpoint
 * looks identical in a screenshot of a phone and a desktop, and fails exactly
 * where it matters — a reader at 200% text on a wide screen, whose words no
 * longer fit and whose screen is not small.
 */

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ActionRow, Button } from './ui';
import { ACTION_ROW } from './styles';

afterEach(cleanup);

const row = () => screen.getByTestId('row');

describe('ActionRow', () => {
  it('lays its children out as equal columns', () => {
    render(
      <ActionRow data-testid="row">
        <Button>One</Button>
        <Button>Two</Button>
      </ActionRow>,
    );
    const columns = row().className.match(/grid-cols-\[([^\]]+)\]/)?.[1];
    expect(columns, 'the row no longer sets its own columns').toBeTruthy();
    // 1fr each: whatever the count, the columns are equal. A fixed first column
    // or an `auto` would give one action more room than the other.
    expect(columns).toContain('1fr');
    expect(row().className).toContain('grid');
  });

  it('stacks on the width the words need, in ch, not on a breakpoint', () => {
    render(
      <ActionRow data-testid="row">
        <Button>One</Button>
      </ActionRow>,
    );
    const className = row().className;
    expect(className).toMatch(/repeat\(auto-fit,minmax\(min\(\d+(\.\d+)?ch,100%\),1fr\)\)/);
    // The cap is load-bearing: a bare rem floor is a floor, so on a container
    // narrower than it the column keeps the floor and hangs off the screen.
    expect(className, 'the floor lost its container cap').toContain('100%');
    // The failure this guards: swapping the rule for `sm:grid-cols-2`, which
    // reads the screen instead of the text and so never stacks for a reader at
    // 200% text on a laptop.
    //
    // And the unit matters as much as the rule. `auto-fit` counts columns from
    // the floor, never from the text, so a floor narrower than the longest
    // label squeezes it onto two lines instead of stacking the row. A `rem`
    // floor was measured on macOS, was correct there, and wrapped both labels
    // on CI's Linux font; `ch` tracks the font that is actually rendering.
    expect(className, 'the floor stopped tracking the font').toContain('ch,');
    expect(className, 'a screen-size breakpoint came back').not.toMatch(/\b(sm|md|lg|xl):/);
    // And the element really wears the design system's rule, not a copy of it.
    expect(className.startsWith(ACTION_ROW)).toBe(true);
  });

  it('gives a single child the whole row', () => {
    render(
      <ActionRow data-testid="row">
        <Button>Only</Button>
      </ActionRow>,
    );
    expect(row().children).toHaveLength(1);
    // auto-fit, not auto-fill: with one child auto-fill would leave an empty
    // second column and the button would sit beside a gap.
    expect(row().className).toContain('auto-fit');
    expect(row().className).not.toContain('auto-fill');
  });

  it('passes a caller class through without losing its own', () => {
    render(
      <ActionRow data-testid="row" className="mt-4">
        <Button>One</Button>
      </ActionRow>,
    );
    expect(row().className).toContain('mt-4');
    expect(row().className).toContain('grid');
  });
});
