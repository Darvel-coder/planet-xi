"""Build the Planet XI phone app (PWA) from the game's files (the claude.ai artifact).
Usage: python3 tools/build.py <folder with the artifact's index.html and js/> <repo root>
Rewrites the site files in the repo root (keeps .git and tools/), then: git add -A && git commit && git push.
Reads the version from js/main.js (VER[0]) and stamps it into the service worker, so every new build updates phones."""
import sys, os, re, shutil, json, zipfile
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
here = os.path.dirname(os.path.abspath(__file__))
for n in os.listdir(out):
    if n in ('.git', 'tools', 'README.md'): continue
    p = os.path.join(out, n); shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
shutil.copy(f'{src}/index.html', out); shutil.copytree(f'{src}/js', f'{out}/js', ignore=shutil.ignore_patterns('three.min.js'))
ver = re.search(r"const VER = \[\s*\['([\d.]+)'", open(f'{src}/js/main.js').read()).group(1)
# three.js shipped with the app, so it works offline and never depends on a CDN
shutil.copy(f'{here}/three.min.js', f'{out}/js/three.min.js')
h = open(f'{out}/index.html').read()
h = re.sub(r'<script src="https://cdn\.jsdelivr\.net/npm/three@[^"]+"[^>]*></script>', '<script src="js/three.min.js"></script>', h, count=1)
h = re.sub(r"<script>if\(!window\.THREE\)document\.write\([^\n]*?</script>\n?", '', h)
assert h.count('js/three.min.js') == 1 and 'unpkg.com/three' not in h and 'jsdelivr.net/npm/three' not in h, 'three.js tags changed'
head = ('<link rel="manifest" href="manifest.json">\n<meta name="theme-color" content="#5b35c8">\n'
        '<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-capable" content="yes">\n'
        '<link rel="apple-touch-icon" href="icons/icon-192.png">\n<link rel="icon" href="icons/icon-192.png">\n')
h = h.replace('</title>', '</title>\n' + head, 1)
reg = ("<script>/* phone app: keep a copy for offline play and pick up new versions by itself */"
       "if('serviceWorker' in navigator)addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').then(r=>{r.update().catch(()=>{});"
       "r.addEventListener('updatefound',()=>{const w=r.installing;if(w)w.addEventListener('statechange',()=>{if(w.state==='activated'&&navigator.serviceWorker.controller)location.reload()})})}).catch(()=>{})});</script>\n")
h = h.replace('</body>', reg + '</body>', 1)
open(f'{out}/index.html', 'w').write(h)
# icons
os.makedirs(f'{out}/icons', exist_ok=True)
logo = Image.open(f'{here}/logo.png').convert('RGBA')
for n in (192, 512): logo.resize((n, n), Image.LANCZOS).save(f'{out}/icons/icon-{n}.png')
bg = logo.getpixel((70, 256))[:3]
for n in (192, 512):
    m = Image.new('RGBA', (n, n), bg + (255,)); k = int(n * .84); m.alpha_composite(logo.resize((k, k), Image.LANCZOS), ((n - k) // 2, (n - k) // 2)); m.save(f'{out}/icons/maskable-{n}.png')
json.dump({"name": "Planet XI", "short_name": "Planet XI", "description": "Arcade football between planets.", "id": "./", "start_url": "./", "scope": "./",
           "display": "fullscreen", "orientation": "any", "background_color": "#1b1a3a", "theme_color": "#5b35c8",
           "icons": [{"src": f"icons/icon-{n}.png", "sizes": f"{n}x{n}", "type": "image/png", "purpose": "any"} for n in (192, 512)] +
                    [{"src": f"icons/maskable-{n}.png", "sizes": f"{n}x{n}", "type": "image/png", "purpose": "maskable"} for n in (192, 512)]},
          open(f'{out}/manifest.json', 'w'), indent=1)
files = ['./'] + sorted(os.path.relpath(os.path.join(d, f), out).replace(os.sep, '/') for d, ds, fs in os.walk(out) if '.git' not in d and 'tools' not in d for f in fs if not f.startswith('.') and f != 'README.md')
sw = f"""/* Planet XI app v{ver}. A new version number makes phones fetch the new game by themselves. */
const CACHE = 'planet-xi-{ver}', FILES = {json.dumps(files)};
self.addEventListener('install', e => {{ self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {{ cache: 'reload' }}))))); }});
self.addEventListener('activate', e => {{ e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())); }});
self.addEventListener('fetch', e => {{
  const r = e.request; if (r.method !== 'GET') return; const same = new URL(r.url).origin === location.origin;
  // the game's own files: newest from the internet, the saved copy when offline
  if (same) e.respondWith(fetch(r, {{ cache: 'no-cache' }}).then(res => {{ if (res.ok) {{ const c = res.clone(); caches.open(CACHE).then(x => x.put(r, c)); }} return res; }}).catch(() => caches.match(r, {{ ignoreSearch: true }}).then(m => m || caches.match('./'))));
  // fonts: saved copy first
  else e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => {{ const c = res.clone(); caches.open(CACHE).then(x => x.put(r, c)); return res; }})));
}});
"""
open(f'{out}/sw.js', 'w').write(sw.replace('"./", ', '"./", "sw.js", ', 0))
open(f'{out}/.nojekyll', 'w').write('')
open(f'{out}/VERSION', 'w').write(ver + '\n')
print('built v' + ver, len(files), 'files')
