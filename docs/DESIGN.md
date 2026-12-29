# The admin UI and the landing page: design rules

Read this file before you change how a page looks or behaves. The rules of the feedback entry point are in [DOT.md](DOT.md). The structure of the code is in [`src/frontend/README.md`](../src/frontend/README.md).

## Direction

**Quiet, until it is your turn.** The interface is gray. Orange has one meaning: this thread needs you.

- Do not use the signal color for decoration, links, focus rings or primary buttons.
- Status, kind and priority are gray glyphs, with a text label where there is room.
- The color of a project dot is the identity of an app, not a state.
- The primary button has the text color: dark in the light theme, light in the dark theme.

## Model

- A thread **needs you** when it is new, or when the user wrote after your last reply. The flag in the API is `unread`.
- To open a thread does not clear the flag. A reply clears it. "Handled" (`e`), Done and Declined clear it too. Planned and In progress do not, because the user still has no answer.
- The inbox has two groups: "Needs you" and "Waiting".
- A reply is public, and a note is private. The composer must always show which one you write.
- To close a thread is not the same as to reply. "Send and close" does the two.

## Tokens

The colors are CSS variables in `src/frontend/src/index.css`, for light and dark. Use a token, never a color value in a component.

- Text needs a contrast of 4.5:1. Glyphs and the borders of inputs need 3:1. Measure a new pair in the two themes.
- The font is Inter Variable. Sizes: 20 px for a page title, 14 px for a message, 13 px for UI text, 12 px for times and labels. Counts and times use tabular numbers.
- Radius: 6 px for controls, 10 px for cards, 14 px for dialogs.
- Lists and panes have no shadow. Only menus, dialogs and the reply box have one.

## Motion

- An action with the keyboard has no animation.
- A menu opens in 150 ms, and a dialog in 200 ms. They close faster.
- With `prefers-reduced-motion: reduce`, only the opacity changes.
- Hover styles need `(hover: hover) and (pointer: fine)`.

## Accessibility

- Do not show a state with color only. A row that needs you has a dot, a bold title and its group.
- Each action works with the keyboard. `?` shows the keys.
- A pointer target is 28 px or more, and 44 px on a phone.
- The focus ring is 2 px, with an offset of 2 px.

## Words

- Use simple words and full sentences. Use the same word for the same thing: "Needs you", "Handled", "Reply", "Note".
- An error says what to do next.
- No em-dash, no exclamation mark, no jargon.

## Landing page

- Each statement must be true today. Do not promise a feature. Do not show a number that nobody measured.
- The demo is scripted, and the page says so. It sends nothing. It shows only what the product does.
- The first view is complete before the script loads. `scripts/prerender.mjs` writes the page into `dist/index.html`.
- `/llms.txt` is the same page for a machine. If you change the page, change the two.
- The page loads nothing from a different origin: no font service, no embed, no script. The one exception is the analytics setting of the build ([`src/frontend/README.md`](../src/frontend/README.md#settings-of-the-build)). It is off by default, and a release never has it.
- `npm run build` checks the size of each part, the words and the demo. Do not raise a budget: make room.

## Check a change

Run the mock mode (`npm run dev:mock` in `src/frontend`). Look at the page at 1440 px and at 375 px, light and dark, and use it with the keyboard.
