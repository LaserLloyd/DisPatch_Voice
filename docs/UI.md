# DisPatch_Voice: how the interface works

## This app (written by hand)

Not written yet: where the pages, styles and scripts are, what serves them, what only this app has, and how to test it.

<!-- themeforge:start 2.4.0, generated: change ThemeForge, not this -->
## Shared parts in this repository

Copied from ThemeForge 2.4.0 into `src/dispatch_voice/static/ui-theme/`. **Never edit files there.**

| Part | Use it for | Directions |
|---|---|---|
| core | themes, buttons, fields, lists, dialogs, menus, toasts, settings | `src/dispatch_voice/static/ui-theme/parts/core.md` |
| stage | a character in a circle that listens, thinks and talks, from a picture or a rig | `src/dispatch_voice/static/ui-theme/parts/stage.md` |
| rigs | two ready characters for the stage: a person and a pixel frog | `src/dispatch_voice/static/ui-theme/parts/rigs.md` |
| animals | eleven more characters for the stage: owl, penguin, tortoise, bee, bat, octopus, lobster, duck, cat, dog, robot | `src/dispatch_voice/static/ui-theme/parts/animals.md` |

This app carries only these files of core: `README.md`.

- Read the one page above that you need, never the scripts and stylesheets themselves.
- Something else needed? `src/dispatch_voice/static/ui-theme/parts/index.md` lists every part; add its name to `parts` in `forgeui.json`.
- Colours, sizes and order on the page: only the `var(--...)` names in `core.md`.
- Wrong in a shared part? Fix it in ThemeForge, then refresh. Needed only here? This app's own files.
- `python scripts/themeforge/check.py`: finds a copied file that was edited, is missing or is out of date.
- Update: `python -m forgeui refresh <this folder>` from a ThemeForge checkout. Undo: revert that one commit. `forgeui.lock.json` says what is here.
<!-- themeforge:end -->
