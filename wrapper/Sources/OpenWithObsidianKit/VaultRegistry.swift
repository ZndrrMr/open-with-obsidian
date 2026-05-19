import Foundation

public struct VaultEntry: Equatable {
    public let id: String
    public let path: String
    public let isOpen: Bool

    public init(id: String, path: String, isOpen: Bool) {
        self.id = id
        self.path = path
        self.isOpen = isOpen
    }
}

public enum VaultRegistry {
    public static var defaultRegistryURL: URL {
        FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/Application Support/obsidian/obsidian.json")
    }

    public static func load(from url: URL = defaultRegistryURL) throws -> [VaultEntry] {
        let data = try Data(contentsOf: url)
        let json = try JSONSerialization.jsonObject(with: data) as? [String: Any] ?? [:]
        guard let vaults = json["vaults"] as? [String: [String: Any]] else { return [] }
        return vaults.map { id, info in
            VaultEntry(
                id: id,
                path: (info["path"] as? String) ?? "",
                isOpen: (info["open"] as? Bool) ?? false
            )
        }.sorted { $0.id < $1.id }
    }

    /// Add an entry to the registry, writing back to disk. Idempotent on path.
    public static func add(path: String, to url: URL = defaultRegistryURL) throws {
        var json: [String: Any] = [:]
        if let data = try? Data(contentsOf: url),
           let parsed = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            json = parsed
        }
        var vaults = (json["vaults"] as? [String: [String: Any]]) ?? [:]
        if vaults.contains(where: { ($0.value["path"] as? String) == path }) {
            return
        }
        let id = randomVaultId()
        vaults[id] = [
            "path": path,
            "ts": Int(Date().timeIntervalSince1970 * 1000),
        ]
        json["vaults"] = vaults
        let out = try JSONSerialization.data(withJSONObject: json, options: [])
        try FileManager.default.createDirectory(
            at: url.deletingLastPathComponent(),
            withIntermediateDirectories: true
        )
        try out.write(to: url)
    }

    private static func randomVaultId() -> String {
        var bytes = [UInt8](repeating: 0, count: 8)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        return bytes.map { String(format: "%02x", $0) }.joined()
    }
}
