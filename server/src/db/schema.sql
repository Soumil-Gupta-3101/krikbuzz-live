CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  role text NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS matches (
  id text PRIMARY KEY,
  title text NOT NULL,
  team_a text NOT NULL,
  team_b text NOT NULL,
  status text NOT NULL
);

CREATE TABLE IF NOT EXISTS balls (
  match_id text NOT NULL REFERENCES matches(id),
  seq int NOT NULL,
  loop_no int NOT NULL,
  script_index int NOT NULL,
  innings smallint NOT NULL CHECK (innings IN (1, 2)),
  over_no smallint NOT NULL,
  ball_no smallint NOT NULL,
  legal boolean NOT NULL,
  striker text NOT NULL,
  non_striker text NOT NULL,
  bowler text NOT NULL,
  runs_bat smallint NOT NULL,
  extras smallint NOT NULL,
  extra_type text,
  wicket_type text,
  player_out text,
  score_runs smallint NOT NULL,
  score_wickets smallint NOT NULL,
  score_legal_balls smallint NOT NULL,
  target smallint,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, seq)
);

CREATE TABLE IF NOT EXISTS predictions (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  match_id text NOT NULL REFERENCES matches(id),
  loop_no int NOT NULL,
  innings smallint NOT NULL,
  over_no smallint NOT NULL,
  bucket text NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'scored', 'void')),
  points smallint,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, match_id, loop_no, innings, over_no)
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id bigserial PRIMARY KEY,
  match_id text NOT NULL REFERENCES matches(id),
  user_id uuid NOT NULL REFERENCES users(id),
  text text NOT NULL CHECK (length(text) BETWEEN 1 AND 280),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS commentary_cache (
  script_hash text NOT NULL,
  script_index int NOT NULL,
  text text NOT NULL,
  PRIMARY KEY (script_hash, script_index)
);

CREATE INDEX IF NOT EXISTS idx_balls_match_loop
  ON balls (match_id, loop_no);

CREATE INDEX IF NOT EXISTS idx_predictions_match_status
  ON predictions (match_id, status);

CREATE INDEX IF NOT EXISTS idx_predictions_match_user
  ON predictions (match_id, user_id);

CREATE INDEX IF NOT EXISTS idx_chat_messages_match_id_desc
  ON chat_messages (match_id, id DESC);
