ALTER TABLE nav_observations
ADD COLUMN contributed_capital REAL NOT NULL DEFAULT 500
CHECK (contributed_capital > 0);
