CREATE TABLE IF NOT EXISTS nav_observations (
  minute INTEGER PRIMARY KEY,
  timestamp TEXT NOT NULL,
  nav REAL NOT NULL CHECK (nav > 0),
  return_pct REAL NOT NULL
);
