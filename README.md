# Planet XI — phone app

Play: https://darvel-coder.github.io/planet-xi/ (Chrome on Android: ⋮ → Install app)

The game itself is made in Claude (artifact `28edf03e-9990-4300-b953-aeec13fb45a8`). This repo is the phone-app copy.

## Updating the app (for Claude)
1. Read every file of the artifact (index.html and js/*.js) into a folder, e.g. `/tmp/game`.
2. `python3 tools/build.py /tmp/game .` — rebuilds the site, adds the offline/auto-update service worker, stamps the version from `VER` in js/main.js.
3. `git add -A && git commit -m "vX.Y.Z" && git push`. GitHub Pages redeploys in ~1 minute; installed apps update the next time they open.
