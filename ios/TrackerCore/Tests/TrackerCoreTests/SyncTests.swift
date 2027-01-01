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

    /// Adds a field to every record, as a newer version of the web app would, without restamping them.
    func addUnknownFields(_ fields: UnknownFields) throws {
        var records = try records()
        for index in records.activities.indices { records.activities[index].unknownFields = fields }
        for index in records.entries.indices { records.entries[index].unknownFields = fields }
        for index in records.completions.indices { records.completions[index].unknownFields = fields }
        try put(records)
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

    private let newer: UnknownFields = ["tags": .list([.text("a"), .null, .object(["n": .number(1.5)])]), "pinned": .flag(true)]

    @Test func editsKeepFieldsThisVersionDoesNotKnow() async throws {
        let done = Completion(activityID: "a", day: day("2026-07-30"), done: true, updatedAt: 0)
        let logged = entry("2026-07-31T07:00:00-07:00", "2026-07-31T08:00:00-07:00")
        try server.put(Records(activities: [activity()], entries: [logged], completions: [done]))
        try server.addUnknownFields(newer)
        try await engine.sync(with: account)

        var renamed = draft("Renamed")
        renamed.activityID = "a"
        try store.saveActivity(renamed)
        try store.saveEntry(
            id: logged.id, activityID: "a", startedAt: logged.startedAt, endedAt: logged.endedAt, note: "edited"
        )
        try store.setCompletion(activityID: "a", day: done.day, done: false)
        try await engine.sync(with: account)

        let uploaded = try server.records()
        #expect(uploaded.activities.map(\.name) == ["Renamed"])
        #expect(uploaded.entries.map(\.note) == ["edited"])
        #expect(uploaded.completions.map(\.done) == [false])
        #expect(uploaded.activities.map(\.unknownFields) == [newer])
        #expect(uploaded.entries.map(\.unknownFields) == [newer])
        #expect(uploaded.completions.map(\.unknownFields) == [newer])
    }

    @Test func updatingTheAppRecoversFieldsAnEarlierVersionDropped() async throws {
        try server.put(Records(activities: [activity()]))
        try server.addUnknownFields(newer)
        let version = server.state.withLock { $0.version }

        // A device on the first schema that has already merged this version of the server's copy.
        let path = FileManager.default.temporaryDirectory.appending(path: "\(UUID()).sqlite").path
        let old = try Database(path: path)
        try Schema.migrate(old, to: 1)
        let created = activity().createdAt
        try old.execute("""
            INSERT INTO activity VALUES
            ('a', 'Work', NULL, '#fff', NULL, 'count', 'habit', NULL, NULL, 0, 0, \(created), \(created), NULL);
            UPDATE sync_state SET server = 'https://sync.example.com', server_version = \(version);
            """)

        let updated = try TrackerStore(path: path, clock: { [clock] in clock.now })
        #expect(try updated.allRecords().activities == [activity()])
        try updated.setCompletion(activityID: "a", day: day("2026-07-30"), done: true)
        try await SyncEngine(store: updated) { [server] in try server.respond(to: $0) }.sync(with: account)
        #expect(server.uploads == 1)
        #expect(try server.records().activities.map(\.unknownFields) == [newer])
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
