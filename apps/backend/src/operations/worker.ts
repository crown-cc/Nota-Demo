import { db } from '../database/store';
import { budget, finish } from '../operations/quota';

import { due } from '../workspace/reminders';
import { infer } from '../agent/model';
import { executeTool } from '../agent/tools';
import { transcribe } from '../media/audio';
import { claim, renew, checkpoint } from './lease';
export async function work() {
  const job = await claim();
  if (!job) return false;
  const beat = renew(job);
  try {
    const query = job.k === 'queryHistory';
    while (true) {
      const next = await checkpoint<{
        again?: boolean;
        audio?: string;
        parts?: Record<string, string>;
        ctx?: Record<string, unknown>;
        tz?: string;
      }>(job, async (j, d, m) => {
        const c = j.ctx;
        const timestamp = new Date().toISOString();
        if (d.audio && !d.transcript && !d.editedTranscript) {
          d.status = 'transcribing';
          return { audio: j.u + '/' + d.audio.id, parts: c.parts || {} };
        }
        d.status = query ? 'searching' : 'processing';
        c.now ??= timestamp;
        c.input ??= d.question || d.editedTranscript || d.transcript || d.rawText;
        c.results ??= [];
        const call = c.pending?.shift();
        if (!call) {
          if (c.done) {
            d.status = query ? (d.citations.length ? 'completed' : 'no_result') : 'succeeded';
            await finish(m, j, 'completed');
            return;
          }
          if ((c.round || 0) >= Number(process.env.MAX_STEPS || 8)) throw Error('budget');
          return { ctx: c, tz: j.tz };
        }
        return executeTool(m, j, d, call);
      });
      if (!next) break;
      if (next.again) continue;
      if (next.audio) {
        const text = await transcribe(
          next.audio,
          next.parts,
          async (part, segment) =>
            !!(await checkpoint(job, (j) => {
              j.ctx.parts ??= {};
              j.ctx.parts[part] = segment;
              return true;
            })),
        );
        await checkpoint(job, (j, d) => {
          d.transcript = text;
          delete j.ctx.parts;
        });
        continue;
      }
      await budget();
      const response = await infer(next.ctx, query, next.tz);
      await checkpoint(job, (j) => {
        const c = j.ctx;
        c.metrics ??= [];
        c.metrics.push({ ms: response.ms, tokens: response.tokens });
        c.round = (c.round || 0) + 1;
        c.pending = response.calls;
        if (!response.calls.length) {
          if (!c.summary || query) throw Error('incomplete');
          c.done = true;
        }
      });
    }
  } catch (e) {
    console.error(JSON.stringify({ job: job.id, error: e.name, status: e.statusCode, code: e.code }));
    await checkpoint(job, async (j, d, m) => {
      if (j.tries < 1) {
        await m.query(
          "update jobs set state='queued',tries=tries+1,lease=now()+interval '4 seconds' where id=$1",
          [j.id],
        );
        return;
      }
      const state = j.ctx.effect ? 'partial' : 'failed';
      d.status = d.question ? 'error' : state;
      d.errorMessage =
        d.audio && !d.transcript
          ? '语音识别失败，音频已保留，可重试或手动补录'
          : '处理未完成，原文已保存';
      await finish(m, j, state);
    });
  } finally {
    clearInterval(beat);
  }
  return true;
}
export function worker() {
  const loop = async (fn: Function) => {
    try {
      await fn();
    } catch (e) {
      console.error(e.name);
    } finally {
      setTimeout(() => loop(fn), 1200);
    }
  };
  loop(work);
  loop(due);
}
