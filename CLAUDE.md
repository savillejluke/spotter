# Spotter · rules for Claude

Live gym set tracker for Opie. Static site, plain ES modules, no build step, no server, no API keys.

- Never write code comments. Reasons go in `NOTES.md`.
- Bump `VERSION` in `js/engine.js` on every release, then run `node tools/stamp.mjs`. It writes the version into every script and style address in both pages so phones stop using old cached files.
- Follow Opie's app design colors and rules.
- Test with the recipe in `README.md` before saying anything works. `NOTES.md` lists what is verified and what is not.
