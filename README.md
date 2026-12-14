# Apple Music Lite

A light, themeable Windows wrapper around the Apple Music web player (WebView2), with a Spicetify-style theme layer.

- Album-colour gradients, blurred artwork background, stars, liquid-glass UI (`themes/vibe.css`, `themes/vibe.js`)
- Play / Shuffle buttons, per-playlist play and shuffle, playlist finder (Ctrl+K), drag-in queue box
- Any `.css` / `.js` file in `themes/` is injected on startup. Press F5 in the app to reload themes, F12 for dev tools.

## Download

Grab `AppleMusicLite-win-x64.zip` from the [Releases](../../releases) page, unzip it anywhere, and run `AppleMusicLite.exe`. Nothing to install (Windows 10/11 with the WebView2 runtime, which Windows 11 already has).

## Build

Requires the .NET 8 SDK and the WebView2 runtime (already on Windows 11).

```powershell
dotnet publish -c Release -o app
.\app\AppleMusicLite.exe
```

You sign in with your own Apple Music subscription inside the app. This project is unofficial and not affiliated with Apple.
