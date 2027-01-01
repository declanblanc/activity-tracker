-- One row holding one JSON blob, stored opaquely; conflict resolution is the client's job.
CREATE TABLE blob (
  id        INTEGER PRIMARY KEY CHECK (id = 1),
  json      TEXT    NOT NULL,
  updatedAt INTEGER NOT NULL                     -- server clock; doubles as the blob's version
);
