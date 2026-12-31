# Backlog

Things decided to be worth doing and not being done now. Each is here because it
was looked at, not because it was thought of. Nothing below is started.

## Sharing

The app shares one saved entry at a time, and the website the same way or several
chosen ones. What sharing does not do, from the review of 2026-12-31:

- **A record of what was shared, and when.** Nobody can check later what somebody
  received. It would be a private note on this device, never sent.
- **More than one entry at a time, in the app.** A series, a week, or everything on a topic.
  Reflections, prayers and provided notes would still need choosing each time,
  and the choice is harder to show honestly across twenty entries than one.
- **A passage or a topic, from the Bible side.** Today only an entry can be sent.
- **The image of a scanned page.** Only the recognised text is kept, so this
  needs a decision about keeping images first.

Links that can be withdrawn, and groups, are a different product. See
`ADR-SHARING.md`.

## Continue this story

- **Linking two entries that both already exist.** A link is made only when the
  follow-up is written, which is also what makes a loop impossible to create.
  Joining existing entries needs a way to choose the other one and a loop check
  at that moment (`withoutLoops` in `src/lib/story.ts` already has the rule).
