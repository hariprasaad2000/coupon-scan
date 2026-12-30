CREATE TABLE IF NOT EXISTS coupons (
  code    TEXT PRIMARY KEY,  -- capital letters and digits only, no dash
  member  TEXT NOT NULL,
  offer   TEXT NOT NULL,
  used_at TEXT               -- UTC time, or NULL while the coupon is unused
);

CREATE INDEX IF NOT EXISTS coupons_used_at ON coupons (used_at);
