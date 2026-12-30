# LumaLoop 🌙

**Bring your Mac desktop to life with a video of your own.** LumaLoop is a small macOS menu-bar app for looping your favorite MP4, MOV, or M4V as your desktop wallpaper. It also includes an experimental way to use a video on the lock screen in macOS 26 and 27.

> 🚧 Desktop playback and menu controls were tested on macOS 27.2.1. Native lock-screen playback and restoration still need on-device verification.

## ✨ Features

- 🎬 Loop your own local video behind your desktop icons, with the audio muted.
- 🖥️ Play on connected displays and across desktop Spaces.
- ⏯️ Choose a video, pause or resume, and quit from the menu bar.
- 🔒 Experiment with a custom lock-screen video on macOS 26 and 27 using an Apple aerial slot.
- ↩️ Back up and restore the modified aerial from the menu.

## 🚀 Get started

1. Download the repository as a ZIP from **Code → Download ZIP** and unzip it, or clone it with Git.
2. Open Terminal and enter `cd `, including the space. Drag the extracted folder into Terminal, then press Return.
3. Run:

   ```bash
   bash "Build and Open.command"
   ```

4. If prompted, install Apple's Command Line Tools and run the command again.
5. Pick a local video when the file picker opens. Use the ◉ icon in your menu bar to control playback.

The build script compiles the Swift source on your Mac and places **Live Wallpaper.app** in your user Applications folder. The app remembers the original video path, so keep your video there. It must be running for the desktop to animate. Add it to macOS Login Items if you want it to start automatically.

## 🔒 Experimental lock screen

**macOS 26 and 27:** This technique relies on undocumented macOS wallpaper behavior. It modifies a downloaded Apple aerial video in your user folder and restarts wallpaper processes. The screen saver or system wallpaper may also change. Playback can fail or show black, and the method can break after an update.

1. In **System Settings → Wallpaper**, download and select an Apple aerial video.
2. From the ◉ menu choose **Set Lock Screen Video…**, then pick your own video.
3. Select the corresponding downloaded Apple aerial `.mov`. The picker opens its folder. Apple gives these files UUID names, so you may need to preview them with Quick Look to find the right one; LumaLoop does not yet identify the selected aerial automatically.
4. The app backs up the original aerial, prepares your video, and replaces that file. Its Apple name and thumbnail can remain unchanged.
5. Press **Control–Command–Q** to lock your Mac and check it.

On macOS 27, LumaLoop exports HEVC using AVFoundation. Select the downloaded aerial explicitly in Wallpaper settings. Test a second lock after unlocking, with LumaLoop still running. Some clips may freeze or show black. The HEVC export preset does not guarantee temporal-layer compatibility.

To undo, choose **Restore Lock Screen Video** in the menu. The original backup stays in `~/Library/Application Support/Live Wallpaper/Lock Screen Backups`. Restore before selecting a different aerial, and keep your backup until restoration succeeds. If macOS removes or replaces an aerial, restoration may need manual attention.

## 🔋 Resource use

Desktop playback runs in the background and uses memory, video decoding, and power. Actual usage depends on the video and your Mac. The app does not automatically pause when the desktop is covered or when running on battery. Check **Activity Monitor → Memory** and **Energy** for your Mac, or pause or quit from the menu.

## 🛠️ Project status

LumaLoop is an early Swift/AppKit prototype. It is not signed or notarized by Apple. Building requires a Mac and Apple's Swift toolchain. The installer script and archive were checked, but the previous desktop build was tested on macOS 27.2.1. The updated lock-screen build awaits a Mac test. Lock-screen behavior varies with macOS releases and video formats; test playback after locking, unlocking, and locking again.

## 🌐 Website

The `website/` folder holds the LumaLoop landing page, an interactive simulator, and an optional wallpaper log. It is a Vite + React site served by a small Node server (`website/server.mjs`) that also provides the account API.

```bash
cd website
npm install
npm run build
npm start
```

The site listens on `PORT` (default `3000`). `website/railway.json` uses `npm run build` and `npm run start` for Railway.

**Wallpaper log.** The 20 most recent wallpapers tried in the simulator are saved in the browser (localStorage for names and times, IndexedDB for the visitor's own video files, up to 150 MB each). Older entries beyond 20 are dropped, including their stored video files. Larger videos still play but are not added to the log. Visitors can pick any entry to switch back. Video files stay on the device and are never uploaded.

**Sign in with Vibhav (optional).** Signing in saves the 20 most recent wallpapers to an account and merges the log across devices (names, sizes, and times only). The site uses the same Vibhav sign-in service as [Shuttle](https://github.com/Shourya-Thoota/shuttle): the server starts a sign-in through `https://shuttle.vibhavgpt.com/api/auth/start` with `{ "app": "lumaloop" }` and polls `/api/auth/poll`, then creates its own cookie session. The Vibhav consent page names LumaLoop and shows the Vibhav logo. Without an account, the log still works on the device.

**Durable storage on Railway.** Accounts, sessions, and wallpaper logs are saved in Postgres when `DATABASE_URL` is set. The server creates its tables on first start. To set this up in the Railway project:

1. Open the project and choose **+ New → Database → PostgreSQL**. Railway adds it as a service named `Postgres` with a persistent volume. The official PostgreSQL template also adds daily, weekly, and monthly volume backup schedules.
2. Open the `LumaLoop` service, go to **Variables**, and add a variable named `DATABASE_URL` with the value `${{Postgres.DATABASE_URL}}`.
3. Redeploy `LumaLoop`. The deploy log shows `Storage: Postgres.` after the tables are ready.

Railway connects the two services over its private network, so the database needs no public URL. Accounts, sessions, and logs then survive redeploys and restarts. If the database service has another name, use that name in the reference (for example `${{MyPostgres.DATABASE_URL}}`).

To confirm the deployed site uses Postgres:

- The deploy log shows `Storage: Postgres.` If it shows `Storage: JSON file at ...`, `DATABASE_URL` is missing or empty. Check the reference above, make sure both services are in the same Railway environment, and redeploy.
- `/api/auth/session` returns JSON (`{"signedIn":false,"account":null}` when signed out), not an HTML page.
- `/api/wallpapers` without a session cookie returns `401` JSON. A signed-in visitor's log is read from and written to the Postgres tables.

To recover data, restore a volume backup in Railway. A restore creates a new database service; point `DATABASE_URL` at it and redeploy the site.

Without `DATABASE_URL`, the server saves `website/.data/lumaloop.json` on local disk. That file is lost on a host without a lasting disk. To keep it on Railway, attach a volume to the `LumaLoop` service, set `LUMALOOP_DATA_DIR` to the volume's mount path (for example `/data`), and keep one replica. Do not commit `.data/` or database credentials.

To try the Postgres path locally, point `DATABASE_URL` at a Postgres database (for example `postgresql://postgres:password@localhost:5432/lumaloop`) and run `npm start`. Localhost and Railway private addresses connect without SSL. Other hosts use SSL unless `DATABASE_SSL=false` is set.

Server environment variables:

- `DATABASE_URL` — Postgres connection string for accounts, sessions, and wallpaper logs. On Railway, set it to `${{Postgres.DATABASE_URL}}`. Without it, the server uses the JSON file fallback.
- `LUMALOOP_DATA_DIR` — folder for the JSON fallback (default `website/.data`). Set it to a mounted volume path to keep the fallback durable.
- `DATABASE_SSL` — set to `false` to disable SSL for a remote Postgres host. Localhost, `127.0.0.1`, and Railway private addresses (`.railway.internal`) already skip SSL.
- `LUMALOOP_BROKER_START_URL` and `LUMALOOP_BROKER_POLL_URL` — optional overrides for the sign-in broker (default to the Shuttle URLs above).
- `LUMALOOP_ALLOWED_AUTH_ORIGINS` — optional comma-separated list of allowed sign-in page origins (default `https://vibhav.app,https://vibhavgpt.com`).
- `LUMALOOP_API_TARGET` — dev only. Set it for `npm run dev` (for example `LUMALOOP_API_TARGET=http://127.0.0.1:3000`) to forward `/api` to `npm start`.

## 🙌 Credits and license

The lock-screen video preparation adapts code from [Animated by Vladyslav Zuiev](https://github.com/vlzuiev/animated), used under the MIT License. Its original copyright and license are included in [LICENSE-Animated.txt](LICENSE-Animated.txt). LumaLoop is available under the [MIT License](LICENSE).
