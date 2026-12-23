# Gothic Analog Clock
# Created by DeepSeek V4.1 Flash 1214 Free - OpenCode

A local Cinnamon desklet: a high-resolution vector analogue clock drawn directly with Cairo on a transparent background.

The design is based on `clock.png`: twelve tapered ray markers, a four-pointed concave star hub, a gothic-finial hour hand and an arrow minute hand. The faint grey halo, edge clipping and other artifacts from the reference image are not reproduced.

![Gothic Analog Clock on the desktop](docs/gothic-clock-preview.jpg)

Close-up of the vector rendering at 4x scale:

![Gothic Analog Clock close-up](docs/gothic-clock-closeup.jpg)

## Features

- Fully vector drawn, so it stays sharp at any size and on high-DPI displays.
- Transparent background with no desklet border, backing or shadow.
- One colour for the whole clock, chosen from the desklet's Configure window. Default: white.
- Adjustable size. Default: 260 px.
- Adjustable transparency (0–100%). The hub ornament still covers the hands beneath it at any transparency.
- No seconds hand and no date. The clock repaints once per minute, on the minute boundary.
- The gothic-finial hand is the hour hand and is slightly shorter than the arrow minute hand.
- Hands stay clear of every ray marker at every time.

## Install

```bash
./install.sh
```

This copies `metadata.json`, `desklet.js` and `settings-schema.json` to:

```
~/.local/share/cinnamon/desklets/gothic-analog@local/
```

Then right-click the desktop → **Desklets**, select **Gothic Analog Clock**, and add it. Drag it wherever you want.

Right-click the clock → **Configure** to change its colour, size or transparency. Changes apply immediately.

## Development

After editing the source, reinstall and reload the running desklet:

```bash
./install.sh
gdbus call --session --dest org.Cinnamon --object-path /org/Cinnamon \
  --method org.Cinnamon.ReloadXlet 'gothic-analog@local' 'DESKLET'
```

Cinnamon's log output is available through Looking Glass (`Alt+F2`, type `lg`).

The centre ornament size is set by `GEO.ornamentOuter` in `desklet.js`, as a fraction of the clock width (default `0.050`). `GEO.ornamentCurve` controls how deeply its sides curve inward.

## Settings

| Key | Type | Default | Purpose |
| --- | --- | --- | --- |
| `color` | colour chooser | `rgb(255,255,255)` | Colour applied to the rays, hands and ornament |
| `size` | spin button | `260` | Clock width and height in pixels (140–560) |
| `transparency` | slider | `0` | 0% is solid, 100% is invisible |

## Files

| File | Purpose |
| --- | --- |
| `metadata.json` | Desklet identity and Cinnamon metadata |
| `desklet.js` | Desklet class, minute-aligned timer and Cairo renderer |
| `settings-schema.json` | Configure window fields |
| `install.sh` | Copies the runtime files into the local desklet directory |
| `docs/` | Preview images used in this README |

## Licence

MIT — see [LICENSE](LICENSE).
