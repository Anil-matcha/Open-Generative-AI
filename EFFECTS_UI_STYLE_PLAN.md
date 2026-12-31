# Effects Page UI Style Plan

## Goal

Bring the Open-Generative-AI Effects page toward a cleaner, restrained layout while keeping OpenGen's branding, MuAPI workflow, effect catalog, generation history, and saved library.

## Style preferences

- Use `rounded-lg` for buttons, including icon buttons and category filters.
- Use `text-xs` for form labels and small section labels.
- Prefer `font-normal` and `font-medium`. Use `font-semibold` sparingly for headings or the active control. Avoid `font-bold`, `font-extrabold`, and `font-black`.
- Keep body copy at `text-sm`; keep helper text short, readable, and lower contrast.
- Use subtle one-pixel borders. Avoid heavy shadows, stacked borders, and extra decorative surfaces.
- Keep spacing compact and consistent: 16px panel padding, 8px between related controls, and 16–24px between sections.
- Use modest panel and media corners (`rounded-xl` to `rounded-2xl`); keep the button radius at `rounded-lg`.
- Keep the featured panel near 360px tall on desktop with a 320px preview stage; use an explicit stage height so the frame cannot grow from its aspect ratio and leave unused space.

## Page sections to align

1. **Creator panel** — upload area, effect picker, preview, prompt, options, request summary, and generate action.
2. **Workspace navigation** — History, Library, and How it works, with the library switcher kept compact on the same row when space allows.
3. **Featured effect** — media frame and concise effect details with the primary action aligned cleanly.
4. **Effect groups** — small category filters, restrained card captions, and consistent grid gaps.
5. **History and saved library** — video cards, counts, empty states, and actions using the same type and spacing rules.
6. **How it works** — compact step cards with clear text hierarchy and minimal decoration.

## Work sequence

1. Inspect the OpenGen Effects layout at desktop and mobile viewport sizes.
2. Audit all Effects page sections for oversized type, heavy weights, inconsistent radii, excess padding, and strong borders.
3. Apply the style preferences above consistently, starting with shared controls and then each section.
4. Recheck desktop and narrow layouts, including the creator panel, featured preview, and effect grid.
5. Review the live page and confirm the dev server compiles without errors.

## Acceptance criteria

- Buttons use `rounded-lg`; labels use `text-xs`.
- No `font-bold`, `font-extrabold`, or `font-black` remains in the Effects page styling.
- The Effects page reads as one compact workspace with a clear hierarchy and subtle borders.
- Existing sidebar code and MuAPI generation behavior remain intact.
