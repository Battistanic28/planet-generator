# Planet of the Day

A calm, 8-bit planet that turns slowly on a small wall display and changes every day. Each planet gets a generated name.

There are two ways to run it, built from the same code:

- **Pi-hosted:** a headless Raspberry Pi 5 server picks the day's planet, keeps a history, pushes live updates and has an admin page. Plain Node.js, no dependencies. A display Pi in kiosk mode shows it full screen on a small LCD.
- **Static (GitHub Pages or any static host):** no server. Each browser works out the day's planet itself, and a click or tap shows a new random planet. See [Static version](#static-version-github-pages).

Both show the same daily planet if they share the same universe value (see below), and both draw the planet with WebGL2.

The planet look comes from Deep-Fold's [Pixel Planet Generator](https://deep-fold.itch.io/pixel-planet-generator) (MIT license). Its Godot shaders are ported to WebGL in `public/shaders.js`. See `LICENSE-THIRD-PARTY.md`.

## Project layout

| Path | What it does |
| --- | --- |
| `server/server.js` | HTTP server: daily seed, history, live updates (Server-Sent Events), admin API |
| `shared/recipe.js` | Seed in, recipe out: planet type, shader layers, colours, names, size, timing |
| `shared/palettes.js` | Colour lists per planet type (edit freely) |
| `shared/names.js` | Planet name generator |
| `shared/layout.js`, `shared/background.js`, `shared/font.js` | Placement, generated sky (nebula, star band, clusters, distant galaxies), pixel-font text |
| `shared/schedule.js` | Which planet day it is, and night hours, for a time zone (server and static page) |
| `public/shaders.js`, `public/planet-gl.js` | Ported shaders and the WebGL renderer |
| `public/app.js`, `public/index.html` | The page: transitions, night mode, reconnects; static mode with click to regenerate |
| `public/admin.html` | Phone-friendly admin page |
| `deploy/` | systemd service for the server, kiosk start script for the display |
| `tools/generate.js` | Command-line script: show a new planet now |
| `tools/build-static.js`, `site.json` | Builds the static version into `dist/`; its settings |
| `.github/workflows/pages.yml` | Publishes the static version to GitHub Pages on every push to `main` |
| `tools/gallery.py` | Renders a contact sheet of every planet type (needs Python Playwright) |

## Try it on any computer

Needs Node.js 18 or newer.

```sh
node server/server.js
```

Open <http://localhost:8080/> for the display and <http://localhost:8080/admin> for the admin page. Make the browser window about the size of your panel to judge the composition.

Page options, added to the URL:

- `?scale=3`: size of one art pixel in screen pixels (default 3)
- `?fps=10`: frame rate (default 10)
- `?transition=60`: length of the daily transition in seconds (default 60)
- `?clock`: show the Earth date and time in a free corner (24-hour, e.g. `19:05` and `SAT 12 DEC 2026`). Without it, no clock is shown.
- `?clock=12`: the same with a 12-hour time (`7:05 PM`)
- `?tz=Europe/Rome`: time zone for the clock, as an IANA name (default: the display device's own time zone). Combine options with `&`, e.g. `?clock&tz=America/Denver`.

Static version only:

- `?seed=k3x9`: show the planet for this seed instead of today's. A click puts the new planet's seed here, so the address can be bookmarked or shared.
- `?kiosk`: wall-display mode. Always today's planet, clicks and taps do nothing, cursor hidden.

## Static version (GitHub Pages)

The static version needs no server. Each visitor's browser works out the day's planet from the date and the universe value in `site.json`, and changes it at the changeover hour by itself.

- **Click or tap** anywhere for a new random planet. Its seed goes into the address (`?seed=...`) so it can be shared.
- **Today's planet** (the button, or Escape) goes back to the daily planet. Space or Enter also gives a new planet.
- The admin page, saved history and `tools/generate.js` need the server, so they aren't part of it. Clicks only change the planet for the person clicking.

### Build it locally

```sh
node tools/build-static.js        # or: npm run build:static
cd dist && python3 -m http.server 8000
```

Then open <http://localhost:8000/>. The first build creates `site.json` if it's missing. It copies the universe from `data/state.json` when there is one, so the static site shows the same daily planets as your Pi. Commit `site.json`: GitHub builds from it.

`site.json` settings:

| Key | Meaning |
| --- | --- |
| `universe` | Mixed into every daily seed. The same value gives the same planets as a Pi server with that universe. It is visible in the published page, so anyone could work out future planets. |
| `timeZone`, `changeoverHour` | When the new planet appears, as in `config.json` |
| `night` | Night hours, as in `config.json`. Off by default, since public visitors are in other time zones. |

### Publish to GitHub Pages

1. Push this repository to GitHub. On a free GitHub account, Pages needs a **public** repository.
2. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**.
3. Push to `main`. The workflow in `.github/workflows/pages.yml` builds `dist/` and publishes it, usually within a minute or two. The address appears under Settings > Pages and in the workflow run, typically `https://USERNAME.github.io/planet-generator/`.

Every later push to `main` republishes the site. The page uses relative paths, so it works from the repository's subfolder.

`dist/` works on any other static host too, for example `npx surge dist`.

### Wall display without a server

A display Pi can show the static site instead of a Pi server: start the kiosk with the Pages address and `?kiosk`:

```sh
/home/pi/kiosk.sh "https://USERNAME.github.io/planet-generator/?kiosk"
```

`kiosk.sh` waits up to about 2 minutes for the page to be reachable before opening it. Once open, the page keeps running and changes planet on schedule even if the internet drops, but a reboot while offline shows an error page.

## Set up the server (Pi 5, headless)

The server needs no screen, keyboard or desktop. These steps assume a headless Linux install, such as **Raspberry Pi OS Lite (64-bit)**, managed entirely over SSH. Other Debian-based distributions work the same way. In the commands below, replace `USER` with the account name you choose.

### 1. Flash the SD card

Use [Raspberry Pi Imager](https://www.raspberrypi.com/software/) on another computer:

1. Choose your Pi model and **Raspberry Pi OS Lite (64-bit)**.
2. Open the OS customisation settings (Imager asks when you click Next) and set:
   - **Hostname:** `planets`. Displays then reach the server at `http://planets.local:8080/`.
   - **Username and password:** the account you'll log in with. Recent images have no default `pi` user.
   - **Wireless LAN:** your network name, password and country, unless you'll use Ethernet.
   - **Locale:** your time zone.
   - **Services:** enable SSH. Public-key login is safer if you have a key.
3. Write the card, put it in the Pi and power it on. The first boot takes a minute or two.

### 2. Log in and update

From another computer on the same network:

```sh
ssh USER@planets.local
sudo apt update && sudo apt full-upgrade -y
```

If `planets.local` doesn't resolve, find the Pi's IP address in your router's device list and use that instead. A DHCP reservation in your router keeps the address from changing.

Check that the clock is synchronised, since the daily changeover depends on it:

```sh
timedatectl    # look for "System clock synchronized: yes"
```

### 3. Install Node.js

```sh
sudo apt install -y nodejs
node --version    # must be v18 or newer
```

If the version is older than 18, install a current release from [NodeSource](https://github.com/nodesource/distributions) instead. The server has no npm dependencies, so `npm` is optional.

### 4. Copy the project to the Pi

From the computer that has this folder (run it from the folder's parent directory):

```sh
rsync -av --exclude data/ --exclude node_modules/ --exclude config.json \
  planet-generator/ USER@planets.local:~/planet-generator/
```

`scp -r planet-generator USER@planets.local:~/` works too. If the project is in a git repository the Pi can reach, `git clone` it into `~/planet-generator` instead.

### 5. Optional: settings

On the Pi:

```sh
cd ~/planet-generator
cp config.example.json config.json
nano config.json    # see Settings below
```

Test it by hand with `node server/server.js`, open `http://planets.local:8080/` from another device, then stop it with Ctrl+C.

### 6. Run it as a service

The unit file assumes the user `pi` and the folder `/home/pi/planet-generator`. Point it at your account and install it:

```sh
cd ~/planet-generator
sed -e "s/^User=pi/User=$USER/" -e "s#/home/pi/#$HOME/#" \
  deploy/planet-server.service | sudo tee /etc/systemd/system/planet-server.service
sudo systemctl daemon-reload
sudo systemctl enable --now planet-server
```

The service starts at boot and restarts by itself if it crashes. Useful commands:

```sh
systemctl status planet-server           # is it running?
journalctl -u planet-server -f           # follow the log
sudo systemctl restart planet-server     # after changing code or settings
```

Open `http://planets.local:8080/` from another device to confirm.

### 7. Optional: firewall

If you use `ufw`, allow SSH and the server port from your local network only:

```sh
sudo apt install -y ufw
sudo ufw allow from 192.168.0.0/16 to any port 22 proto tcp
sudo ufw allow from 192.168.0.0/16 to any port 8080 proto tcp
sudo ufw enable
```

Adjust the address range to match your network. The admin page has no password, so don't expose port 8080 to the internet.

### Updating

Copy the new files over with the same `rsync` command (it leaves `data/` and `config.json` alone), then run `sudo systemctl restart planet-server` on the Pi. Connected displays reload themselves.

Planet history and the universe seed live in `~/planet-generator/data/`. Back that folder up if you want to keep past planets when you reinstall.

## Set up the display Pi

These steps assume Raspberry Pi OS with the desktop. Menu names and file locations can differ between releases, so check them against your version.

1. Turn off screen blanking: `sudo raspi-config`, Display Options, Screen Blanking, No.
2. Copy `deploy/kiosk.sh` to the display Pi, for example to `/home/pi/kiosk.sh`, and make it executable (`chmod +x`). If your server isn't called `planets`, pass its address as the first argument.
3. Start it at login. On current Raspberry Pi OS (labwc desktop), add this line to `~/.config/labwc/autostart`:

   ```sh
   /home/pi/kiosk.sh &
   ```

   Older releases using Wayfire use the `[autostart]` section of `~/.config/wayfire.ini` instead.
4. Reboot. The planet fades in after about 6 seconds.

The mouse cursor is hidden by the page. The page reconnects by itself if the server or network drops. After you update the code on the server and restart the service, connected displays reload themselves.

If one Pi does both jobs, it needs the desktop version of Raspberry Pi OS rather than Lite, because Chromium needs a desktop session. Install the server as above, then set up the kiosk on the same Pi with `kiosk.sh http://localhost:8080/`.

## Settings (`config.json`)

| Key | Default | Meaning |
| --- | --- | --- |
| `port` | `8080` | Server port |
| `timeZone` | `America/Denver` | Time zone for the daily change and night hours |
| `changeoverHour` | `6` | Local hour when the new planet appears |
| `night.enabled` | `true` | Use night hours |
| `night.start`, `night.end` | `22:30`, `06:30` | Night hours (local time) |
| `night.mode` | `dim` | `dim` fades to 30% brightness; `off` fades to black |

Restart the service after changing settings: `sudo systemctl restart planet-server`.

Night `off` blacks out the picture, but the LCD backlight stays on. Turning the backlight off depends on the panel. Many Pi displays expose it under `/sys/class/backlight/`, which you could switch from a cron job on the display Pi.

## Admin page

Open `http://planets.local:8080/admin` on your phone to:

- show a new random planet today, optionally of a chosen type
- bring back any past day's planet
- go back to today's own planet

## Generate a new planet from the command line

`tools/generate.js` asks the server for a brand-new planet. Every connected display dissolves over to it within a few seconds. It replaces today's planet until the next daily changeover.

```sh
node tools/generate.js                 # any type
node tools/generate.js --type gas      # a specific type (see --list)
node tools/generate.js --type blackhole  # also: star, asteroid, galaxy
node tools/generate.js --seed hello    # the same seed always gives the same planet
node tools/generate.js --reset         # back to today's own planet
node tools/generate.js --list          # planet types
npm run generate -- --type ice         # same thing through npm
```

It talks to `http://localhost:8080` by default, so run it on the server Pi. From another computer, add `--server http://planets.local:8080` or set the `PLANET_SERVER` environment variable.

## How it works

- **Daily seed:** the server turns the local date into a seed, mixed with a random "universe" value created on first run (`data/state.json`). The same date always gives the same planet on your Pi, but not on someone else's.
- **Recipe:** the seed makes a recipe: planet type, which shader layers to stack, their settings and colours, size, placement, names and timing. Each feature draws from its own random stream, so adding features later won't change past days.
- **Sky:** the background is generated too: sky colour, a mood (empty void, calm, cloudy or rich), nebula colours and shape, star density and tint, and sometimes a Milky-Way-like band of stars, a star cluster or a tiny distant galaxy. It stays dark so the planet remains the subject.
- **History:** each day's recipe is saved in `data/history.json`, so past planets stay the same even if the generator changes.
- **Rendering:** the display draws the shader layers in WebGL2 on a small canvas (for example 266×160 on an 800×480 panel at scale 3), upscaled with crisp pixels. The background, stars and text are drawn on a 2D canvas underneath.
- **Motion:** each layer loops exactly once per period. The surface steps about one pixel at a time (roughly once a second), clouds drift more slowly, and rings turn slowly. The GPU only redraws when something moves.
- **Transitions:** the old planet dissolves out through an ordered-dither pattern, the starfield swaps, then the new planet dissolves in.

## Planet types

| Type | Deep-Fold layers |
| --- | --- |
| Terran | Land with rivers, clouds |
| Forest | Water, land masses (low water level), clouds |
| Ocean | Water, land masses (islands), clouds |
| Desert | Dry terran |
| Ice | Ground, lakes, clouds |
| Lava | Ground, craters, lava rivers |
| Barren | Ground, craters |
| Gas giant | Two cloud layers, or banded layers with a ring (70% chance) |
| Ice giant | Banded layers, ring (35% chance) |
| Star | Halo blobs, cell surface, flares. One colour per star class (blue, blue-white, white, yellow-white, yellow, orange, red dwarf) plus Deep-Fold's teal star; about one in six gets a random colour scheme, like Deep-Fold's randomize button. The label names the colour, e.g. "Orange star". |
| Black hole | Dark centre with a bright rim, tilted accretion disk bent over the hole |
| Asteroid | One lumpy, cratered rock that slowly tumbles |
| Galaxy | Tilted spiral that slowly turns |

The last four come from the extra objects in Deep-Fold's generator. They are rarer than planets: together they show up on about one day in seven.

To change how often each type appears, edit `weight` in `shared/recipe.js`. To add colour schemes, add entries in `shared/palettes.js`.

## Requirements

- The display browser needs WebGL2. Chromium on a Pi 4 or Pi 5 supports it. A Pi Zero 2 or Pi 3 may be too slow or lack it.
- The server needs Node.js 18 or newer.
# planet-generator
