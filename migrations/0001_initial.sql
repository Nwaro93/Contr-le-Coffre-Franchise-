CREATE TABLE IF NOT EXISTS audits (
  id TEXT PRIMARY KEY,
  restaurant TEXT NOT NULL,
  audit_date TEXT NOT NULL,
  controleur TEXT NOT NULL,
  statut TEXT NOT NULL,
  temoin TEXT NOT NULL,
  cible REAL NOT NULL,
  total_fond REAL NOT NULL,
  total_petite_caisse REAL NOT NULL,
  total_caissons REAL NOT NULL,
  total_constate REAL NOT NULL,
  ecart REAL NOT NULL,
  commentaire TEXT,
  payload_json TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_audits_created_at ON audits(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audits_restaurant ON audits(restaurant);
