# The dot: design rules

The dot is the feedback entry point of the web SDK. Read this file before you change `sdk/js/src/edge.ts`, `panel.ts`, `point.ts` or `widget.ts`. The options are in [`sdk/js/README.md`](../sdk/js/README.md), and the values in the code are exact. This file gives the reasons.

In the code, the name is "the edge mark". Users see only the word "Feedback". They do not see the name "Agora".

## The idea

1. **It has a place.** Bottom corners belong to tab bars, timers and toasts. The side edge at 62% of the height is free in most apps. A person who knows the dot from one app finds it in the next app.
2. **It is one dot with three shapes, and each shape has one meaning.**

   | Shape | Meaning |
   |---|---|
   | A gray half dot in the edge | "Feedback is here." |
   | A disc with the glyph | "You are on it." |
   | A full orange dot, out of the edge | "A reply waits." |

3. **The person points, and does not describe.** "Point at it" lets the person press the thing that is wrong. The team reads its name.

## What is fixed

A host app cannot change these. An option for one of them breaks the idea.

| Part | Rule |
|---|---|
| Shape at rest | A half dot, 8 px wide and 16 px high, flat side on the edge. Do not use a line: it looks like a scroll thumb. |
| Shape on contact | A disc of 40 px with the glyph |
| Shape for a reply | A dot of 12 px, 4 px from the edge, `#C2410C`, with a ring in the color of the page. Shape and color change together, so color is never the only sign. |
| Orange | It means "a reply waits", and nothing else |
| Hit area | 22 px wide and 64 px high |
| Color of the half dot | The text color of the page, at the smallest opacity from 50% that gives a contrast of 3.2:1 |
| Honesty | The list "What is sent with it" is always in the panel |

The host can change the accent color, the radius, the font, the team name, the words, the theme, the height (40% to 75%) and the side of the screen. The side is for an app that has a control at the right edge.

## Behavior

- Nothing moves at rest. No pulse, no loop.
- A new reply never opens the panel. The dot turns orange, and a note shows the reply one time.
- The first note ("Problem or idea?") shows one time on each device.
- On touch, a finger that moves more than 8 px scrolls the page, and nothing opens. There is no drag from the edge, because browsers use that gesture to go back.
- With a mouse, a drag from the dot starts the point step.
- The dot goes away while the person types in the app, when the app has the full screen, and in print.
- The text of a message stays until a send succeeds. To close the panel does not delete it.
- Each page has one dot. A second mount replaces the first.
- Reply checks have no timer loop. They run after the mount, when the panel opens, and when the tab becomes visible.

## Privacy rules

These rules are promises to the users of each host app. A change that breaks one is a bug.

- The point step reads only the one element that the person picks.
- It sends a name: the label of a control or a field, or the `data-agora-label` of the host. For other content it sends only the kind, for example "Text" or "Picture".
- It never sends a value that the person typed, and it never sends the text of the content.
- The person sees the name before the send, and can remove it.
- "What is sent with it" comes from the same object that the request sends.
- The widget has no analytics.

## Motion

Use CSS transitions, not keyframes, so that a change can stop in the middle. The ease is `cubic-bezier(0.23, 1, 0.32, 1)`.

- The shape of the dot changes in 260 ms, and its color in 160 ms.
- Things leave faster than they come.
- A sheet follows the finger with no transition.
- With `prefers-reduced-motion: reduce`, only the opacity changes, in 120 ms.
- Styles for `near` and for hover need a fine pointer.

## Technical rules

- No dependency. The loader is small, and the panel is a second file that loads when a person needs it. `npm run build` checks the size of each part. Do not raise a budget: make room.
- One shadow root and one constructed style sheet, so a page with `style-src 'self'` works. Do not put `style="…"` in an HTML string. Use `style.setProperty`.
- No element in the page flow, so the layout of the host does not move.
- On a phone, measure the on-screen keyboard with `window.visualViewport`. Do not assume its height. The sheet stands on the keyboard, and its maximum height is 88% of the visible height.
- The keyboard of iOS 26 is transparent, so fill the space below the sheet with the surface color. iOS keeps the safe area inset while the keyboard is open, so do not add it to the footer then.
- If the keyboard opens, scroll to the field with the focus. The footer must not cover it.
- At rest, only passive or cheap listeners.
- Each string is a key in `AgoraWidgetLabels`. If you add a string, add it to `src/labels.ts` and to `src/locales/es.ts`.
- Check a visual change on a light page and a dark page, with a mouse and with touch, at 375 px and at 1440 px, and with the keyboard only.

## The demo of the landing page

`src/frontend/src/landing/demo/EntryPoint.tsx` draws a copy of the dot for the demo. If you change a shape or a motion here, change it there too. The glyph is in `src/frontend/src/components/MarkGlyph.tsx`.

## Swift

The Swift package has a button and a sheet, not the dot. The meaning of orange and the privacy rules are the same.
