# LendLoop design notes

**Idea:** a loop that closes. On the landing page a thick ring starts open and closes as you scroll, like a tool coming back to its shelf.
**Live element:** category filter on the public tool list (name + category only, no owner data).

## Tokens (app/globals.css)
- Dark theme. Ground `#0A1410`, surfaces `#13201A` / `#1C2D25` (tone steps, no borders), ink `#EAF0E8`.
- Field (full-colour sections) forest `#0E3B2C`; accent safety orange `#FF5A1F` (always with dark `--on-accent` text, never white).
- One typeface (Bricolage Grotesque). Five sizes: display, h2, title, body, small.
- Shape: buttons fully round, surfaces square. No gradients, no resting shadows, no hairlines.
- App pages (dashboard, admin) reuse the green banner (PageHero) with stat numbers and the closing ring; tools are cards, loans are rows with a coloured status bar.
- Motion: signature = ring closing on scroll. Supporting = mask-slide headline on load, clip-wipe reveals on scroll, orange sweep on row/button hover. All disabled under `prefers-reduced-motion`; content shows without JS.
