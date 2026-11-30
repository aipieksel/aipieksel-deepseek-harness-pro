import AppKit
import Combine
import SwiftUI

enum ProjectSortMode: String, CaseIterable, Identifiable {
    case recent
    case mostUsed
    case name
    case manual

    var id: String { rawValue }

    var label: String {
        switch self {
        case .recent: return "Recently used"
        case .mostUsed: return "Most used"
        case .name: return "Name"
        case .manual: return "Manual order"
        }
    }

    var systemImage: String {
        switch self {
        case .recent: return "clock"
        case .mostUsed: return "chart.bar"
        case .name: return "textformat"
        case .manual: return "line.3.horizontal"
        }
    }
}

struct ContentView: View {
    @StateObject private var registry = ProjectRegistry()
    @StateObject private var launcher = HarnessLauncher()
    @StateObject private var preferences = ProjectPreferences()

    @AppStorage("launcher.projectSort") private var sortRaw = ProjectSortMode.recent.rawValue
    @State private var searchText = ""
    @State private var favoritesOnly = false

    private var sortMode: ProjectSortMode {
        ProjectSortMode(rawValue: sortRaw) ?? .recent
    }

    private var sortBinding: Binding<ProjectSortMode> {
        Binding(
            get: { sortMode },
            set: { sortRaw = $0.rawValue }
        )
    }

    var body: some View {
        NavigationSplitView {
            sidebar
                .navigationSplitViewColumnWidth(min: 260, ideal: 320, max: 380)
        } detail: {
            detail
        }
        .toolbar {
            ToolbarItemGroup {
                Button {
                    registry.addProject()
                } label: {
                    Label("Add", systemImage: "plus")
                }

                Button {
                    registry.save()
                } label: {
                    Label("Save", systemImage: "square.and.arrow.down")
                }

                Button {
                    registry.load()
                } label: {
                    Label("Reload", systemImage: "arrow.clockwise")
                }
            }
        }
        .onAppear {
            preferences.sync(registry.projects)
        }
        .onReceive(registry.$projects) { projects in
            preferences.sync(projects)
        }
    }

    private var sidebar: some View {
        VStack(spacing: 0) {
            List(selection: $registry.selectedID) {
                ForEach(visibleProjects) { project in
                    ProjectRow(
                        project: project,
                        isRunning: launcher.isRunning(project),
                        favorite: preferences.isFavorite(project),
                        usageCount: preferences.entry(for: project).launchCount,
                        onToggleFavorite: { preferences.toggleFavorite(project) }
                    )
                    .tag(project.id)
                    .contextMenu {
                        Button {
                            preferences.toggleFavorite(project)
                        } label: {
                            Label(
                                preferences.isFavorite(project) ? "Remove Favorite" : "Favorite",
                                systemImage: preferences.isFavorite(project) ? "star.slash" : "star"
                            )
                        }

                        if sortMode == .manual {
                            Divider()
                            Button("Move Up") {
                                registry.moveProject(project, by: -1)
                            }
                            .disabled(registry.projects.first?.id == project.id)

                            Button("Move Down") {
                                registry.moveProject(project, by: 1)
                            }
                            .disabled(registry.projects.last?.id == project.id)
                        }
                    }
                }
                .onMove { source, destination in
                    guard sortMode == .manual,
                          searchText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                          !favoritesOnly
                    else { return }
                    registry.moveProjects(fromOffsets: source, toOffset: destination)
                }
            }
            .listStyle(.sidebar)
            .searchable(text: $searchText, placement: .sidebar, prompt: "Search projects")

            Divider()

            HStack(spacing: 8) {
                Menu {
                    Picker("Sort", selection: sortBinding) {
                        ForEach(ProjectSortMode.allCases) { mode in
                            Label(mode.label, systemImage: mode.systemImage)
                                .tag(mode)
                        }
                    }

                    Divider()

                    Toggle("Favorites only", isOn: $favoritesOnly)

                    Toggle("Reorder manually", isOn: Binding(
                        get: { sortMode == .manual },
                        set: { enabled in
                            sortRaw = (enabled ? ProjectSortMode.manual : .recent).rawValue
                        }
                    ))
                } label: {
                    Label("Sort", systemImage: "arrow.up.arrow.down")
                }
                .menuStyle(.borderlessButton)
                .fixedSize()
                .help("Sort and filter projects")

                Button {
                    favoritesOnly.toggle()
                } label: {
                    Image(systemName: favoritesOnly ? "star.fill" : "star")
                }
                .buttonStyle(.borderless)
                .foregroundStyle(favoritesOnly ? .yellow : .secondary)
                .help(favoritesOnly ? "Show all projects" : "Show favorites only")

                Spacer()

                Text("\(visibleProjects.count)/\(registry.projects.count)")
                    .font(.caption)
                    .foregroundStyle(.secondary)

                Button {
                    NSWorkspace.shared.open(registry.registryURL)
                } label: {
                    Label("Config", systemImage: "doc.text")
                }
            }
            .padding(10)
        }
    }

    private var filteredProjects: [HarnessProject] {
        let query = searchText.trimmingCharacters(in: .whitespacesAndNewlines)
        return registry.projects.filter { project in
            guard !favoritesOnly || preferences.isFavorite(project) else { return false }
            guard !query.isEmpty else { return true }
            return project.name.localizedCaseInsensitiveContains(query)
                || project.path.localizedCaseInsensitiveContains(query)
                || String(project.port).contains(query)
        }
    }

    private var visibleProjects: [HarnessProject] {
        let indexed = filteredProjects.enumerated().map { (index: $0.offset, project: $0.element) }
        switch sortMode {
        case .manual:
            return filteredProjects
        case .name:
            return indexed.sorted { left, right in
                let leftFavorite = preferences.isFavorite(left.project)
                let rightFavorite = preferences.isFavorite(right.project)
                if leftFavorite != rightFavorite { return leftFavorite }
                let comparison = left.project.name.localizedStandardCompare(right.project.name)
                return comparison == .orderedSame ? left.index < right.index : comparison == .orderedAscending
            }.map(\.project)
        case .mostUsed:
            return indexed.sorted { left, right in
                let leftFavorite = preferences.isFavorite(left.project)
                let rightFavorite = preferences.isFavorite(right.project)
                if leftFavorite != rightFavorite { return leftFavorite }
                let leftEntry = preferences.entry(for: left.project)
                let rightEntry = preferences.entry(for: right.project)
                if leftEntry.launchCount != rightEntry.launchCount {
                    return leftEntry.launchCount > rightEntry.launchCount
                }
                let leftDate = leftEntry.lastLaunched ?? leftEntry.addedAt ?? .distantPast
                let rightDate = rightEntry.lastLaunched ?? rightEntry.addedAt ?? .distantPast
                if leftDate != rightDate { return leftDate > rightDate }
                return left.index < right.index
            }.map(\.project)
        case .recent:
            return indexed.sorted { left, right in
                let leftFavorite = preferences.isFavorite(left.project)
                let rightFavorite = preferences.isFavorite(right.project)
                if leftFavorite != rightFavorite { return leftFavorite }
                let leftEntry = preferences.entry(for: left.project)
                let rightEntry = preferences.entry(for: right.project)
                let leftDate = leftEntry.lastLaunched ?? leftEntry.addedAt ?? .distantPast
                let rightDate = rightEntry.lastLaunched ?? rightEntry.addedAt ?? .distantPast
                if leftDate != rightDate { return leftDate > rightDate }
                return left.index < right.index
            }.map(\.project)
        }
    }

    @ViewBuilder
    private var detail: some View {
        if let binding = selectedProjectBinding {
            ProjectDetailView(
                project: binding,
                registry: registry,
                launcher: launcher,
                preferences: preferences
            )
        } else {
            ContentUnavailableView(
                "No Project Selected",
                systemImage: "terminal",
                description: Text("Add or select a project to launch DeepSeek Harness.")
            )
        }
    }

    private var selectedProjectBinding: Binding<HarnessProject>? {
        guard let id = registry.selectedID,
              let index = registry.projects.firstIndex(where: { $0.id == id })
        else { return nil }

        return Binding(
            get: { registry.projects[index] },
            set: { registry.projects[index] = $0 }
        )
    }
}

private struct ProjectRow: View {
    let project: HarnessProject
    let isRunning: Bool
    let favorite: Bool
    let usageCount: Int
    let onToggleFavorite: () -> Void

    var body: some View {
        HStack(spacing: 6) {
            Label {
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 5) {
                        Text(project.name)
                            .fontWeight(.medium)
                            .lineLimit(1)

                        if isRunning {
                            Circle()
                                .fill(.green)
                                .frame(width: 7, height: 7)
                        }
                    }

                    HStack(spacing: 4) {
                        Text(":\(project.port)")
                        if usageCount > 0 {
                            Text("· \(usageCount)×")
                        }
                        Text(project.path)
                            .lineLimit(1)
                    }
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                }
            } icon: {
                Image(systemName: isRunning ? "play.circle.fill" : (favorite ? "star.circle" : "terminal"))
                    .foregroundStyle(isRunning ? .green : (favorite ? .yellow : .secondary))
            }

            Spacer(minLength: 0)

            Button(action: onToggleFavorite) {
                Image(systemName: favorite ? "star.fill" : "star")
                    .foregroundStyle(favorite ? .yellow : .secondary)
            }
            .buttonStyle(.borderless)
            .help(favorite ? "Remove from favorites" : "Add to favorites")
        }
    }
}
