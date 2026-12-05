# 🌙 LumaLoop

**Bring your Mac desktop to life with a video of your own.** LumaLoop is a small macOS menu-bar app for looping your favorite MP4, MOV, or M4V as your desktop wallpaper. It also includes an experimental way to use a video on the lock screen in macOS 26.

> 🚧 **Early experiment:** The desktop app has not been independently tested on a Mac by its creator. Lock-screen support is experimental, available through the native aerial workflow on macOS 26, and has not been verified. macOS 27 uses the free Vidwall Hub helper for conversion and installation. Contributions and testing reports are welcome!

## ✨ Features

- 🎬 Loop your own local video behind your desktop icons, with the audio muted.
- 🖥️ Play on connected displays and across desktop Spaces.
- ⏯️ Choose a video, pause or resume, and quit from the menu bar.
- 🔒 Experiment with a custom lock-screen video on macOS 26 using an Apple aerial slot.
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

**macOS 27:** Install [Vidwall Hub](https://wangchujiang.com/vidwall-hub/), then use **◉ → Set Lock Screen Video…** in LumaLoop. Choose your MP4, wait for the helper to import it, and click its thumbnail. Lock with Control–Command–Q. To undo, select your previous wallpaper in System Settings. This integration awaits on-device verification.

**macOS 26:** This technique relies on undocumented macOS wallpaper behavior. It modifies a downloaded Apple aerial video in your user folder and restarts wallpaper processes. The screen saver or system wallpaper may also change. Playback can fail or show black, and the method can break after an update.

1. In **System Settings → Wallpaper**, download and select an Apple aerial video.
2. From the ◉ menu choose **Set Lock Screen Video…**, then pick your own video.
3. Select the corresponding downloaded Apple aerial `.mov`. The picker opens its folder. Apple gives these files UUID names, so you may need to preview them with Quick Look to find the right one; LumaLoop does not yet identify the selected aerial automatically.
4. The app backs up the original aerial, prepares your video, and replaces that file. Its Apple name and thumbnail can remain unchanged.
5. Press **Control–Command–Q** to lock your Mac and check it.

To undo, choose **Restore Lock Screen Video** in the menu. The original backup stays in `~/Library/Application Support/Live Wallpaper/Lock Screen Backups`. Restore before selecting a different aerial, and keep your backup until restoration succeeds. If macOS removes or replaces an aerial, restoration may need manual attention.

## 🔋 Resource use

Desktop playback runs in the background and uses memory, video decoding, and power. Actual usage depends on the video and your Mac. The app does not automatically pause when the desktop is covered or when running on battery. Check **Activity Monitor → Memory** and **Energy** for your Mac, or pause or quit from the menu.

## 🛠️ Project status

LumaLoop is an early Swift/AppKit prototype. It is not signed or notarized by Apple. Building requires a Mac and Apple's Swift toolchain. The installer script and archive were checked, but the app has not yet been compiled or visually tested on macOS. Lock-screen behavior varies with macOS releases and video formats; test playback after locking, unlocking, and locking again.

## 🙌 Credits and license

The lock-screen video preparation adapts code from [Animated by Vladyslav Zuiev](https://github.com/vlzuiev/animated), used under the MIT License. Its original copyright and license are included in [LICENSE-Animated.txt](LICENSE-Animated.txt). LumaLoop is available under the [MIT License](LICENSE).
