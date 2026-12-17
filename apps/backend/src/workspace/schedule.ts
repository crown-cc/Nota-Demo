import { randomUUID } from 'node:crypto';
import { EntityManager } from 'typeorm';
import { ConflictException } from '@nestjs/common';
import { z } from 'zod';
import { get, put } from '../database/store';
export const repeat = z.enum(['none', 'daily', 'weekly', 'monthly']);
const title = z.string().trim().min(1),
  time = z.iso.datetime({ offset: true });
export const eventInput = z.object({ title, startAt: time, remindAt: time.optional() });
export async function createEvent(
  m: EntityManager,
  u: string,
  timezone: string,
  input: unknown,
  source = {},
) {
  const { title, startAt, remindAt } = eventInput.parse(input);
  const id = randomUUID(),
    createdAt = new Date().toISOString();
  await put(m, u, 'calendar', {
    ...source,
    id,
    title,
    startAt,
    createdAt,
    userId: u,
    status: 'scheduled',
  });
  if (remindAt)
    await put(m, u, 'reminders', {
      ...source,
      id: randomUUID(),
      title,
      remindAt,
      createdAt,
      userId: u,
      status: 'upcoming',
      eventId: id,
      timezone,
    });
  return id;
}
export async function changeEvent(m: EntityManager, u: string, id: string, input: unknown) {
  const row = await get(m, u, 'calendar', id);
  const patch = z
    .object({ title, startAt: time, status: z.literal('cancelled') })
    .partial()
    .parse(input);
  if (patch.startAt === undefined) delete patch.startAt;
  if (row.status !== 'scheduled') throw new ConflictException();
  const delta = patch.startAt ? Date.parse(patch.startAt) - Date.parse(row.startAt) : 0;
  for (const { d } of await m.query(
    "select d from items where u=$1 and k='reminders' and d->>'eventId'=$2 and d->>'status'='upcoming'",
    [u, id],
  )) {
    if (patch.status) d.status = 'cancelled';
    if (patch.title && d.title === row.title) d.title = patch.title;
    delete d.anchor;
    d.remindAt = new Date(Date.parse(d.remindAt) + delta).toISOString();
    await put(m, u, 'reminders', d);
  }
  await put(m, u, 'calendar', { ...row, ...patch });
  return true;
}
export async function updateAlarm(m: EntityManager, u: string, row: any, input: unknown) {
  if (row.status === 'triggered') throw new ConflictException();
  const patch = z
    .object({ title, remindAt: time, status: z.enum(['cancelled', 'upcoming']), repeat })
    .partial()
    .parse(input);
  if (patch.remindAt === undefined) delete patch.remindAt;
  if (patch.repeat === undefined) delete patch.repeat;
  if (
    row.eventId &&
    patch.status === 'upcoming' &&
    (await get(m, u, 'calendar', row.eventId)).status !== 'scheduled'
  )
    throw new ConflictException();
  if (
    (patch.remindAt && patch.remindAt !== row.remindAt) ||
    (patch.repeat && patch.repeat !== row.repeat)
  )
    delete row.anchor;
  await put(m, u, 'reminders', { ...row, ...patch });
  return true;
}
