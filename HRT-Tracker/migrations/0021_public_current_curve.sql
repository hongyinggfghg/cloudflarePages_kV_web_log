CREATE TABLE IF NOT EXISTS public_current_curve (
    id TEXT PRIMARY KEY CHECK (id = 'primary'),
    owner_id TEXT NOT NULL,
    curve_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (owner_id) REFERENCES users(id)
);
