-- «Көксерек» платформасы: бастапқы схема (Neon PostgreSQL)
-- Қайта орындауға болады: барлық нысандар IF NOT EXISTS арқылы жасалады.

-- gen_random_uuid() PostgreSQL 13+ нұсқасында кіріктірілген (Neon-да қосымша кеңейту қажет емес).

-- Сессиялар. rev — сессиядағы кез келген өзгерістің монотонды нөмірі (мұғалімнің дельта-сұранысы үшін).
create table if not exists sessions (
  id                  uuid primary key default gen_random_uuid(),
  code                text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  teacher_secret_hash text not null,
  state               text not null default 'open' check (state in ('open', 'closed')),
  rev                 bigint not null default 0,
  created_at          timestamptz not null default now(),
  closed_at           timestamptz,
  expires_at          timestamptz not null default (now() + interval '30 days')
);

-- Қатысушылар. Бір құрылғы = бір қатысушы; бірдей аттар біріктірілмейді.
create table if not exists participants (
  id           uuid primary key,
  session_id   uuid not null references sessions(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 60),
  secret_hash  text not null,
  join_key     text not null check (char_length(join_key) between 16 and 64),
  rev          bigint not null,
  joined_at    timestamptz not null default now(),
  unique (session_id, join_key)
);
create index if not exists participants_session_rev_idx on participants (session_id, rev);

-- Жауаптар: қатысушы + тапсырма бойынша бір жол.
create table if not exists submissions (
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null references sessions(id) on delete cascade,
  participant_id uuid not null references participants(id) on delete cascade,
  task_id        smallint not null check (task_id between 1 and 4),
  status         text not null check (status in ('in_progress', 'submitted')),
  answer         jsonb,
  correct        smallint,            -- жабық бөліктің дұрыс саны (2-тапсырма: 0–3, 3-тапсырма: 0–4)
  total          smallint,            -- жабық бөліктің жалпы саны (0, 3 немесе 4)
  client_ts      bigint not null default 0,
  rev            bigint not null,
  submitted_at   timestamptz,
  updated_at     timestamptz not null default now(),
  unique (participant_id, task_id),
  check ((status = 'submitted') = (answer is not null))
);
create index if not exists submissions_session_rev_idx on submissions (session_id, rev);

-- Пікірлер: қатысушыға бір жазба, жаңартуға болады.
create table if not exists feedback (
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null references sessions(id) on delete cascade,
  participant_id uuid not null references participants(id) on delete cascade,
  rating         smallint not null check (rating between 1 and 5),
  body           text not null default '' check (char_length(body) <= 500),
  hidden         boolean not null default false,
  rev            bigint not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (participant_id)
);
create index if not exists feedback_session_rev_idx on feedback (session_id, rev);

-- Қайталанатын жіберулерді тану үшін idempotency кілттері.
create table if not exists idempotency_keys (
  participant_id uuid not null references participants(id) on delete cascade,
  key            text not null check (char_length(key) between 8 and 64),
  created_at     timestamptz not null default now(),
  primary key (participant_id, key)
);

-- Сұраныс жиілігін шектеу (IP хэші, жеке деректер сақталмайды).
create table if not exists rate_limits (
  k   text   not null,
  w   bigint not null,
  n   integer not null default 0,
  exp bigint not null,
  primary key (k, w)
);
create index if not exists rate_limits_exp_idx on rate_limits (exp);
