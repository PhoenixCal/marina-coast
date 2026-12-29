CREATE TABLE public_chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_public_id TEXT NOT NULL,
  username TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
