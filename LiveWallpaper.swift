import AppKit
import AVFoundation
import QuartzCore

final class WallpaperWindow: NSWindow {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var status: NSStatusItem!
    private var windows: [NSWindow] = []
    private var players: [AVQueuePlayer] = []
    private var loopers: [AVPlayerLooper] = []
    private var paused = false
    private let pathKey = "videoPath"

    func applicationDidFinishLaunching(_ notification: Notification) {
        status = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        status.button?.title = "◉"
        buildMenu()
        NotificationCenter.default.addObserver(self, selector: #selector(screensChanged), name: NSApplication.didChangeScreenParametersNotification, object: nil)
        if let path = UserDefaults.standard.string(forKey: pathKey), FileManager.default.fileExists(atPath: path) {
            showVideo(URL(fileURLWithPath: path))
        } else {
            chooseVideo()
        }
    }

    private func buildMenu() {
        let menu = NSMenu()
        menu.addItem(NSMenuItem(title: "Choose Video…", action: #selector(chooseVideo), keyEquivalent: "o"))
        menu.addItem(NSMenuItem(title: paused ? "Resume Wallpaper" : "Pause Wallpaper", action: #selector(togglePlayback), keyEquivalent: "p"))
        menu.addItem(.separator())
        menu.addItem(NSMenuItem(title: "Set Lock Screen Video…", action: #selector(chooseLockScreenVideo), keyEquivalent: ""))
        menu.addItem(NSMenuItem(title: "Restore Lock Screen Video", action: #selector(restoreLockScreen), keyEquivalent: ""))
        menu.addItem(.separator())
        menu.addItem(NSMenuItem(title: "Quit Live Wallpaper", action: #selector(quit), keyEquivalent: "q"))
        status.menu = menu
    }

    @objc private func chooseVideo() {
        NSApp.activate(ignoringOtherApps: true)
        let panel = NSOpenPanel()
        panel.title = "Choose a wallpaper video"
        panel.message = "Choose a local MP4, MOV, or M4V video. Keep it in the same location."
        panel.allowedFileTypes = ["mp4", "mov", "m4v"]
        panel.allowsMultipleSelection = false
        panel.canChooseDirectories = false
        if panel.runModal() == .OK, let url = panel.url {
            UserDefaults.standard.set(url.path, forKey: pathKey)
            paused = false
            showVideo(url)
            buildMenu()
        }
    }

    private func showVideo(_ url: URL) {
        windows.forEach { $0.orderOut(nil) }
        players.forEach { $0.pause() }
        windows.removeAll()
        loopers.removeAll()
        players.removeAll()
        for screen in NSScreen.screens {
            let player = AVQueuePlayer()
            player.isMuted = true
            let item = AVPlayerItem(url: url)
            let looper = AVPlayerLooper(player: player, templateItem: item)
            let view = NSView(frame: NSRect(origin: .zero, size: screen.frame.size))
            view.wantsLayer = true
            let layer = AVPlayerLayer(player: player)
            layer.videoGravity = .resizeAspectFill
            layer.frame = view.bounds
            layer.autoresizingMask = [.layerWidthSizable, .layerHeightSizable]
            view.layer?.addSublayer(layer)
            let window = WallpaperWindow(contentRect: screen.frame, styleMask: .borderless, backing: .buffered, defer: false, screen: screen)
            window.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopWindow)) + 1)
            window.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle]
            window.ignoresMouseEvents = true
            window.isOpaque = true
            window.backgroundColor = .black
            window.contentView = view
            window.orderBack(nil)
            windows.append(window)
            players.append(player)
            loopers.append(looper)
            if !paused { player.play() }
        }
    }

    @objc private func togglePlayback() {
        paused.toggle()
        for player in players { if paused { player.pause() } else { player.play() } }
        buildMenu()
    }

    @objc private func screensChanged() {
        if let path = UserDefaults.standard.string(forKey: pathKey), FileManager.default.fileExists(atPath: path) {
            showVideo(URL(fileURLWithPath: path))
        }
    }

    @objc private func quit() { NSApp.terminate(nil) }

    private func alert(_ message: String) {
        let alert = NSAlert()
        alert.messageText = "Live Wallpaper"
        alert.informativeText = message
        alert.runModal()
    }

    private var backups: URL {
        FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/Live Wallpaper/Lock Screen Backups", isDirectory: true)
    }

    @objc private func chooseLockScreenVideo() {
        let version = ProcessInfo.processInfo.operatingSystemVersion.majorVersion
        if version == 27 {
            NSApp.activate(ignoringOtherApps: true)
            let panel = NSOpenPanel()
            panel.title = "Choose a lock screen video"
            panel.allowedFileTypes = ["mp4", "mov", "m4v"]
            guard panel.runModal() == .OK, let file = panel.url else { return }
            var request = URLComponents()
            request.scheme = "vidwallhub"
            request.host = "open"
            request.queryItems = [URLQueryItem(name: "file", value: file.path)]
            guard let url = request.url, NSWorkspace.shared.open(url) else {
                alert("Install Vidwall Hub from wangchujiang.com/vidwall-hub, then choose Set Lock Screen Video again.")
                return
            }
            alert("Finish importing in Vidwall Hub, then click the video thumbnail to apply it. Press Control–Command–Q to test.")
            return
        }
        guard version == 26 else {
            alert("Lock screen video installation in this experimental version supports macOS 26 only. It is disabled on other versions because macOS handles videos differently.")
            return
        }
        NSApp.activate(ignoringOtherApps: true)
        let instructions = NSAlert()
        instructions.messageText = "Set a lock screen video"
        instructions.informativeText = "First download and select an Apple aerial in System Settings > Wallpaper. Next choose your own video, then choose the corresponding downloaded .mov aerial file. Its original is backed up so you can restore it. This experimental method modifies that Apple aerial file."
        instructions.addButton(withTitle: "Continue")
        instructions.addButton(withTitle: "Cancel")
        guard instructions.runModal() == .alertFirstButtonReturn else { return }
        let videoPanel = NSOpenPanel()
        videoPanel.title = "Choose your lock screen video"
        videoPanel.allowedFileTypes = ["mp4", "mov", "m4v"]
        guard videoPanel.runModal() == .OK, let video = videoPanel.url else { return }
        let aerialDir = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/com.apple.wallpaper/aerials/videos", isDirectory: true)
        let slotPanel = NSOpenPanel()
        slotPanel.title = "Choose the downloaded Apple aerial file to replace"
        slotPanel.message = "Choose the .mov file for the aerial you selected in Wallpaper settings. The original will be backed up."
        slotPanel.directoryURL = aerialDir
        slotPanel.allowedFileTypes = ["mov"]
        guard slotPanel.runModal() == .OK, let slot = slotPanel.url else { return }
        guard slot.deletingLastPathComponent().standardizedFileURL == aerialDir.standardizedFileURL, video.standardizedFileURL != slot.standardizedFileURL else {
            alert("Choose an Apple aerial .mov directly inside the aerials/videos folder, and a separate source video.")
            return
        }
        if let previous = UserDefaults.standard.string(forKey: "lockScreenSlot"), previous != slot.path {
            alert("Restore the previously modified lock screen video from the menu before choosing a different aerial file.")
            return
        }
        let asset = AVURLAsset(url: video)
        let composition = AVMutableComposition()
        guard let source = asset.tracks(withMediaType: .video).first,
              let target = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid),
              asset.duration.isNumeric, asset.duration.seconds > 0.1 else {
            alert("This file does not contain a usable video.")
            return
        }
        do {
            // Adapted from Animated by Vladyslav Zuiev (MIT); see LICENSE-Animated.txt.
            // Repeat short clips so the lock-screen renderer does not immediately
            // reach the end of the video. Longer videos are kept in full.
            let minimum = CMTime(seconds: 180, preferredTimescale: 600)
            var position = CMTime.zero
            repeat {
                try target.insertTimeRange(CMTimeRange(start: .zero, duration: asset.duration), of: source, at: position)
                position = CMTimeAdd(position, asset.duration)
            } while CMTimeCompare(position, minimum) < 0
            target.preferredTransform = source.preferredTransform
        } catch { alert("Could not prepare the video: \(error.localizedDescription)"); return }
        guard let exporter = AVAssetExportSession(asset: composition, presetName: AVAssetExportPresetPassthrough) else {
            alert("Could not prepare this video for the lock screen.")
            return
        }
        let temp = aerialDir.appendingPathComponent("live-wallpaper-\(UUID().uuidString).mov")
        exporter.outputURL = temp
        exporter.outputFileType = .mov
        exporter.shouldOptimizeForNetworkUse = true
        alert("The video will now be prepared. This can take a moment. You will see another message when it finishes.")
        exporter.exportAsynchronously { [weak self] in
            DispatchQueue.main.async {
                guard let self = self else { return }
                guard exporter.status == .completed else {
                    try? FileManager.default.removeItem(at: temp)
                    self.alert("Video export failed: \(exporter.error?.localizedDescription ?? "unknown error")")
                    return
                }
                do {
                    let fm = FileManager.default
                    try fm.createDirectory(at: self.backups, withIntermediateDirectories: true)
                    let backup = self.backups.appendingPathComponent(slot.lastPathComponent)
                    if !fm.fileExists(atPath: backup.path) { try fm.copyItem(at: slot, to: backup) }
                    _ = try fm.replaceItemAt(slot, withItemAt: temp)
                    UserDefaults.standard.set(slot.path, forKey: "lockScreenSlot")
                    self.restartWallpaper()
                    self.alert("Installed. Make sure the corresponding Apple aerial is selected in System Settings > Wallpaper, then lock your Mac with Control-Command-Q. The name and thumbnail may still show Apple's original aerial.")
                } catch {
                    try? FileManager.default.removeItem(at: temp)
                    self.alert("Could not install the lock screen video: \(error.localizedDescription)")
                }
            }
        }
    }

    @objc private func restoreLockScreen() {
        guard let path = UserDefaults.standard.string(forKey: "lockScreenSlot") else { alert("No lock screen video has been installed by this app."); return }
        let slot = URL(fileURLWithPath: path)
        let backup = backups.appendingPathComponent(slot.lastPathComponent)
        let temp = slot.deletingLastPathComponent().appendingPathComponent("live-wallpaper-restore-\(UUID().uuidString).mov")
        do {
            try FileManager.default.copyItem(at: backup, to: temp)
            _ = try FileManager.default.replaceItemAt(slot, withItemAt: temp)
            UserDefaults.standard.removeObject(forKey: "lockScreenSlot")
            restartWallpaper()
            alert("The backed-up Apple aerial has been restored.")
        } catch {
            try? FileManager.default.removeItem(at: temp)
            alert("Could not restore the aerial: \(error.localizedDescription)")
        }
    }

    private func restartWallpaper() {
        for name in ["WallpaperAerialsExtension", "WallpaperAgent"] {
            let process = Process()
            process.executableURL = URL(fileURLWithPath: "/usr/bin/killall")
            process.arguments = [name]
            process.standardOutput = FileHandle.nullDevice
            process.standardError = FileHandle.nullDevice
            try? process.run()
        }
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
