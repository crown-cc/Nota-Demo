alter table jobs
  add constraint job_owner foreign key (u) references accounts(id),
  add constraint valid_billing check (billing in ('reserved','committed','released')),
  add constraint valid_state check (state in ('queued','running','waiting','completed','partial','failed','blocked'));

-- Serialize execution per resource even when multiple workers poll simultaneously.
create unique index active_job on jobs(u,k,item) where state in ('queued','running','waiting');

create table usage_reservations(
  id bigint generated always as identity primary key,
  operation_id uuid not null references jobs(id),
  bucket_day text not null,
  status text not null check(status in ('reserved','committed','released')),
  created_at timestamptz not null default now()
);
create unique index active_reservation on usage_reservations(operation_id) where status='reserved';
create unique index committed_once on usage_reservations(operation_id) where status='committed';
insert into usage_reservations(operation_id,bucket_day,status)
select id,day,billing from jobs where day is not null;
