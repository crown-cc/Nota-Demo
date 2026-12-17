create table audio_files (
 u uuid references accounts(id), id uuid, path text unique not null, sha text,
 mime text not null, bytes bigint not null check(bytes>0), duration_ms bigint not null,
 note uuid, status text not null default 'uploaded', created timestamptz default now(),
 primary key(u,id),unique(u,note)
);
create table audio_parts (
 u uuid,id uuid,part integer,offset_ms bigint,result jsonb not null,
 primary key(u,id,part), foreign key(u,id) references audio_files on delete cascade
);
alter table jobs add column started timestamptz, add column ended timestamptz,
 add constraint owner_operation unique(u,id);
create table ai_requests(
 id uuid primary key, u uuid not null, operation uuid not null, note uuid, run uuid not null,
 provider text not null, model text not null, kind text not null, step int, retry int,
 started timestamptz not null, ended timestamptz, ms bigint,
 status text not null default 'running', error text, provider_id text,
 input bigint, output bigint,total bigint,hit bigint,miss bigint,reasoning bigint,
 audio_ms bigint,bytes bigint,part int, raw jsonb,price jsonb,cost numeric(28,12),
 foreign key(u,operation) references jobs(u,id)
);
create index requests_history on ai_requests(u,started desc);
create index by_operation on ai_requests(u,operation);
create index orphan_audio on audio_files(status,created);
create view operation_usage as
select r.u,r.operation, count(*)::int as calls,
 count(*) filter(where total is null)::int as unknown_calls,
 sum(total) as tokens,sum(input) as input,sum(output) as output,sum(hit) as hit,sum(miss) as miss,
 sum(input) filter(where kind='asr') as asr_input,sum(output) filter(where kind='asr') as asr_output,
 sum(input) filter(where kind<>'asr') as text_input,sum(output) filter(where kind<>'asr') as text_output,
 sum(ms) filter(where kind='asr') as asr_ms,sum(ms) filter(where kind<>'asr') as text_ms,
 sum(cost) filter(where kind='asr') as asr_cost,sum(cost) filter(where kind<>'asr') as text_cost,
 case when count(cost)=count(*) and count(distinct price->>'currency')=1 then sum(cost) end as cost,
 jsonb_array_length(coalesce(j.ctx->'results','[]')) as tools,
 round(extract(epoch from (coalesce(j.ended,now())-j.started))*1000) as elapsed_ms
from ai_requests r join jobs j on j.id=r.operation and j.u=r.u group by r.u,r.operation,j.id;
