create table ai_settings(
 singleton boolean primary key default true check(singleton),
 text_model text not null default 'deepseek-flash',
 text_url text not null default 'https://api.deepseek.com',
 asr_model text not null default 'qwen-audio-3.1-asr-flash',
 daily_calls integer not null default 300 check(daily_calls>=0),
 max_steps integer not null default 8 check(max_steps>0),
 holidays date[] not null default '{}'
);
insert into ai_settings default values;
create table model_prices(
 provider text, model text, period text, currency text not null default 'CNY',
 unit text not null default 'millionTokens' check(unit in ('millionTokens','second')),
 input numeric(16,6) not null,hit numeric(16,6),output numeric(16,6),
 primary key(provider,model,period)
);
insert into model_prices(provider,model,period,input,hit,output) values
 ('bailian','qwen-audio-3.1-asr-flash','all',0.8,null,2.7),
 ('deepseek','deepseek-flash','peak',2,0.04,8),
 ('deepseek','deepseek-flash','off-peak',1,0.02,4);
