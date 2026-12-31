struct PendingUpload: Sendable {
    let records: Records
    let revision: Int64
    let serverVersion: Millis
}

extension TrackerStore {
    func prepareSync(with server: String) throws {
        let known = try read { try $0.query("SELECT server FROM sync_state") { $0.optionalText(0) } }
        guard known.first != server else { return }
        try write(needsUpload: false) { database, _ in
            let isEmpty = try database.allRecords() == Records()
            try database.run(
                "UPDATE sync_state SET server = ?, server_version = 0, needs_upload = ?",
                .text(server), .flag(!isEmpty)
            )
        }
    }

    func serverVersion() throws -> Millis {
        try read { try $0.serverVersion() }
    }

    func mergeDownload(_ records: Records?, version: Millis) throws {
        try write(needsUpload: false) { database, now in
            if let records {
                let outcome = try database.merge(records, now: now)
                if outcome.corrected { try database.run("UPDATE sync_state SET needs_upload = 1") }
            }
            try database.run("UPDATE sync_state SET server_version = ?", .integer(version))
        }
    }

    func pendingUpload() throws -> PendingUpload? {
        try read { database in
            let pending = try database.query("SELECT needs_upload FROM sync_state") { $0.flag(0) }
            guard pending.first == true else { return nil }
            return PendingUpload(
                records: try database.allRecords(),
                revision: try database.revision(),
                serverVersion: try database.serverVersion()
            )
        }
    }

    func finishUpload(version: Millis, revision: Int64) throws {
        try write(needsUpload: false) { database, _ in
            let unchanged = try database.revision() == revision
            try database.run("UPDATE sync_state SET server_version = ?", .integer(version))
            if unchanged { try database.run("UPDATE sync_state SET needs_upload = 0") }
        }
    }
}

extension Database {
    fileprivate func serverVersion() throws -> Millis {
        try query("SELECT server_version FROM sync_state") { $0.integer(0) }.first ?? 0
    }
}
