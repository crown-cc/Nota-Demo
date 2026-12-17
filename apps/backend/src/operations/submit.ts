import { EntityManager } from 'typeorm';
import { captureSchema } from 'shared';
import { reserve, finish } from './quota';
import { ConflictException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { put, get, hash } from '../database/store';
import type { UserAccount } from 'shared';
const uuid = z.string().uuid(),
  str = z.string().trim().min(1);
const now = () => new Date().toISOString();
export async function submit(
  m: EntityManager,
  user: UserAccount,
  action: string,
  args: any[],
  key: string,
) {
  const u = user.id,
    createdAt = now();
  const [id, value] = args;
  const k = action === 'ask' ? 'queryHistory' : 'notes';
  const fresh = ['create', 'ask'].includes(action);
  const item = fresh ? randomUUID() : uuid.parse(id);
  const digest = hash(JSON.stringify([action, args]));
  uuid.parse(key);
  const [receipt] = await m.query('select * from requests where u=$1 and key=$2', [u, key]);
  if (receipt) {
    if (receipt.digest !== digest) throw new ConflictException();
    return receipt.item;
  }
  await m.query('insert into requests values($1,$2,$3,$4)', [u, key, digest, item]);
  const [old] = await m.query('select * from jobs where u=$1 and key=$2', [u, key]);
  if (old) {
    if (old.hash !== digest) throw new ConflictException();
    return old.item;
  }
  let d: any = fresh ? { id: item, userId: u, createdAt } : await get(m, u, k, item);
  let [j] = await m.query('select * from jobs where u=$1 and id=$2 for update', [u, d.lastOperationId]);
  if (action === 'stop') {
    if (!['queued', 'running', 'waiting'].includes(j.state)) throw new ConflictException();
    d.status = j.ctx.effect ? 'partial' : 'failed';
    await finish(m, j, d.status);
    await put(m, u, k, d);
    return item;
  }
  if (action === 'reply') {
    if (j.state !== 'waiting') throw new ConflictException();
    j.ctx.reply = str.parse(value);
    const reply = j.ctx.results.find((x) => x.id === d.clarification.id);
    if (reply) reply.result = j.ctx.reply;
    const step = d.agentTrace.find((x) => x.id === d.clarification.id);
    if (step) {
      step.status = 'completed';
      step.resultSummary = j.ctx.reply;
    }
    delete d.clarification;
  } else {
    if (j && ['queued', 'running', 'waiting'].includes(j.state)) throw new ConflictException();
    if (action === 'ask')
      Object.assign(d, { question: str.parse(id), answer: '', citations: [], searchSteps: [] });
    if (action === 'create') {
      if (id.assistant === true) d.assistant = true;
      if (id.parentId) {
        const parent = await get(m, u, 'notes', uuid.parse(id.parentId));
        d.parentId = parent.id;
      }
      const { source, audio } = captureSchema.parse(id);
      if (audio) {
        const [[file]] = await m.query(
          "update audio_files set note=$3,status='saved' where u=$1 and id=$2 and note is null and status='uploaded' returning *",
          [u, audio.id, item],
        );
        if (!file) throw new ConflictException();
        audio.durationSec = Number(file.duration_ms) / 1000;
        audio.mimeType = file.mime;
      }
      Object.assign(d, {
        source,
        audio: audio && { ...audio, objectUrl: '/api/audio/' + audio.id },
        rawText: str.parse(id.rawText),
        title: id.rawText.slice(0, 50),
        recordedAt: createdAt,
        transcript: audio ? '' : id.rawText,
        keyPoints: [],
        tags: [],
        suggestions: [],
        archived: false,
      });
    }
    if (value) d.editedTranscript = str.parse(value);
    if (
      !j ||
      (d.editedTranscript && d.editedTranscript !== j.ctx.input) ||
      !['failed', 'partial', 'blocked'].includes(j.state) ||
      (value && value !== j.ctx.input)
    ) {
      [j] = await m.query('insert into jobs(u,key,hash,k,item) values($1,$2,$3,$4,$5) returning *', [
        u,
        key,
        digest,
        k,
        item,
      ]);
      d.agentTrace = [];
      if (action === 'retry' && d.summary) {
        j.ctx.reorganize = true;
        delete d.answer;
        delete d.citations;
      }
      j.ctx.assistant = d.assistant;
      if (d.parentId) {
        let parent = d.parentId;
        const history = [];
        while (parent && history.length < 5) {
          const [row] = await m.query("select d from items where u=$1 and k='notes' and id=$2", [
            u,
            parent,
          ]);
          if (!row) break;
          history.unshift({
            input: row.d.editedTranscript || row.d.transcript,
            summary: row.d.summary,
            actions: row.d.agentTrace?.map((x) => x.resultSummary),
          });
          parent = row.d.parentId;
        }
        j.ctx.history = history;
      }
    } else if (j.ctx.round >= (await m.query('select max_steps from ai_settings'))[0].max_steps)
      j.ctx.round = 0;
  }
  d.lastOperationId = j.id;
  d.updatedAt = createdAt;
  delete d.errorMessage;
  const ok = await reserve(m, j, user.plan === 'pro');
  d.status = action === 'ask' ? (ok ? 'searching' : 'error') : ok ? 'queued' : 'failed';
  if (!ok) d.errorMessage = '额度已用完，原始内容已保存';
  await put(m, u, k, d);
  return item;
}
