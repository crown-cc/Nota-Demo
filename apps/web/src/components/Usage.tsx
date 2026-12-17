import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { UsageDetail, UsageSummary } from 'shared';
import { request } from '../services/api';
const panel =
  'rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] p-4 text-xs leading-6 text-[var(--nota-text-secondary)]';
const muted = 'text-[var(--nota-text-muted)]';
const kinds: Record<string, string> = {
  agent: '整理',
  history: '历史问答',
  clarification: '澄清续接',
  asr: '语音识别',
};
const amount = (cost?: string, currency = 'CNY') =>
  cost == null
    ? '未知'
    : (currency === 'CNY' ? '¥' : currency + ' ') + cost.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
const num = (n: string | null) => (n == null ? '未知' : Number(n).toLocaleString('zh-CN'));
const tokens = (v: { tokens: string | null; unknown_calls: number }) =>
  num(v.tokens) + (v.unknown_calls && v.tokens != null ? ' + 未知' : '');
const seconds = (ms: string) => (ms == null ? '未知' : (Number(ms) / 1000).toFixed(2) + ' 秒');
export function OperationUsage({
  uid,
  id,
  title = '本次 AI 消耗',
}: {
  uid: string;
  id: string;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const { data: d, isError } = useQuery<UsageDetail>({
    queryKey: [uid, 'usage', id],
    queryFn: () => request('usage/' + id),
    enabled: open,
    retry: false,
  });
  return (
    <details className={panel} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer font-medium text-[var(--nota-text)]">{title}</summary>
      {open &&
        (!d ? (
          <p>{isError ? '暂无可用统计' : '正在读取…'}</p>
        ) : (
          <>
            <p className="mt-3 font-medium">
              {tokens(d)} Token · {d.calls} 次模型请求 · {d.tools} 次工具调用
            </p>
            <p>
              {d.unknown_calls > 0 ? '已知用量 · ' : ''}输入 {num(d.input)} · 输出 {num(d.output)} ·
              总耗时 {seconds(d.elapsed_ms)}
            </p>
            {d.requests.some((r) => r.kind === 'asr') && (
              <p>
                语音输入 {num(d.asr_input)} · 输出 {num(d.asr_output)}
              </p>
            )}
            {d.requests.some((r) => r.kind !== 'asr') && (
              <p>
                文本输入 {num(d.text_input)} · 输出 {num(d.text_output)}
              </p>
            )}
            <p>预估费用 {amount(d.cost, d.requests[0]?.price?.currency)}</p>
            {d.requests.map((r) => (
              <div key={r.id} className="mt-2 border-t border-[var(--nota-border)] pt-2">
                <p>
                  {kinds[r.kind]} {r.step} · {r.model} {r.retry > 0 ? '· 重试 ' + r.retry : ''}{' '}
                  {r.status === 'failed'
                    ? '· 失败'
                    : r.status === 'running'
                      ? '· 执行中'
                      : r.status === 'interrupted'
                        ? '· 中断'
                        : ''}
                </p>
                <p className={muted}>
                  输入 {num(r.input)} · 输出 {num(r.output)} · 合计 {num(r.total)} Token
                </p>
                {r.hit != null && (
                  <p className={muted}>
                    缓存命中 {num(r.hit)} · 未命中 {num(r.miss)}
                  </p>
                )}
                {r.reasoning != null && <p className={muted}>推理 Token {num(r.reasoning)}</p>}
                <p className={muted}>
                  {seconds(r.ms)} · 预估 {amount(r.cost, r.price?.currency)}
                </p>
              </div>
            ))}
          </>
        ))}
    </details>
  );
}
export function Usage({ uid }: { uid: string }) {
  const [days, setDays] = useState(7);
  const [limit, more] = useState(5);
  const { data, isError } = useQuery<UsageSummary>({
    queryKey: [uid, 'usage'],
    queryFn: () => request('usage'),
  });
  if (!data) return <p className={muted}>{isError ? '用量暂不可用' : '正在加载用量…'}</p>;
  const series = Array.from({ length: days }, (_, i) => data.trend.find((t) => t.age === days - i - 1));
  const max = Math.max(1, ...series.map((v) => Number(v?.tokens || 0)));
  const all = data.periods.find((v) => v.period === 'all');
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-medium">AI 使用统计</h2>
      <div className={panel}>
        <div className="grid grid-cols-[auto_auto_1fr_auto] gap-x-2 gap-y-3 tabular-nums text-right mb-4 items-baseline">
          <span />
          <span className={muted}>操作</span>
          <span className={muted}>Token</span>
          <span className={muted}>预估费用</span>
          {(['today', 'month', 'all'] as const).map((key, i) => {
            const row = data.periods.find((x) => x.period === key);
            return (
              <div key={key} className="contents">
                <span className="whitespace-nowrap">{['今日', '本月', '累计'][i]}</span>
                <span>{row?.operations || 0} 次</span>
                <span className="font-medium">{row ? tokens(row) : '0'}</span>
                <span>{row ? amount(row.cost, row.currency) : '¥0'}</span>
              </div>
            );
          })}
        </div>{' '}
        <p className={muted}>
          累计识别音频 {all?.audio_ms ? (Number(all.audio_ms) / 60000).toFixed(2) + ' 分钟' : '暂无'}
          （成功请求）
        </p>
        <div className="flex justify-between items-center mt-4 pt-2 border-t border-[var(--nota-border)]">
          <span>每日 Token</span>
          <div>
            {[7, 30].map((n) => (
              <button
                key={n}
                className={'ml-3 ' + (days === n ? 'text-[var(--nota-accent)]' : muted)}
                onClick={() => setDays(n)}
              >
                {n} 天
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-end gap-1 h-16 my-2">
          {series.map((v, i) => (
            <div
              key={i}
              title={days - 1 - i + ' 天前 · ' + (v ? tokens(v) : 0) + ' Token'}
              className="flex-1 rounded-sm bg-[var(--nota-accent)]"
              style={{
                opacity: v?.tokens ? 0.75 : 0.15,
                height: Math.max(3, (Number(v?.tokens || 0) / max) * 100) + '%',
              }}
            />
          ))}
        </div>
        <div className={'flex justify-between ' + muted}>
          <span>{days - 1} 天前</span>
          <span>今天</span>
        </div>
        {data.groups.map((g) => (
          <p key={g.kind + g.model} className="mt-3 leading-relaxed text-[var(--nota-text-secondary)]">
            <span className="block font-medium text-[var(--nota-text)]">
              {kinds[g.kind]} · {g.model}
            </span>{' '}
            {g.calls} 次请求 · {tokens(g)} Token · {amount(g.cost, g.currency)}
          </p>
        ))}
        <p className={'mt-3 ' + muted}>
          按北京时间统计发起模型请求的操作，独立于每日额度。费用仅为估算，优惠与实际账单以供应商为准。
        </p>
      </div>
      {data.operations.slice(0, limit).map((o) => (
        <OperationUsage
          key={o.operation}
          uid={uid}
          id={o.operation}
          title={
            new Date(o.started).toLocaleDateString() +
            ' · ' +
            (o.title || '已删除记录') +
            ' · ' +
            tokens(o) +
            ' Token'
          }
        />
      ))}
      {limit < data.operations.length && (
        <button className="text-xs" onClick={() => more(limit + 10)}>
          查看更多
        </button>
      )}
    </section>
  );
}
