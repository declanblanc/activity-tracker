import Foundation
import Synchronization
import Testing
@testable import TrackerCore

private final class FakeServer: Sendable {
    struct State {
        var json: String?
        var version: Millis = 0
        var uploads = 0
        var beforeNextUpload: (@Sendable () throws -> Void)?
    }

    let state = Mutex(State())

    func respond(to request: URLRequest) throws -> (Data, URLResponse) {
        let reply = { (status: Int, body: [String: Any]) in
            (
                try JSONSerialization.data(withJSONObject: body),
                HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!
            )
        }
        guard request.value(forHTTPHeaderField: "Authorization") == "Bearer secret" else { return try reply(401, [:]) }

        if request.httpMethod == "GET" {
            let (json, version) = state.withLock { ($0.json, $0.version) }
            if request.value(forHTTPHeaderField: "If-None-Match") == "\"\(version)\"" { return try reply(304, [:]) }
            return try reply(200, ["json": json ?? NSNull(), "updatedAt": version])
        }

        let interruption = state.withLock { state in
            defer { state.beforeNextUpload = nil }
            return state.beforeNextUpload
        }
        try interruption?()
        let accepted: Millis? = state.withLock { state in
            guard request.value(forHTTPHeaderField: "If-Match") == "\"\(state.version)\"" else { return nil }
            state.json = String(decoding: request.httpBody!, as: UTF8.self)
            state.version += 1
            state.uploads += 1
            return state.version
        }
        return try accepted.map { try reply(200, ["updatedAt": $0]) } ?? reply(412, [:])
    }

    func put(_ records: Records) throws {
        let json = String(decoding: try TransferFile.encode(records, exportedAt: 0), as: UTF8.self)
        state.withLock {
            $0.json = json
            $0.version += 1
        }
    }

    func records() throws -> Records {
        try TransferFile.decode(Data(try #require(state.withLock { $0.json }).utf8))
    }

    var uploads: Int { state.withLock { $0.uploads } }
}

@Suite struct SyncTests {
    private let server = FakeServer()
    private let clock = TestClock(at("2026-07-31T09:00:00-07:00"))
    private let store: TrackerStore
    private let engine: SyncEngine
    private let account: SyncServer

    init() throws {
        store = try makeStore(clock: clock)
        account = try SyncServer(address: "sync.example.com", token: "secret")
        engine = SyncEngine(store: store) { [server] in try server.respond(to: $0) }
    }

    @Test func uploadsOnceThenGoesQuiet() async throws {
        try store.saveActivity(draft("Work"))
        try await engine.sync(with: account)
        try await engine.sync(with: account)
        #expect(try server.records() == store.allRecords())
        #expect(server.uploads == 1)
    }

    @Test func aPulledChangeIsNotEchoedBack() async throws {
        try server.put(Records(activities: [activity()]))
        try await engine.sync(with: account)
        #expect(try store.snapshot().records.activities.map(\.id) == ["a"])
        #expect(server.uploads == 0)
    }

    @Test func aLocalEditIsUploadedEvenWhenTheServerHoldsNewerTimestamps() async throws {
        var remote = activity()
        remote.updatedAt = clock.now + .day
        try server.put(Records(activities: [remote]))
        try await engine.sync(with: account)
        try store.setCompletion(activityID: "a", day: day("2026-07-30"), done: true)
        try await engine.sync(with: account)
        #expect(try server.records().completions.count == 1)
    }

    @Test func remergesWhenAnotherDeviceWritesFirst() async throws {
        try store.saveActivity(draft("Mine"))
        server.state.withLock { [server] in
            $0.beforeNextUpload = { try server.put(Records(activities: [activity()])) }
        }
        try await engine.sync(with: account)
        #expect(Set(try server.records().activities.map(\.name)) == ["Mine", "Work"])
    }

    @Test func twoTimersForOneActivityResolveToTheLatest() async throws {
        try store.merge(Records(activities: [activity()], entries: [entry("2026-07-31T07:00:00-07:00", nil)]))
        try server.put(Records(activities: [activity()], entries: [entry("2026-07-31T08:00:00-07:00", nil)]))
        try await engine.sync(with: account)
        let entries = try server.records().entries.sorted { $0.startedAt < $1.startedAt }
        #expect(entries.map(\.endedAt) == [at("2026-07-31T08:00:00-07:00"), nil])
    }

    @Test func changingServersSendsEverythingToTheNewOne() async throws {
        try store.saveActivity(draft("Work"))
        try await engine.sync(with: account)
        let other = FakeServer()
        let moved = SyncEngine(store: store) { try other.respond(to: $0) }
        try await moved.sync(with: SyncServer(address: "https://other.example.com", token: "secret"))
        #expect(try other.records().activities.count == 1)
    }

    @Test func erasingADeviceDoesNotEraseTheServer() async throws {
        try store.saveActivity(draft("Work"))
        try await engine.sync(with: account)
        try store.deleteAllData()
        try await engine.sync(with: account)
        #expect(try store.snapshot().records.activities.count == 1)
    }

    @Test(arguments: [false, true])
    func erasingDuringAnUploadDoesNotEraseTheServer(hasSyncedBefore: Bool) async throws {
        try store.saveActivity(draft("Work"))
        if hasSyncedBefore {
            try await engine.sync(with: account)
            try store.saveActivity(draft("Read"))
        }
        server.state.withLock { [store] in $0.beforeNextUpload = { try store.deleteAllData() } }
        try await engine.sync(with: account)
        let uploaded = Set(try server.records().activities.map(\.name))
        #expect(try store.allRecords() == Records())

        try store.saveActivity(draft("New"))
        try await engine.sync(with: account)
        #expect(Set(try server.records().activities.map(\.name)) == uploaded.union(["New"]))
        #expect(try store.allRecords() == server.records())
    }

    @Test func aRefusedTokenLeavesTheDataAlone() async throws {
        try store.saveActivity(draft("Work"))
        let before = try store.allRecords()
        await #expect(throws: TrackerError.self) {
            try await engine.sync(with: SyncServer(address: "sync.example.com", token: "wrong"))
        }
        #expect(try store.allRecords() == before)
        #expect(server.uploads == 0)
    }

    @Test func neverSendsATokenOverPlainHTTPToARemoteHost() throws {
        #expect(throws: TrackerError.self) { try SyncServer(address: "http://sync.example.com", token: "t") }
        #expect(try SyncServer(address: "http://localhost:8787/", token: "t").endpoint.absoluteString
            == "http://localhost:8787/api/data")
    }
}
