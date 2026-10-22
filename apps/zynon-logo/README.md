# Zynon React Native Logo Pack

## Assets
- `assets/icon.png` — 1024×1024 Expo app icon
- `assets/adaptive-icon.png` — Android adaptive icon image
- `assets/splash-icon.png` — splash artwork
- `assets/favicon.png` — web favicon
- `assets/zynon-logo-master.png` — full-resolution master PNG
- Additional Android-density and iOS-size PNG exports

## Expo setup
Copy the `assets/` folder into your project and configure `app.json`:

```json
{
  "expo": {
    "icon": "./assets/icon.png",
    "splash": {
      "image": "./assets/splash-icon.png",
      "resizeMode": "contain",
      "backgroundColor": "#111016"
    },
    "android": {
      "adaptiveIcon": {
        "foregroundImage": "./assets/adaptive-icon.png",
        "backgroundColor": "#111016"
      }
    },
    "web": {
      "favicon": "./assets/favicon.png"
    }
  }
}
```

Note: the adaptive icon currently uses the full logo composition, not a separately isolated transparent foreground. Check launcher cropping on a device before release. PNG assets are raster images; no editable SVG is included.
