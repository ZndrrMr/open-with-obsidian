# open-with-obsidian

Double-click any markdown file on macOS and have it open in Obsidian — even
when the file isn't part of any Obsidian vault.

Two components:

- **`OpenWithObsidian.app`** — a tiny native Swift macOS app that registers
  as a `.md` / `.markdown` / `.txt` / `.canvas` file handler and hands the
  file off to Obsidian via the `obsidian://` URL scheme.
- **`obsidian-scratch-cleanup`** — an Obsidian community plugin that lives
  in the hidden "scratch" vault used for non-vault files. It removes the
  per-file symlinks the wrapper creates when their tab closes, so the
  scratch vault never accumulates clutter.

For the full design see
[`docs/superpowers/specs/2026-05-18-open-with-obsidian-design.md`](docs/superpowers/specs/2026-05-18-open-with-obsidian-design.md).

Setup instructions live in [`docs/SETUP.md`](docs/SETUP.md) (added once the
build is in place).
