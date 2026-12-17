create table push_keys(singleton boolean primary key check(singleton), keys jsonb not null);
create table push_devices(endpoint text primary key, token text references sessions(token) on delete cascade, subscription jsonb not null);
