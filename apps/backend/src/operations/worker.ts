import { randomUUID } from 'node:crypto';
import { settings } from '../database/settings';
import { measured, recoverUsage } from '../usage/record';
import { storage } from '../media/storage';
import { db } from '../database/store';
import { finish } from '../operations/quota';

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
    const cfg = await settings(),
      run = randomUUID();
    const query = job.k === 'queryHistory';
    while (true) {
      const next = await checkpoint<{
        again?: boolean;
        audio?: string;

        ctx?: Record<string, unknown>;
        tz?: string;
      }>(job, async (j, d, m) => {
        const c = j.ctx;
        const timestamp = new Date().toISOString();
        if (d.audio && !d.transcript && !d.editedTranscript) {
          d.status = 'transcribing';
          return { audio: d.audio.id };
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
          if ((c.round || 0) >= cfg.max_steps) throw Error('budget');
          return { ctx: c, tz: j.tz };
        }
        return executeTool(m, j, d, call);
      });
      if (!next) break;
      if (next.again) continue;
      if (next.audio) {
        await transcribe(job, next.audio, run);
        continue;
      }
      const response = await measured(
        job,
        {
          run,
          model: cfg.text_model,
          provider: new URL(cfg.text_url).hostname === 'api.deepseek.com' ? 'deepseek' : 'compatible',
          kind: query ? 'history' : next.ctx.reply ? 'clarification' : 'agent',
          step: Number(next.ctx.round || 0) + 1,
        },
        (receipt) => infer(next.ctx, query, next.tz, receipt, cfg),
      );
      await checkpoint(job, (j) => {
        const c = j.ctx;

        c.round = (c.round || 0) + 1;
        // A calendar mutation already moves or cancels its linked alarms.
        const relations = new Map(
          c.results
            .filter((r) => r.name === 'find_items')
            .flatMap((r) => r.result.map((x) => [x.id, x.event])),
        );
        const changed = new Set(
          response.calls.filter((r) => r.name === 'change_item').map((r) => r.input.id),
        );
        c.pending = response.calls.filter(
          (r) => r.name !== 'change_item' || !changed.has(relations.get(r.input.id)),
        );
        if (!response.calls.length) {
          if (!c.summary || query) throw Error('incomplete');
          c.done = true;
        }
      });
    }
  } catch (e) {
    console.error(JSON.stringify({ job: job.id, error: e.name, status: e.statusCode, code: e.code }));
    await checkpoint(job, async (j, d, m) => {
      if (
        j.tries < 1 &&
        ![400, 401, 403, 404, 413].includes(e.statusCode) &&
        !['ASR configuration', 'global budget'].includes(e.message)
      ) {
        await m.query(
          "update jobs set state='queued',tries=tries+1,lease=now()+interval '4 seconds' where id=$1",
          [j.id],
        );
        return;
      }
      if (d.audio && !d.transcript)
        await m.query("update audio_files set status='failed' where u=$1 and note=$2", [job.u, d.id]);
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
  const maintain = async () => {
    try {
      await recoverUsage();
      await storage.cleanup();
    } catch {
      console.error('maintenance failed');
    }
  };
  void maintain();
  setInterval(maintain, 60000).unref();
  loop(work);
  loop(due);
}
