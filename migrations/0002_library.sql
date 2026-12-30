CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT NOT NULL, author TEXT NOT NULL, subject TEXT NOT NULL, century INTEGER NOT NULL, copies INTEGER NOT NULL, shelf TEXT NOT NULL, keys TEXT NOT NULL);
CREATE TABLE loans (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, owner TEXT NOT NULL, book_id INTEGER NOT NULL REFERENCES books (id),
  status TEXT NOT NULL CHECK (status IN ('waiting', 'ready', 'out', 'returned', 'cancelled')),
  due TEXT, renewed INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE INDEX loans_book ON loans (book_id, status, created_at);
CREATE INDEX loans_owner ON loans (owner);
