# angelfish-userscript

Patched [Angelfish](https://invent.kde.org/plasma-mobile/angelfish) (KDE Plasma Mobile browser) with userscript support.

Loads `.js` userscripts from `~/.local/share/angelfish/userscripts/` on startup — like a built-in Tampermonkey.

## Included

| File | Description |
|---|---|
| `angelfish-userscript.patch` | The patch adding userscript loading to AngelfishWebProfile |
| `copilot-summarizer.angelfish.js` | Copilot Chat summarizer userscript (auto-loaded version) |
| `copilot-summarizer.bookmarklet.js` | Same summarizer as a bookmarklet (works in any browser now) |
| `cdp-injector.js` | Node.js CDP injector for browsers with `--remote-debugging-port` |

## Build (manual)

```bash
git clone --depth 1 https://invent.kde.org/plasma-mobile/angelfish.git
cd angelfish
wget https://raw.githubusercontent.com/MaurerAnton/angelfish-userscript/main/angelfish-userscript.patch
git apply angelfish-userscript.patch
cmake -B build -DCMAKE_INSTALL_PREFIX=/usr -DBUILD_TESTING=OFF
make -C build -j$(nproc)
sudo make -C build install
mkdir -p ~/.local/share/angelfish/userscripts
```

## CI

GitHub Actions builds patched binaries for x86_64 and aarch64 on every push. Download artifacts from the Actions tab.

## Bookmarklet (instant, no build)

Copy the contents of `copilot-summarizer.bookmarklet.js` into a browser bookmark URL. Click while on `copilot.microsoft.com`.
