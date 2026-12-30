/**
 * Support this ministry, as a page of its own.
 *
 * It is on the menu because that is where somebody goes looking for it — a
 * person who has decided to give does not think "that will be under About".
 * It stays on About as well, where it answers a different question: who makes
 * this, and how is it paid for.
 *
 * One component renders both, because both are solicitations and both
 * therefore carry the Florida disclosure. See `SupportMinistry`.
 */

import { SupportMinistry } from '../components/SupportMinistry';
import { MINISTRY_NAME, MINISTRY_PLACE, TAX_STATUS } from '../lib/ministry';

export default function SupportView() {
  return (
    <div className="space-y-4">
      <h1 className="font-serif text-2xl font-semibold tracking-tight">Support this ministry</h1>
      <p className="measure text-sm leading-relaxed text-ink-soft">
        My Life With Christ is a ministry of {MINISTRY_NAME}, {MINISTRY_PLACE}. {TAX_STATUS}
      </p>
      <SupportMinistry />
    </div>
  );
}
