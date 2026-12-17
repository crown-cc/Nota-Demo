import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Req,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import { SessionGuard } from '../auth/session';
import { db } from '../database/store';
const local = "(started at time zone 'Asia/Shanghai')::date";
const today = "(now() at time zone 'Asia/Shanghai')::date";
const totals = `count(distinct operation)::int operations,count(*)::int calls,
sum(total) tokens,count(*) filter(where total is null)::int unknown_calls,
sum(audio_ms) filter(where status='succeeded') audio_ms,case when count(cost)=count(*) and count(distinct price->>'currency')=1 then sum(cost) end cost,
min(price->>'currency') currency`;
@Controller('usage')
@UseGuards(SessionGuard)
export class UsageController {
  @Get() async summary(@Req() req) {
    const args = [req.user.id];
    const periods = await db.query(
      `with calls as(select *,${local} as day from ai_requests where u=$1)
 select p as period,${totals} from calls cross join (values ('today'),('month'),('all')) as periods(p)
 where p='all' or p='today' and day=${today} or p='month' and day>=date_trunc('month',${today})
 group by p`,
      args,
    );
    const groups = await db.query(
      `select model,kind,${totals} from ai_requests where u=$1 group by model,kind order by calls desc`,
      args,
    );
    const trend = await db.query(
      `select (${today}-${local}) as age,${totals} from ai_requests where u=$1 and ${local}>${today}-30 group by age`,
      args,
    );
    const operations = await db.query(
      `select r.operation,j.started,j.k,j.state,coalesce(i.d->>'title',i.d->>'question') title,
 sum(total) tokens,count(*) filter(where total is null)::int unknown_calls
 from ai_requests r join jobs j on j.id=r.operation left join items i on i.u=j.u and i.k=j.k and i.id=j.item
 where r.u=$1 group by r.operation,j.id,i.u,i.k,i.id order by j.started desc`,
      args,
    );
    return { periods, groups, trend, operations };
  }
  @Get(':id') async detail(@Req() req, @Param('id', ParseUUIDPipe) id: string) {
    const args = [req.user.id, id];
    const [summary] = await db.query('select * from operation_usage where u=$1 and operation=$2', args);
    if (!summary) throw new NotFoundException();
    const requests = await db.query(
      `select id,note,run,operation,provider,model,kind,step,retry,started,ended,ms,status,error,provider_id,input,output,total,hit,miss,reasoning,audio_ms,bytes,part,price,cost from ai_requests where u=$1 and operation=$2 order by started`,
      args,
    );
    return { ...summary, requests };
  }
}
