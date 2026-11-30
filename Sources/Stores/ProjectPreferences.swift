import Combine
import Foundation

/// Per-project launcher metadata kept outside the tab-separated registry so
/// favorites, usage and recency survive registry edits and reordering.
@MainActor
final class ProjectPreferences: ObservableObject {
    struct Preference: Codable, Equatable {
        var favorite = false
        var launchCount = 0
        var lastLaunched: Date?
        var addedAt: Date?
    }

    @Published private(set) var entries: [String: Preference] = [:]

    let storeURL: URL
    private let encoder: JSONEncoder
    private let decoder: JSONDecoder

    init(storeURL: URL = HarnessPaths.projectPreferencesURL) {
        self.storeURL = storeURL
        encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        encoder.dateEncodingStrategy = .iso8601
        decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        load()
    }

    func key(for project: HarnessProject) -> String {
        let name = project.name.trimmingCharacters(in: .whitespacesAndNewlines)
        return name.isEmpty ? project.path : name
    }

    func entry(for project: HarnessProject) -> Preference {
        entries[key(for: project)] ?? Preference()
    }

    func isFavorite(_ project: HarnessProject) -> Bool {
        entry(for: project).favorite
    }

    func toggleFavorite(_ project: HarnessProject) {
        var value = entry(for: project)
        value.favorite.toggle()
        if value.addedAt == nil { value.addedAt = Date() }
        var updated = entries
        updated[key(for: project)] = value
        entries = updated
        save()
    }

    func recordLaunch(_ project: HarnessProject) {
        var value = entry(for: project)
        value.launchCount += 1
        value.lastLaunched = Date()
        if value.addedAt == nil { value.addedAt = Date() }
        var updated = entries
        updated[key(for: project)] = value
        entries = updated
        save()
    }

    /// Register newly added projects without disturbing existing metadata.
    func sync(_ projects: [HarnessProject]) {
        var updated = entries
        var changed = false
        for project in projects {
            let key = key(for: project)
            if updated[key] == nil {
                var value = Preference()
                value.addedAt = Date()
                updated[key] = value
                changed = true
            }
        }
        if changed {
            entries = updated
            save()
        }
    }

    private func load() {
        guard let data = try? Data(contentsOf: storeURL),
              let decoded = try? decoder.decode([String: Preference].self, from: data)
        else { return }
        entries = decoded
    }

    private func save() {
        do {
            try FileManager.default.createDirectory(
                at: storeURL.deletingLastPathComponent(),
                withIntermediateDirectories: true
            )
            let data = try encoder.encode(entries)
            try data.write(to: storeURL, options: .atomic)
            try? FileManager.default.setAttributes(
                [.posixPermissions: 0o600],
                ofItemAtPath: storeURL.path
            )
        } catch {
            NSLog("ProjectPreferences save failed: %@", error.localizedDescription)
        }
    }
}
