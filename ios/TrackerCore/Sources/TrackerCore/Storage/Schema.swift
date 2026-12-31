enum Schema {
    private static let migrations = [
        """
        CREATE TABLE activity (
            id TEXT PRIMARY KEY NOT NULL,
            name TEXT NOT NULL,
            details TEXT,
            color TEXT NOT NULL,
            icon TEXT,
            measure TEXT NOT NULL,
            display TEXT NOT NULL,
            goal_amount REAL,
            goal_period TEXT,
            archived INTEGER NOT NULL,
            sort_order INTEGER NOT NULL,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            deleted_at INTEGER
        ) WITHOUT ROWID;

        CREATE TABLE entry (
            id TEXT PRIMARY KEY NOT NULL,
            activity_id TEXT NOT NULL,
            started_at INTEGER NOT NULL,
            ended_at INTEGER,
            note TEXT,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            deleted_at INTEGER
        ) WITHOUT ROWID;

        CREATE INDEX entry_by_activity ON entry (activity_id, started_at) WHERE deleted_at IS NULL;

        CREATE TABLE completion (
            activity_id TEXT NOT NULL,
            day INTEGER NOT NULL,
            done INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            PRIMARY KEY (activity_id, day)
        ) WITHOUT ROWID;

        CREATE TABLE sync_state (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            revision INTEGER NOT NULL DEFAULT 0,
            needs_upload INTEGER NOT NULL DEFAULT 0,
            server_version INTEGER NOT NULL DEFAULT 0,
            server TEXT
        );

        INSERT INTO sync_state (id) VALUES (1);
        """,
        // Forgetting the server version makes the next sync download again, which recovers fields
        // that earlier versions dropped. Without it the server would answer 304.
        """
        ALTER TABLE activity ADD COLUMN unknown_fields TEXT;
        ALTER TABLE entry ADD COLUMN unknown_fields TEXT;
        ALTER TABLE completion ADD COLUMN unknown_fields TEXT;
        UPDATE sync_state SET server_version = 0;
        """,
    ]

    static func migrate(_ database: Database, to target: Int = migrations.count) throws {
        try database.transaction(immediate: true) {
            let version = try database.query("PRAGMA user_version") { Int($0.integer(0)) }.first ?? 0
            guard version <= migrations.count else {
                throw TrackerError("This data was written by a newer version of the app.")
            }
            for migration in migrations.prefix(target).dropFirst(version) {
                try database.execute(migration)
            }
            try database.execute("PRAGMA user_version = \(target)")
        }
    }
}
