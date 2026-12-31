# DisPatch_Voice: how the interface works

## This app (written by hand)

DisPatch serves `src/dispatch_voice/static/` under `/ext/voice/` and only the file types on its
list; the pages live inside DisPatch's shell and use its theme and its `window.UIComponents`. The add-on
carries only ThemeForge *parts*, no core (`files` in `forgeui.json`), and the voice chat screen loads
them itself (`static/drive-stage.js`, see `docs/voice-chat/client.md`). Tests: `tests/README.md`.

<!-- themeforge:start 2.6.3, generated: change ThemeForge, not this -->
## Shared parts in this repository

Copied from ThemeForge 2.6.3 into `src/dispatch_voice/static/ui-theme/`. **Never edit files there.**

| Part | Use it for | Directions |
|---|---|---|
| core | themes, buttons, fields, lists, dialogs, menus, toasts, settings | `src/dispatch_voice/static/ui-theme/parts/core.md` |
| stage | a character in a circle that listens, thinks and talks, from a picture or a rig | `src/dispatch_voice/static/ui-theme/parts/stage.md` |
| rigs | two ready characters for the stage: a person and a pixel frog | `src/dispatch_voice/static/ui-theme/parts/rigs.md` |
| animals | eleven more characters for the stage: owl, penguin, tortoise, bee, bat, octopus, lobster, duck, cat, dog, robot | `src/dispatch_voice/static/ui-theme/parts/animals.md` |
| lips | mouth shapes read from the voice itself, for speech without word timings | `src/dispatch_voice/static/ui-theme/parts/lips.md` |
| hearing | mouth shapes heard in a voice by a small network, for a clip without times or a live voice | `src/dispatch_voice/static/ui-theme/parts/hearing.md` |
| menus | menus from a list, right-click menus, search and pick, a command palette, shortcuts | `src/dispatch_voice/static/ui-theme/parts/menus.md` |
| voice | a microphone button: hold or press, a moving line, a pause ends it, and the words go into the field; the recogniser is yours | `src/dispatch_voice/static/ui-theme/parts/voice.md` |

This app carries only these files of core: `README.md`.

- Read the one page above that you need, never the scripts and stylesheets themselves.
- Something else needed? `src/dispatch_voice/static/ui-theme/parts/index.md` lists every part; add its name to `parts` in `forgeui.json`.
- Colours, sizes and order on the page: only the `var(--...)` names in `core.md`.
- Wrong in a shared part? Fix it in ThemeForge, then refresh. Needed only here? This app's own files.
- `python scripts/themeforge/check.py`: finds a copied file that was edited, is missing or is out of date.
- Update: `python -m forgeui refresh <this folder>` from a ThemeForge checkout or the installed package. Undo: revert that one commit. `forgeui.lock.json` says what is here.
<!-- themeforge:end -->
