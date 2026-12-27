import Foundation

/// Отправляет показания на сайт. Без файла upload.json отправки нет, и Volt работает как раньше.
final class Uploader {
    private struct Target: Decodable { let url: URL; let key: String }

    static let settingsFile = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/Application Support/VOLT/upload.json")

    private let target: Target
    private let interval: TimeInterval
    private let session: URLSession
    private let activity: NSObjectProtocol
    private var lastStart = Date.distantPast
    private var busy = false

    init?(settings: URL = Uploader.settingsFile, interval: TimeInterval = 5) {
        guard let data = try? Data(contentsOf: settings),
              let target = try? JSONDecoder().decode(Target.self, from: data),
              target.url.scheme == "https" || target.url.host == "127.0.0.1" else { return nil }
        self.target = target
        self.interval = interval
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 15
        session = URLSession(configuration: config)
        // Иначе macOS замедлит отправку, когда окно Volt скрыто. Сну Mac это не мешает.
        activity = ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep, reason: "VOLT upload")
    }

    /// Вызывается на каждое показание; уходит не чаще одного раза в interval, без очереди.
    func offer(_ json: String) {
        guard !busy, Date().timeIntervalSince(lastStart) >= interval else { return }
        busy = true
        lastStart = Date()
        var request = URLRequest(url: target.url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(target.key, forHTTPHeaderField: "X-Volt-Key")
        request.httpBody = Data(json.utf8)
        session.dataTask(with: request) { [weak self] _, response, error in
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            if status != 200 { NSLog("VOLT upload: %d %@", status, error?.localizedDescription ?? "") }
            DispatchQueue.main.async { self?.busy = false }
        }.resume()
    }
}
