/**
 * The user's own database, one step per version. Never edit a step that has shipped: add a new one
 * to the end, and every phone catches up the next time the app opens.
 */
export const migrations: string[] = [
  /* 1: everything in the version-one design */ `
-- Conventions
--   Dates (log_date, valid_from) are local calendar days, YYYY-MM-DD.
--   Timestamps (..._at) are UTC, ISO 8601.
--   Ids are text. What you log gets a UUID made on the phone. Built-in foods, exercises and
--   meals have fixed ids. Either way, two devices never clash.
--   deleted_at marks a row as deleted. Rows are kept so a deletion can sync.
--   Weights keep the number and unit you typed. The _kg columns are derived.

-- ---------------------------------------------------------------- You

CREATE TABLE profile (
  id              INTEGER PRIMARY KEY CHECK (id = 1),   -- one row
  sex             TEXT CHECK (sex IN ('male','female')), -- used only by the starting formula
  birth_date      TEXT,
  height_cm       REAL CHECK (height_cm > 0),
  activity_factor REAL NOT NULL DEFAULT 1.5 CHECK (activity_factor BETWEEN 1.2 AND 2.2),
  weight_unit     TEXT NOT NULL DEFAULT 'kg' CHECK (weight_unit IN ('kg','lb')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;

CREATE TABLE goal (
  id               TEXT PRIMARY KEY,
  kind             TEXT NOT NULL CHECK (kind IN ('gain','maintain','lose')),
  rate_pct_week    REAL NOT NULL CHECK (rate_pct_week BETWEEN -1.0 AND 0.5), -- % of body weight a week
  protein_g_per_kg REAL NOT NULL DEFAULT 1.6 CHECK (protein_g_per_kg BETWEEN 0.8 AND 3.0),
  training_day_extra_kcal REAL NOT NULL DEFAULT 0 CHECK (training_day_extra_kcal >= 0),
  starts_on        TEXT NOT NULL,
  ends_on          TEXT,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at       TEXT,
  CHECK ((kind = 'gain' AND rate_pct_week > 0) OR (kind = 'lose' AND rate_pct_week < 0)
         OR (kind = 'maintain' AND rate_pct_week = 0))
) STRICT;

CREATE TABLE day (
  log_date      TEXT PRIMARY KEY CHECK (log_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  day_type      TEXT CHECK (day_type IN ('training','rest')),  -- null = decide from the workout log
  food_complete INTEGER NOT NULL DEFAULT 0 CHECK (food_complete IN (0,1)), -- only complete days feed the burn estimate
  notes         TEXT,
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at    TEXT
) STRICT;

CREATE TABLE body_entry (
  id          TEXT PRIMARY KEY,
  log_date    TEXT NOT NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('weight','body_fat','waist','hips','chest','neck','arm','thigh','calf')),
  value       REAL NOT NULL CHECK (value > 0),
  unit        TEXT NOT NULL CHECK (unit IN ('kg','lb','%','cm','in')),
  value_metric REAL GENERATED ALWAYS AS (
                 CASE unit WHEN 'lb' THEN value * 0.45359237 WHEN 'in' THEN value * 2.54 ELSE value END) STORED,
  measured_at TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at  TEXT
) STRICT;

-- One row per weekly check-in: what the app worked out, and what it suggested.
CREATE TABLE burn_estimate (
  id                TEXT PRIMARY KEY,
  as_of             TEXT NOT NULL,
  window_days       INTEGER NOT NULL,
  complete_days     INTEGER NOT NULL,       -- days with food fully logged
  weigh_ins         INTEGER NOT NULL,
  avg_intake_kcal   REAL,
  weight_kg_per_day REAL,                   -- slope of the weight trend
  formula_kcal      REAL NOT NULL,          -- starting guess
  measured_kcal     REAL,                   -- from your own logs
  burn_kcal         REAL NOT NULL,          -- the two combined
  low_kcal          REAL NOT NULL,
  high_kcal         REAL NOT NULL,
  target_kcal       REAL NOT NULL,
  accepted_at       TEXT,                   -- null until you accept the new target
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at        TEXT
) STRICT;

-- ---------------------------------------------------------------- Food

CREATE TABLE nutrient (
  id       INTEGER PRIMARY KEY,             -- USDA nutrient number, e.g. 203 = protein
  tag      TEXT UNIQUE,                     -- INFOODS code, e.g. PROCNT (energy, vitamin A and lutein use USDA's spelling)
  name     TEXT NOT NULL,
  unit     TEXT NOT NULL CHECK (unit IN ('kcal','g','mg','ug')),
  category TEXT NOT NULL CHECK (category IN ('energy','macro','fat','vitamin','mineral','other')),
  position INTEGER NOT NULL
) STRICT;

-- A food is never edited once logged. An edit adds a new row and sets replaced_by
-- on the old one, so past days keep the numbers they were logged with.
CREATE TABLE food (
  id           TEXT PRIMARY KEY,
  kind         TEXT NOT NULL CHECK (kind IN ('generic','branded','custom','recipe','quick')),
  name         TEXT NOT NULL,
  brand        TEXT,
  barcode      TEXT CHECK (barcode IS NULL OR (barcode NOT GLOB '*[^0-9]*' AND length(barcode) BETWEEN 8 AND 14)),
  basis_unit   TEXT NOT NULL DEFAULT 'g' CHECK (basis_unit IN ('g','ml')),  -- nutrients are per 100 of these
  source       TEXT NOT NULL CHECK (source IN ('usda_fndds','usda_sr','open_food_facts','user')),
  source_ref   TEXT,                        -- the food's id in that source
  is_favourite INTEGER NOT NULL DEFAULT 0 CHECK (is_favourite IN (0,1)),
  replaced_by  TEXT REFERENCES food(id),
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at   TEXT
) STRICT;

CREATE TABLE food_portion (
  id       TEXT PRIMARY KEY,
  food_id  TEXT NOT NULL REFERENCES food(id) ON DELETE CASCADE,
  name     TEXT NOT NULL,                   -- "1 cup", "1 slice"
  amount   REAL NOT NULL CHECK (amount > 0), -- in the food's basis_unit
  position INTEGER NOT NULL DEFAULT 0
) STRICT;

-- One row per nutrient. No row means unknown, which is not the same as zero.
CREATE TABLE food_nutrient (
  food_id     TEXT NOT NULL REFERENCES food(id) ON DELETE CASCADE,
  nutrient_id INTEGER NOT NULL REFERENCES nutrient(id),
  per_100     REAL NOT NULL CHECK (per_100 >= 0),
  is_partial  INTEGER NOT NULL DEFAULT 0 CHECK (is_partial IN (0,1)), -- 1 = a recipe ingredient had no value
  PRIMARY KEY (food_id, nutrient_id)
) STRICT, WITHOUT ROWID;

-- A recipe is a food with ingredients. Its nutrients are worked out on save.
CREATE TABLE recipe (
  food_id       TEXT PRIMARY KEY REFERENCES food(id) ON DELETE CASCADE,
  servings      REAL NOT NULL DEFAULT 1 CHECK (servings > 0),
  cooked_weight REAL CHECK (cooked_weight > 0),  -- null = add up the ingredients
  instructions  TEXT
) STRICT;

CREATE TABLE recipe_item (
  id         TEXT PRIMARY KEY,
  recipe_id  TEXT NOT NULL REFERENCES recipe(food_id) ON DELETE CASCADE,
  food_id    TEXT NOT NULL REFERENCES food(id),
  portion_id TEXT REFERENCES food_portion(id),
  quantity   REAL NOT NULL CHECK (quantity > 0),
  amount     REAL NOT NULL CHECK (amount > 0),   -- resolved g or ml
  position   INTEGER NOT NULL,
  CHECK (food_id <> recipe_id)
) STRICT;

CREATE TABLE meal (                          -- Breakfast, Lunch, Dinner, Snacks, or your own
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  position   INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
) STRICT;

CREATE TABLE diary_entry (
  id         TEXT PRIMARY KEY,
  log_date   TEXT NOT NULL CHECK (log_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  meal_id    TEXT NOT NULL REFERENCES meal(id),
  food_id    TEXT NOT NULL REFERENCES food(id),
  portion_id TEXT REFERENCES food_portion(id),
  quantity   REAL NOT NULL CHECK (quantity > 0),  -- portions, or g/ml when portion_id is null
  amount     REAL NOT NULL CHECK (amount > 0),    -- resolved g or ml; every total uses this
  position   INTEGER NOT NULL DEFAULT 0,
  logged_at  TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
) STRICT;

-- Targets keep their start date, so old days are judged by the target you had then.
CREATE TABLE nutrient_target (
  id          TEXT PRIMARY KEY,
  nutrient_id INTEGER NOT NULL REFERENCES nutrient(id),
  day_type    TEXT NOT NULL DEFAULT 'any' CHECK (day_type IN ('any','training','rest')),
  min_amount  REAL CHECK (min_amount >= 0),
  max_amount  REAL CHECK (max_amount >= 0),
  valid_from  TEXT NOT NULL,
  source      TEXT NOT NULL DEFAULT 'auto' CHECK (source IN ('auto','user')),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at  TEXT,
  CHECK (min_amount IS NOT NULL OR max_amount IS NOT NULL)
) STRICT;

-- ---------------------------------------------------------------- Workouts

CREATE TABLE exercise (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  tracking     TEXT NOT NULL DEFAULT 'weight_reps'
               CHECK (tracking IN ('weight_reps','bodyweight_reps','reps','duration','distance_duration')),
  equipment    TEXT,
  instructions TEXT,
  is_key_lift  INTEGER NOT NULL DEFAULT 0 CHECK (is_key_lift IN (0,1)), -- counts towards the strength trend
  source       TEXT NOT NULL DEFAULT 'user' CHECK (source IN ('free_exercise_db','user')),
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at   TEXT
) STRICT;

CREATE TABLE exercise_muscle (
  exercise_id TEXT NOT NULL REFERENCES exercise(id) ON DELETE CASCADE,
  muscle      TEXT NOT NULL,
  role        TEXT NOT NULL CHECK (role IN ('primary','secondary')),
  PRIMARY KEY (exercise_id, muscle)
) STRICT, WITHOUT ROWID;

CREATE TABLE template (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  notes      TEXT,
  position   INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
) STRICT;

CREATE TABLE template_exercise (
  id             TEXT PRIMARY KEY,
  template_id    TEXT NOT NULL REFERENCES template(id) ON DELETE CASCADE,
  exercise_id    TEXT NOT NULL REFERENCES exercise(id),
  position       INTEGER NOT NULL,
  superset_group INTEGER,                    -- same number = done back to back
  rest_seconds   INTEGER CHECK (rest_seconds >= 0),
  notes          TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at     TEXT
) STRICT;

CREATE TABLE template_set (                  -- each template saves its own weights and reps
  id                   TEXT PRIMARY KEY,
  template_exercise_id TEXT NOT NULL REFERENCES template_exercise(id) ON DELETE CASCADE,
  position             INTEGER NOT NULL,
  set_type             TEXT NOT NULL DEFAULT 'normal' CHECK (set_type IN ('normal','warmup','drop','failure')),
  weight               REAL,
  weight_unit          TEXT CHECK (weight_unit IN ('kg','lb')),
  reps                 INTEGER CHECK (reps >= 0),
  duration_s           INTEGER CHECK (duration_s >= 0),
  distance_m           REAL CHECK (distance_m >= 0),
  created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at           TEXT,
  CHECK (weight IS NULL OR weight_unit IS NOT NULL)
) STRICT;

CREATE TABLE workout (
  id          TEXT PRIMARY KEY,
  template_id TEXT REFERENCES template(id),
  name        TEXT NOT NULL,
  log_date    TEXT NOT NULL CHECK (log_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  started_at  TEXT NOT NULL,
  finished_at TEXT,                          -- null = still in progress
  notes       TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at  TEXT
) STRICT;

CREATE TABLE workout_exercise (
  id             TEXT PRIMARY KEY,
  workout_id     TEXT NOT NULL REFERENCES workout(id) ON DELETE CASCADE,
  exercise_id    TEXT NOT NULL REFERENCES exercise(id),
  position       INTEGER NOT NULL,
  superset_group INTEGER,
  rest_seconds   INTEGER CHECK (rest_seconds >= 0),
  notes          TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at     TEXT
) STRICT;

CREATE TABLE workout_set (
  id                  TEXT PRIMARY KEY,
  workout_exercise_id TEXT NOT NULL REFERENCES workout_exercise(id) ON DELETE CASCADE,
  position            INTEGER NOT NULL,
  set_type            TEXT NOT NULL DEFAULT 'normal' CHECK (set_type IN ('normal','warmup','drop','failure')),
  weight              REAL,                  -- added weight for bodyweight exercises; negative = assisted
  weight_unit         TEXT CHECK (weight_unit IN ('kg','lb')),
  weight_kg           REAL GENERATED ALWAYS AS (
                        CASE weight_unit WHEN 'lb' THEN weight * 0.45359237 ELSE weight END) STORED,
  reps                INTEGER CHECK (reps >= 0),
  duration_s          INTEGER CHECK (duration_s >= 0),
  distance_m          REAL CHECK (distance_m >= 0),
  rpe                 REAL CHECK (rpe BETWEEN 1 AND 10),
  completed_at        TEXT,                  -- set when you tick the set
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at          TEXT,
  CHECK (weight IS NULL OR weight_unit IS NOT NULL)
) STRICT;

-- ---------------------------------------------------------------- Indexes

CREATE UNIQUE INDEX body_entry_one_weight_a_day ON body_entry(log_date) WHERE kind = 'weight' AND deleted_at IS NULL;
CREATE INDEX body_entry_kind_date   ON body_entry(kind, log_date);
CREATE INDEX diary_entry_date       ON diary_entry(log_date);
CREATE INDEX diary_entry_food       ON diary_entry(food_id);
CREATE INDEX food_barcode           ON food(barcode) WHERE barcode IS NOT NULL;
CREATE INDEX food_source            ON food(source, source_ref);
CREATE INDEX food_portion_food      ON food_portion(food_id);
CREATE INDEX recipe_item_recipe     ON recipe_item(recipe_id);
CREATE INDEX nutrient_target_lookup ON nutrient_target(nutrient_id, day_type, valid_from);
CREATE INDEX template_exercise_tpl  ON template_exercise(template_id);
CREATE INDEX template_set_ex        ON template_set(template_exercise_id);
CREATE INDEX workout_date           ON workout(log_date);
CREATE INDEX workout_exercise_wk    ON workout_exercise(workout_id);
CREATE INDEX workout_exercise_ex    ON workout_exercise(exercise_id);
CREATE INDEX workout_set_ex         ON workout_set(workout_exercise_id);

-- ---------------------------------------------------------------- Views

-- Every ticked working set. Warm-ups are left out of volume, records and trends.
CREATE VIEW v_set AS
SELECT s.id AS set_id, w.id AS workout_id, w.log_date, we.exercise_id, s.position, s.set_type,
       s.weight_kg, s.reps, s.completed_at,
       CASE WHEN s.weight_kg > 0 THEN s.weight_kg * s.reps END AS volume_kg,
       CASE WHEN s.weight_kg > 0 AND s.reps = 1 THEN s.weight_kg
            WHEN s.weight_kg > 0 AND s.reps BETWEEN 2 AND 12 THEN s.weight_kg * (1 + s.reps / 30.0)
       END AS e1rm_kg                         -- estimated one-rep max (Epley)
FROM workout_set s
JOIN workout_exercise we ON we.id = s.workout_exercise_id AND we.deleted_at IS NULL
JOIN workout w           ON w.id = we.workout_id          AND w.deleted_at IS NULL
WHERE s.completed_at IS NOT NULL AND s.deleted_at IS NULL AND s.set_type <> 'warmup';

CREATE VIEW v_day_food AS
SELECT d.log_date,
       SUM(CASE WHEN fn.nutrient_id = 208 THEN fn.per_100 * d.amount / 100 END) AS kcal,
       SUM(CASE WHEN fn.nutrient_id = 203 THEN fn.per_100 * d.amount / 100 END) AS protein_g,
       SUM(CASE WHEN fn.nutrient_id = 205 THEN fn.per_100 * d.amount / 100 END) AS carbs_g,
       SUM(CASE WHEN fn.nutrient_id = 204 THEN fn.per_100 * d.amount / 100 END) AS fat_g
FROM diary_entry d
JOIN food_nutrient fn ON fn.food_id = d.food_id AND fn.nutrient_id IN (203,204,205,208)
WHERE d.deleted_at IS NULL
GROUP BY d.log_date;

CREATE VIEW v_day_workout AS
SELECT log_date, COUNT(DISTINCT workout_id) AS workouts, COUNT(*) AS working_sets, SUM(volume_kg) AS volume_kg
FROM v_set GROUP BY log_date;

-- The daily record: food, training and body weight side by side.
CREATE VIEW v_day AS
WITH dates AS (
  SELECT log_date FROM diary_entry WHERE deleted_at IS NULL
  UNION SELECT log_date FROM workout WHERE deleted_at IS NULL
  UNION SELECT log_date FROM body_entry WHERE deleted_at IS NULL
  UNION SELECT log_date FROM day WHERE deleted_at IS NULL)
SELECT dates.log_date,
       COALESCE(day.day_type, CASE WHEN dw.workouts > 0 THEN 'training' ELSE 'rest' END) AS day_type,
       COALESCE(day.food_complete, 0) AS food_complete,
       f.kcal, f.protein_g, f.carbs_g, f.fat_g,
       COALESCE(dw.workouts, 0) AS workouts, dw.working_sets, dw.volume_kg,
       b.value_metric AS weight_kg
FROM dates
LEFT JOIN day             ON day.log_date = dates.log_date AND day.deleted_at IS NULL
LEFT JOIN v_day_food f    ON f.log_date = dates.log_date
LEFT JOIN v_day_workout dw ON dw.log_date = dates.log_date
LEFT JOIN body_entry b    ON b.log_date = dates.log_date AND b.kind = 'weight' AND b.deleted_at IS NULL;

-- ---------------------------------------------------------------- Triggers

-- updated_at is set here, so no screen can forget it.
CREATE TRIGGER profile_touch AFTER UPDATE ON profile WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE profile SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER goal_touch AFTER UPDATE ON goal WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE goal SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER day_touch AFTER UPDATE ON day WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE day SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE log_date = NEW.log_date; END;
CREATE TRIGGER body_entry_touch AFTER UPDATE ON body_entry WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE body_entry SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER burn_estimate_touch AFTER UPDATE ON burn_estimate WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE burn_estimate SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER food_touch AFTER UPDATE ON food WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE food SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER meal_touch AFTER UPDATE ON meal WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE meal SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER diary_entry_touch AFTER UPDATE ON diary_entry WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE diary_entry SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER nutrient_target_touch AFTER UPDATE ON nutrient_target WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE nutrient_target SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER exercise_touch AFTER UPDATE ON exercise WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE exercise SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER template_touch AFTER UPDATE ON template WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE template SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER template_exercise_touch AFTER UPDATE ON template_exercise WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE template_exercise SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER template_set_touch AFTER UPDATE ON template_set WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE template_set SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER workout_touch AFTER UPDATE ON workout WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE workout SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER workout_exercise_touch AFTER UPDATE ON workout_exercise WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE workout_exercise SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER workout_set_touch AFTER UPDATE ON workout_set WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE workout_set SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

-- ---------------------------------------------------------------- Nutrient list

-- The 65 values in USDA FNDDS 2021-2023. Add rows here to track more.
INSERT INTO nutrient (id, tag, name, unit, category, position) VALUES
  (208, 'ENERC_KCAL', 'Energy', 'kcal', 'energy', 1),
  (203, 'PROCNT', 'Protein', 'g', 'macro', 2),
  (205, 'CHOCDF', 'Carbohydrate', 'g', 'macro', 3),
  (204, 'FAT', 'Fat, total', 'g', 'macro', 4),
  (221, 'ALC', 'Alcohol', 'g', 'macro', 5),
  (269, 'SUGAR', 'Sugars, total', 'g', 'macro', 6),
  (291, 'FIBTG', 'Dietary fiber', 'g', 'macro', 7),
  (255, 'WATER', 'Water', 'g', 'other', 8),
  (606, 'FASAT', 'Saturated fat', 'g', 'fat', 9),
  (645, 'FAMS', 'Monounsaturated fat', 'g', 'fat', 10),
  (646, 'FAPU', 'Polyunsaturated fat', 'g', 'fat', 11),
  (601, 'CHOLE', 'Cholesterol', 'mg', 'fat', 12),
  (607, 'F4D0', 'Butyric acid 4:0', 'g', 'fat', 13),
  (608, 'F6D0', 'Caproic acid 6:0', 'g', 'fat', 14),
  (609, 'F8D0', 'Caprylic acid 8:0', 'g', 'fat', 15),
  (610, 'F10D0', 'Capric acid 10:0', 'g', 'fat', 16),
  (611, 'F12D0', 'Lauric acid 12:0', 'g', 'fat', 17),
  (612, 'F14D0', 'Myristic acid 14:0', 'g', 'fat', 18),
  (613, 'F16D0', 'Palmitic acid 16:0', 'g', 'fat', 19),
  (614, 'F18D0', 'Stearic acid 18:0', 'g', 'fat', 20),
  (626, 'F16D1', 'Palmitoleic acid 16:1', 'g', 'fat', 21),
  (617, 'F18D1', 'Oleic acid 18:1', 'g', 'fat', 22),
  (628, 'F20D1', 'Gadoleic acid 20:1', 'g', 'fat', 23),
  (630, 'F22D1', 'Erucic acid 22:1', 'g', 'fat', 24),
  (618, 'F18D2', 'Linoleic acid 18:2', 'g', 'fat', 25),
  (619, 'F18D3', 'Linolenic acid 18:3', 'g', 'fat', 26),
  (627, 'F18D4', 'Parinaric acid 18:4', 'g', 'fat', 27),
  (620, 'F20D4', 'Arachidonic acid 20:4', 'g', 'fat', 28),
  (629, 'F20D5N3', 'EPA 20:5 n-3', 'g', 'fat', 29),
  (631, 'F22D5N3', 'DPA 22:5 n-3', 'g', 'fat', 30),
  (621, 'F22D6N3', 'DHA 22:6 n-3', 'g', 'fat', 31),
  (320, 'VITA_RAE', 'Vitamin A, RAE', 'ug', 'vitamin', 32),
  (319, 'RETOL', 'Retinol', 'ug', 'vitamin', 33),
  (322, 'CARTA', 'Alpha-carotene', 'ug', 'vitamin', 34),
  (321, 'CARTB', 'Beta-carotene', 'ug', 'vitamin', 35),
  (334, 'CRYPXB', 'Beta-cryptoxanthin', 'ug', 'vitamin', 36),
  (337, 'LYCPN', 'Lycopene', 'ug', 'vitamin', 37),
  (338, 'LUT+ZEA', 'Lutein + zeaxanthin', 'ug', 'vitamin', 38),
  (323, 'TOCPHA', 'Vitamin E (alpha-tocopherol)', 'mg', 'vitamin', 39),
  (573, NULL, 'Vitamin E, added', 'mg', 'vitamin', 40),
  (328, 'VITD', 'Vitamin D (D2 + D3)', 'ug', 'vitamin', 41),
  (430, 'VITK1', 'Vitamin K1 (phylloquinone)', 'ug', 'vitamin', 42),
  (401, 'VITC', 'Vitamin C', 'mg', 'vitamin', 43),
  (404, 'THIA', 'Thiamin (B1)', 'mg', 'vitamin', 44),
  (405, 'RIBF', 'Riboflavin (B2)', 'mg', 'vitamin', 45),
  (406, 'NIA', 'Niacin (B3)', 'mg', 'vitamin', 46),
  (415, 'VITB6A', 'Vitamin B6', 'mg', 'vitamin', 47),
  (417, 'FOL', 'Folate, total', 'ug', 'vitamin', 48),
  (435, 'FOLDFE', 'Folate, DFE', 'ug', 'vitamin', 49),
  (431, 'FOLAC', 'Folic acid', 'ug', 'vitamin', 50),
  (432, 'FOLFD', 'Food folate', 'ug', 'vitamin', 51),
  (418, 'VITB12', 'Vitamin B12', 'ug', 'vitamin', 52),
  (578, NULL, 'Vitamin B12, added', 'ug', 'vitamin', 53),
  (421, 'CHOLN', 'Choline, total', 'mg', 'vitamin', 54),
  (301, 'CA', 'Calcium', 'mg', 'mineral', 55),
  (303, 'FE', 'Iron', 'mg', 'mineral', 56),
  (304, 'MG', 'Magnesium', 'mg', 'mineral', 57),
  (305, 'P', 'Phosphorus', 'mg', 'mineral', 58),
  (306, 'K', 'Potassium', 'mg', 'mineral', 59),
  (307, 'NA', 'Sodium', 'mg', 'mineral', 60),
  (309, 'ZN', 'Zinc', 'mg', 'mineral', 61),
  (312, 'CU', 'Copper', 'mg', 'mineral', 62),
  (317, 'SE', 'Selenium', 'ug', 'mineral', 63),
  (262, 'CAFFN', 'Caffeine', 'mg', 'other', 64),
  (263, 'THEBRN', 'Theobromine', 'mg', 'other', 65);
`,
  /* 2: total or net carbs, cardio and stretches apart from lifts, and quicker lookups by date */ `
ALTER TABLE profile ADD COLUMN net_carbs INTEGER NOT NULL DEFAULT 0 CHECK (net_carbs IN (0,1));
ALTER TABLE exercise ADD COLUMN kind TEXT NOT NULL DEFAULT 'strength' CHECK (kind IN ('strength','cardio','stretch'));
CREATE INDEX workout_started ON workout(started_at);
`,
  /* 3: the answers from the setup, and when it was finished or skipped */ `
ALTER TABLE profile ADD COLUMN workouts_week INTEGER CHECK (workouts_week BETWEEN 0 AND 14);
ALTER TABLE profile ADD COLUMN setup_at TEXT;
`,
  /* 4: the usual rest between sets, and walking in place of an activity level */ `
ALTER TABLE profile ADD COLUMN rest_seconds INTEGER NOT NULL DEFAULT 120 CHECK (rest_seconds BETWEEN 0 AND 3600);
ALTER TABLE profile ADD COLUMN walk_minutes INTEGER CHECK (walk_minutes BETWEEN 0 AND 1440);
`,
  /* 5: packaged food, food that goes by the serving, and whether to look barcodes up online */ `
ALTER TABLE profile ADD COLUMN online_lookup INTEGER NOT NULL DEFAULT 1 CHECK (online_lookup IN (0,1));

-- SQLite can't change what a column allows, so this makes the table again. New are the source
-- 'usda_branded', the basis_unit 'serving' for food with no known weight, and source_year.
CREATE TABLE food_new (
  id           TEXT PRIMARY KEY,
  kind         TEXT NOT NULL CHECK (kind IN ('generic','branded','custom','recipe','quick')),
  name         TEXT NOT NULL,
  brand        TEXT,
  barcode      TEXT CHECK (barcode IS NULL OR (barcode NOT GLOB '*[^0-9]*' AND length(barcode) BETWEEN 8 AND 14)),
  basis_unit   TEXT NOT NULL DEFAULT 'g' CHECK (basis_unit IN ('g','ml','serving')),  -- nutrients are per 100 of these
  source       TEXT NOT NULL CHECK (source IN ('usda_fndds','usda_sr','usda_branded','open_food_facts','user')),
  source_ref   TEXT,                        -- the food's id in that source
  source_year  INTEGER,                     -- how old its numbers are
  is_favourite INTEGER NOT NULL DEFAULT 0 CHECK (is_favourite IN (0,1)),
  replaced_by  TEXT REFERENCES food(id),
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at   TEXT
) STRICT;
INSERT INTO food_new (id, kind, name, brand, barcode, basis_unit, source, source_ref, is_favourite, replaced_by,
                      created_at, updated_at, deleted_at)
  SELECT id, kind, name, brand, barcode, basis_unit, source, source_ref, is_favourite, replaced_by,
         created_at, updated_at, deleted_at FROM food;
DROP TABLE food;
ALTER TABLE food_new RENAME TO food;
CREATE INDEX food_barcode ON food(barcode) WHERE barcode IS NOT NULL;
CREATE INDEX food_source  ON food(source, source_ref);
CREATE INDEX food_kind    ON food(kind) WHERE kind <> 'generic';
CREATE INDEX recipe_item_food ON recipe_item(food_id);
CREATE TRIGGER food_touch AFTER UPDATE ON food WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE food SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
`,
  /* 6: more to eat on the days you train, taken from rest days */ `
CREATE TABLE training_plan (
  valid_from TEXT PRIMARY KEY CHECK (valid_from GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  weekdays   INTEGER NOT NULL CHECK (weekdays BETWEEN 0 AND 127), -- a bit for each day, the lowest for Sunday
  extra_kcal REAL NOT NULL CHECK (extra_kcal >= 0),               -- 0 = the same target every day
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
) STRICT;
CREATE TRIGGER training_plan_touch AFTER UPDATE ON training_plan WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE training_plan SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE valid_from = NEW.valid_from; END;
`,
  /* 7: what people set their own way, with a row for each thing they changed */ `
CREATE TABLE setting (
  name       TEXT PRIMARY KEY,                         -- src/lib/settings.ts lists them, and what each can be
  value      TEXT NOT NULL CHECK (json_valid(value)),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT, WITHOUT ROWID;
`,
  /* 8: more of what's on a label and in USDA's lists. Logging a food can have brought these along already. */ `
INSERT INTO nutrient (id, tag, name, unit, category, position) VALUES
  (605, 'FATRN', 'Trans fat', 'g', 'fat', 66),
  (539, NULL, 'Sugars, added', 'g', 'macro', 67),
  (410, 'PANTAC', 'Pantothenic acid (B5)', 'mg', 'vitamin', 68),
  (315, 'MN', 'Manganese', 'mg', 'mineral', 69)
  ON CONFLICT (id) DO UPDATE SET
    tag = excluded.tag, name = excluded.name, category = excluded.category, position = excluded.position;
`,
  /* 9: a note that stays with an exercise, and the bar it's done with */ `
ALTER TABLE exercise ADD COLUMN note TEXT;
ALTER TABLE exercise ADD COLUMN bar_kg REAL CHECK (bar_kg > 0); -- null = the usual one for its equipment
`,
  /* 10: recipes that log each food by itself, foods that log themselves, water, and the time you ate */ `
ALTER TABLE recipe ADD COLUMN is_apart INTEGER NOT NULL DEFAULT 0 CHECK (is_apart IN (0,1));

CREATE TABLE repeat_food (
  id         TEXT PRIMARY KEY,
  meal_id    TEXT NOT NULL REFERENCES meal(id),
  food_id    TEXT NOT NULL REFERENCES food(id),
  portion_id TEXT REFERENCES food_portion(id),
  quantity   REAL NOT NULL CHECK (quantity > 0),
  amount     REAL NOT NULL CHECK (amount > 0),
  eaten_at   TEXT CHECK (eaten_at GLOB '[0-2][0-9]:[0-5][0-9]'),
  weekdays   INTEGER NOT NULL CHECK (weekdays BETWEEN 1 AND 127), -- a bit for each day, the lowest for Sunday
  filled_to  TEXT NOT NULL,                 -- the latest day that has been seen to, whether it was one of those or not
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
) STRICT;
CREATE TRIGGER repeat_food_touch AFTER UPDATE ON repeat_food WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE repeat_food SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
ALTER TABLE diary_entry ADD COLUMN repeat_id TEXT REFERENCES repeat_food(id); -- what logged it, if you didn't
CREATE UNIQUE INDEX diary_entry_one_repeat_a_day ON diary_entry(repeat_id, log_date) WHERE repeat_id IS NOT NULL;

-- By the clock where you were, such as 18:30. Null when you didn't say.
ALTER TABLE diary_entry ADD COLUMN eaten_at TEXT CHECK (eaten_at GLOB '[0-2][0-9]:[0-5][0-9]');

CREATE TABLE water (
  id         TEXT PRIMARY KEY,
  log_date   TEXT NOT NULL CHECK (log_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ml         REAL NOT NULL CHECK (ml > 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
) STRICT;
CREATE INDEX water_date ON water(log_date);
CREATE TRIGGER water_touch AFTER UPDATE ON water WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE water SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
`,
  /* 11: folders for templates, and how many reps to aim for */ `
CREATE TABLE folder (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  position   INTEGER NOT NULL,
  is_open    INTEGER NOT NULL DEFAULT 1 CHECK (is_open IN (0,1)), -- whether its templates show
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
) STRICT;
CREATE TRIGGER folder_touch AFTER UPDATE ON folder WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE folder SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
ALTER TABLE template ADD COLUMN folder_id TEXT REFERENCES folder(id);

-- "6 to 8" for every set that isn't a warm-up. Null in both for no particular number.
ALTER TABLE template_exercise ADD COLUMN reps_from INTEGER CHECK (reps_from > 0);
ALTER TABLE template_exercise ADD COLUMN reps_to INTEGER CHECK (reps_to >= reps_from);
ALTER TABLE workout_exercise ADD COLUMN reps_from INTEGER CHECK (reps_from > 0);
ALTER TABLE workout_exercise ADD COLUMN reps_to INTEGER CHECK (reps_to >= reps_from);
`,
  /* 12: measurements, and a weight to get to */ `
-- Body weight stays in body_entry. The kinds are in src/lib/measures.ts.
CREATE TABLE measurement (
  id          TEXT PRIMARY KEY,
  log_date    TEXT NOT NULL CHECK (log_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  kind        TEXT NOT NULL,
  value       REAL NOT NULL CHECK (value > 0),
  second      REAL CHECK (second > 0),   -- the lower number of a blood pressure
  unit        TEXT NOT NULL CHECK (unit IN ('cm','in','%','mmHg','bpm')),
  measured_at TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at  TEXT
) STRICT;
CREATE INDEX measurement_kind_date ON measurement(kind, log_date);
CREATE TRIGGER measurement_touch AFTER UPDATE ON measurement WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE measurement SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

ALTER TABLE goal ADD COLUMN target_kg REAL CHECK (target_kg > 0); -- null for just a pace
`,
  /* 13: measurements of someone's own */ `
-- Such as sleep in hours. Its id is the kind of its measurements. The unit is empty for a plain number.
CREATE TABLE measure_kind (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  unit       TEXT NOT NULL,
  position   INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
) STRICT;
CREATE TRIGGER measure_kind_touch AFTER UPDATE ON measure_kind WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE measure_kind SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

-- The same table, with any unit and a zero, which SQLite can only do by making it again.
CREATE TABLE new_measurement (
  id          TEXT PRIMARY KEY,
  log_date    TEXT NOT NULL CHECK (log_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  kind        TEXT NOT NULL,             -- one in src/lib/measures.ts, or the id of a measure_kind
  value       REAL NOT NULL CHECK (value >= 0),
  second      REAL CHECK (second > 0),   -- the lower number of a blood pressure
  unit        TEXT NOT NULL,
  measured_at TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at  TEXT
) STRICT;
INSERT INTO new_measurement
  SELECT id, log_date, kind, value, second, unit, measured_at, created_at, updated_at, deleted_at FROM measurement;
DROP TABLE measurement;
ALTER TABLE new_measurement RENAME TO measurement;
CREATE INDEX measurement_kind_date ON measurement(kind, log_date);
CREATE TRIGGER measurement_touch AFTER UPDATE ON measurement WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE measurement SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
`,
  /* 14: which workout goes on which day of the week, for who wants that */ `
-- A template, or a folder whose templates take turns. Without either, the ones outside of folders take turns.
CREATE TABLE planned_day (
  weekday     INTEGER PRIMARY KEY CHECK (weekday BETWEEN 0 AND 6), -- 0 for Sunday
  template_id TEXT REFERENCES template(id),
  folder_id   TEXT REFERENCES folder(id),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at  TEXT,
  CHECK (template_id IS NULL OR folder_id IS NULL)
) STRICT;
CREATE TRIGGER planned_day_touch AFTER UPDATE ON planned_day WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE planned_day SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE weekday = NEW.weekday; END;
`,
  /* 15: only the templates in a folder take turns. The other ones belong to nothing, and an old one came up first */ `
UPDATE planned_day SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE template_id IS NULL AND folder_id IS NULL AND deleted_at IS NULL;
`,
];
