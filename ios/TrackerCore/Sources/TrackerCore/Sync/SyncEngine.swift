import Foundation

public struct SyncServer: Equatable, Sendable {
    public let url: URL
    public let token: String

    public init(address: String, token: String) throws {
        guard let token = token.trimmed else { throw TrackerError("Enter your sync token.") }
        guard var address = address.trimmed else { throw TrackerError("Enter your sync server’s address.") }
        if !address.contains("://") { address = "https://\(address)" }

        guard let components = URLComponents(string: address), let host = components.host, !host.isEmpty,
            components.user == nil, components.password == nil
        else { throw TrackerError("That server address is not a valid URL.") }

        let isLocal = ["localhost", "127.0.0.1"].contains(host) || host.hasSuffix(".local")
        guard components.scheme == "https" || (components.scheme == "http" && isLocal) else {
            throw TrackerError("The server address must start with https://.")
        }

        var origin = URLComponents()
        origin.scheme = components.scheme
        origin.host = host
        origin.port = components.port
        guard let url = origin.url else { throw TrackerError("That server address is not a valid URL.") }
        self.url = url
        self.token = token
    }

    var endpoint: URL { url.appending(path: "api/data") }
}

public actor SyncEngine {
    public typealias Transport = @Sendable (URLRequest) async throws -> (Data, URLResponse)

    private static let attempts = 2

    private let store: TrackerStore
    private let transport: Transport
    private var running: (server: SyncServer, task: Task<Void, any Error>)?

    public init(store: TrackerStore, transport: @escaping Transport = SyncEngine.urlSession) {
        self.store = store
        self.transport = transport
    }

    public static let urlSession: Transport = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.requestCachePolicy = .reloadIgnoringLocalAndRemoteCacheData
        configuration.timeoutIntervalForRequest = 30
        let session = URLSession(configuration: configuration)
        return { try await session.data(for: $0) }
    }()

    public func sync(with server: SyncServer) async throws {
        while let running {
            if running.server == server { return try await running.task.value }
            _ = try? await running.task.value
        }
        let task = Task { try await self.reconcile(with: server) }
        running = (server, task)
        defer { running = nil }
        try await task.value
    }

    private func reconcile(with server: SyncServer) async throws {
        try store.prepareSync(with: server.url.absoluteString)
        for _ in 0..<Self.attempts {
            if try await exchange(with: server) { return }
        }
        throw TrackerError("Another device wrote while this one was syncing. It will try again shortly.")
    }

    private func exchange(with server: SyncServer) async throws -> Bool {
        if let download = try await download(from: server) {
            let records = try download.json.map { try TransferFile.decode(Data($0.utf8)) }
            try store.mergeDownload(records, version: download.updatedAt)
        }

        guard let upload = try store.pendingUpload() else { return true }
        var request = request(for: server, method: "PUT", condition: ("If-Match", upload.serverVersion))
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try TransferFile.encode(upload.records, exportedAt: .now)
        let (data, status) = try await send(request)
        if status == 412 { return false }
        let version = try JSONDecoder().decode(UploadResponse.self, from: data).updatedAt
        try store.finishUpload(version: version, revision: upload.revision)
        return true
    }

    private func download(from server: SyncServer) async throws -> DownloadResponse? {
        let version = try store.serverVersion()
        let request = request(for: server, method: "GET", condition: ("If-None-Match", version))
        let (data, status) = try await send(request)
        if status == 304 { return nil }
        return try JSONDecoder().decode(DownloadResponse.self, from: data)
    }

    private func request(
        for server: SyncServer, method: String, condition: (header: String, version: Millis)
    ) -> URLRequest {
        var request = URLRequest(url: server.endpoint)
        request.httpMethod = method
        request.setValue("Bearer \(server.token)", forHTTPHeaderField: "Authorization")
        request.setValue("\"\(condition.version)\"", forHTTPHeaderField: condition.header)
        return request
    }

    private func send(_ request: URLRequest) async throws -> (Data, Int) {
        let (data, response) = try await transport(request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        switch status {
        case 200..<300, 304, 412:
            return (data, status)
        case 401:
            throw TrackerError("The server refused that sync token. Check it matches your other devices.")
        default:
            throw TrackerError("Sync failed with status \(status).")
        }
    }
}

private struct DownloadResponse: Decodable {
    let json: String?
    let updatedAt: Millis
}

private struct UploadResponse: Decodable {
    let updatedAt: Millis
}
