CREATE TABLE datasets (
  dataset TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('loaded','partial','not_loaded')),
  row_count INTEGER NOT NULL,
  source_instrument TEXT,
  effective_date TEXT,
  note TEXT NOT NULL,
  title TEXT,
  publisher TEXT,
  source_url TEXT,
  source_label TEXT,
  licence TEXT,
  cadence TEXT,
  cadence_note TEXT,
  max_age_days INTEGER,
  next_expected TEXT,
  caveat TEXT,
  fallback TEXT,
  catalog_path TEXT,
  last_checked TEXT,
  period_start TEXT,
  period_end TEXT
);
CREATE TABLE changelog (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dataset TEXT NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  summary TEXT NOT NULL,
  summary_id TEXT,
  recorded_at TEXT NOT NULL
);
CREATE TABLE holidays (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('libur_nasional','cuti_bersama')),
  year INTEGER NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL
);
CREATE INDEX idx_holidays_year ON holidays(year);
CREATE INDEX idx_holidays_date ON holidays(date);
CREATE TABLE wages_ump (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  province_code TEXT NOT NULL,
  province_name TEXT NOT NULL,
  year INTEGER NOT NULL,
  amount_idr INTEGER NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL,
  UNIQUE(province_code, year)
);
CREATE TABLE wages_umk (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  regency_code TEXT NOT NULL,
  regency_name TEXT NOT NULL,
  province_code TEXT NOT NULL,
  year INTEGER NOT NULL,
  amount_idr INTEGER NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL,
  UNIQUE(regency_code, year)
);
CREATE TABLE wilayah (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('provinsi','kabupaten','kecamatan','kelurahan')),
  parent_code TEXT,
  latitude REAL,
  longitude REAL,
  elevation_m REAL,
  utc_offset INTEGER,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL
);
CREATE INDEX idx_wilayah_parent ON wilayah(parent_code);
CREATE TABLE postal_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wilayah_code TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL
);
CREATE INDEX idx_postal_wilayah ON postal_codes(wilayah_code);
CREATE INDEX idx_postal_code ON postal_codes(postal_code);
CREATE TABLE tax_pph21_ter (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ter_category TEXT NOT NULL CHECK (ter_category IN ('A','B','C')),
  income_lower_idr INTEGER NOT NULL,
  income_upper_idr INTEGER,
  rate_percent REAL NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL
);
CREATE TABLE tax_ptkp (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  status_code TEXT NOT NULL,
  amount_idr INTEGER NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL,
  UNIQUE(status_code, effective_date)
);
CREATE TABLE prayer_method (
  id INTEGER PRIMARY KEY,
  method_name TEXT NOT NULL,
  fajr_angle REAL NOT NULL,
  isha_angle REAL NOT NULL,
  asr_factor INTEGER NOT NULL,
  ihtiyat_minutes INTEGER NOT NULL,
  dhuhr_offset_minutes INTEGER NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  notes TEXT NOT NULL
);
CREATE TABLE plate_prefixes (
  prefix TEXT PRIMARY KEY,
  region_name TEXT NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL
);
CREATE TABLE bpjs_rates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  program TEXT NOT NULL CHECK (program IN ('JHT','JP','JKK','JKM','JKP','JKN')),
  component TEXT NOT NULL,
  payer TEXT NOT NULL,
  risk_level TEXT,
  rate_percent REAL NOT NULL,
  wage_cap_idr INTEGER,
  status TEXT NOT NULL CHECK (status IN ('current','superseded')),
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL,
  note TEXT
);
CREATE TABLE bank_codes (
  bank_code TEXT PRIMARY KEY,
  bank_name TEXT NOT NULL,
  category TEXT,
  note TEXT,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL
);
CREATE TABLE fuel_prices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fuel_code TEXT NOT NULL UNIQUE,
  fuel_name TEXT NOT NULL,
  category TEXT NOT NULL,
  price_idr_per_litre INTEGER NOT NULL,
  taxes_included TEXT NOT NULL,
  note TEXT,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL
);
CREATE TABLE passport_fees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fee_code TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('passport','visa')),
  item TEXT NOT NULL,
  unit TEXT NOT NULL,
  amount_idr INTEGER NOT NULL,
  location TEXT NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL
);
CREATE TABLE kbli (
  code TEXT PRIMARY KEY,
  level TEXT NOT NULL CHECK (level IN ('kategori','golongan_pokok','golongan','subgolongan','kelompok')),
  parent TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL
);
CREATE INDEX idx_kbli_parent ON kbli(parent);
CREATE TABLE tax_rates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rate_code TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('ppn','bea_meterai','cukai_hasil_tembakau')),
  item TEXT NOT NULL,
  unit TEXT NOT NULL,
  value REAL NOT NULL,
  conditions TEXT,
  location TEXT NOT NULL,
  note TEXT,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL
);
CREATE TABLE ojol_tariffs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  zone_code TEXT NOT NULL UNIQUE,
  zone TEXT NOT NULL,
  regions TEXT NOT NULL,
  per_km_lower_idr INTEGER NOT NULL,
  per_km_upper_idr INTEGER NOT NULL,
  min_fare_lower_idr INTEGER NOT NULL,
  min_fare_upper_idr INTEGER NOT NULL,
  min_fare_covers_km INTEGER NOT NULL,
  location TEXT NOT NULL,
  note TEXT,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL
);
CREATE TABLE zakat (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  zakat_code TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('fitrah','penghasilan')),
  item TEXT NOT NULL,
  unit TEXT NOT NULL,
  value REAL NOT NULL,
  conditions TEXT,
  note TEXT,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL
);
CREATE TABLE het_prices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  het_code TEXT NOT NULL UNIQUE,
  commodity TEXT NOT NULL CHECK (commodity IN ('beras_medium','beras_premium','lpg_3kg')),
  region TEXT NOT NULL,
  unit TEXT NOT NULL,
  amount_idr INTEGER NOT NULL,
  location TEXT NOT NULL,
  note TEXT,
  source_instrument TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  source_url TEXT NOT NULL
);
CREATE TABLE food_commodities (
  code TEXT PRIMARY KEY,
  pihps_code INTEGER UNIQUE,
  pihps_id TEXT NOT NULL UNIQUE,
  parent TEXT REFERENCES food_commodities (code),
  name_id TEXT NOT NULL,
  name_en TEXT NOT NULL,
  unit TEXT NOT NULL
);
CREATE TABLE food_prices (
  month TEXT NOT NULL,
  observed_on TEXT NOT NULL,
  province_code TEXT NOT NULL,
  commodity TEXT NOT NULL REFERENCES food_commodities (code),
  price_idr_per_kg INTEGER NOT NULL CHECK (price_idr_per_kg > 0),
  PRIMARY KEY (month, province_code, commodity)
) WITHOUT ROWID;
CREATE INDEX food_prices_province_commodity_month ON food_prices (province_code, commodity, month);
CREATE TABLE food_prices_latest (
  observed_on TEXT NOT NULL,
  province_code TEXT NOT NULL,
  commodity TEXT NOT NULL REFERENCES food_commodities (code),
  market TEXT NOT NULL CHECK (market IN ('tradisional', 'modern')),
  price_idr INTEGER NOT NULL CHECK (price_idr > 0),
  PRIMARY KEY (province_code, commodity, market)
) WITHOUT ROWID;
CREATE TABLE stats_indicators (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  unit TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('provinsi','kabupaten')),
  source_instrument TEXT NOT NULL,
  source_url TEXT NOT NULL,
  source_files TEXT NOT NULL,
  note TEXT NOT NULL
);
CREATE TABLE stats (
  indicator TEXT NOT NULL,
  period TEXT NOT NULL,
  region_code TEXT NOT NULL,
  value REAL NOT NULL,
  PRIMARY KEY (indicator, period, region_code)
) WITHOUT ROWID;
CREATE INDEX idx_stats_region ON stats(indicator, region_code);
CREATE TABLE faostat_idn (
  series TEXT NOT NULL,
  source TEXT NOT NULL,
  item TEXT NOT NULL,
  element TEXT NOT NULL,
  unit TEXT NOT NULL,
  period TEXT NOT NULL,
  value REAL NOT NULL,
  flag TEXT NOT NULL,
  PRIMARY KEY (series, period)
) WITHOUT ROWID;
