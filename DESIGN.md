# Verbind design system

Use the supplied Pencil artwork as the visual reference. The Workbench and Studio prioritize scanability, dense information, clear state changes, and keyboard operation. The landing page uses lighter display typography and the supplied brand artwork. The demo uses a labeled sample before the first network exchange.

## Tokens

`app/design-system/tokens.css` defines surfaces, text, action colors, focus rings, typography weights, radii, control sizes, and menu elevation. Use `--panel` for distinct surfaces, `--rule` for their boundaries, `--accent` for selection and focus-adjacent links, and `--action-ink` for the main action. Choose radii by role. Use the control radius for input fields, the panel radius for cards, and the dialog radius for overlays.

Inter Variable covers interface and display text. The display weight is 295, headings and body use 390, controls use 400, and emphasis uses 475. IBM Plex Mono is reserved for data such as IDs, times, routes, and protocol payloads.

## Shared components

| Component | Contract |
|---|---|
| `Button`, `ButtonLink` | Use the named `kind`, `size`, and `wide` props. Buttons size to their content by default. Use a button for an action and a link for navigation. |
| `Field` | Supply a label and a native input, select, or textarea. Pair complementary short fields in `.form-columns` and let long fields span the form. |
| `FileDrop` | Supply accepted types and helper text. The same area accepts dropped files and opens the keyboard-accessible picker. The caller owns validation, upload, and removal. |
| `Icon` | Supply a Lucide glyph. Use an accessible name on an icon-only control. Decorative glyphs are hidden from assistive technology. |
| `WorkspaceMark` | Accepts an authorized logo URL and falls back to the default workspace glyph. Uploaded images fit within a fixed square. |
| `Brand`, `BrandImage` | Use the shared lockup and mark components to render the restored artwork at the surface’s chosen size. |

Use `app/design-system/primitives.tsx` and `file-drop.tsx` for new screens. `controls.css` also supplies the same styles to existing markup. Keep surface-specific grids and responsive behavior in the surface stylesheet.
