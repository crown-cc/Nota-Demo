import { submit } from '../operations/submit';
import { ConflictException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { db, lock, put, get, hash } from '../database/store';
import type { UserAccount } from 'shared';
const uuid = z.string().uuid(),
  str = z.string().trim().min(1),
  date = z.iso.datetime({ offset: true });
const now = () => new Date().toISOString();
export function command(user: UserAccount, action: string, args: any[], key: string) {
  return db.transaction(async (m) => {
    const u = user.id;
    await lock(m, u);
    const [id, value] = args;
    const createdAt = now();
    if (!Array.isArray(args)) throw new ConflictException();
    if (action === 'updateUserSettings') {
      const profile = z.object({ name: str.optional(), timezone: str.optional() }).parse(id);
      new Intl.DateTimeFormat('zh', { timeZone: profile.timezone });
      await m.query('update accounts set profile=profile||$2::jsonb where id=$1', [u, profile]);
      return true;
    }
    if (action === 'createManualTodo' || action === 'createReminder') {
      const todo = action === 'createManualTodo';
      await put(m, u, todo ? 'todos' : 'reminders', {
        id: randomUUID(),
        title: str.parse(id),
        createdAt,
        userId: u,
        timezone: user.timezone,
        ...(todo
          ? { status: 'pending', dueAt: value ? date.parse(value) : undefined }
          : { status: 'upcoming', remindAt: date.parse(value) }),
      });
      return true;
    }
    if (action === 'markAllNotificationsRead') {
      for (const { d } of await m.query(
        "select d from items where u=$1 and k='notifications' and not d ? 'readAt'",
        [u],
      ))
        await put(m, u, 'notifications', { ...d, readAt: createdAt });
      return true;
    }
    if (['create', 'ask', 'retry', 'reply', 'stop'].includes(action)) {
      return submit(m, user, action, args, key);
    }
    const k = action.includes('Todo')
      ? 'todos'
      : action.includes('Reminder')
        ? 'reminders'
        : action.includes('Notification')
          ? 'notifications'
          : 'notes';
    const d = await get(m, u, k, uuid.parse(id));
    switch (action) {
      case 'deleteTodo':
      case 'deleteNote':
        if (['processing', 'queued', 'waiting_input', 'transcribing'].includes(d.status))
          throw new ConflictException();
        if (d.audio)
          await m.query("update audio_files set status='deleted' where u=$1 and note=$2", [u, id]);
        await m.query('delete from items where u=$1 and k=$2 and id=$3', [u, k, id]);
        return true;
      case 'acceptSuggestion':
      case 'dismissSuggestion': {
        const suggestion = d.suggestions.find((s) => s.id === value);
        if (!suggestion || suggestion.status !== 'pending') throw new ConflictException();
        suggestion.status = action === 'acceptSuggestion' ? 'accepted' : 'dismissed';
        if (suggestion.status === 'accepted')
          await put(m, u, 'todos', {
            id: randomUUID(),
            userId: u,
            createdAt,
            status: 'pending',
            title: suggestion.title,
            sourceActionId: suggestion.id,
            sourceNoteId: d.id,
            sourceNoteTitle: d.title,
            aiGenerated: true,
          });
        break;
      }
      case 'editNote':
        if (['queued', 'processing', 'waiting_input', 'transcribing'].includes(d.status))
          throw new ConflictException();
        d.editedTranscript = str.parse(value);
        d.updatedAt = createdAt;
        break;
      case 'toggleArchiveNote':
        d.archived = !d.archived;
        break;
      case 'toggleTodo':
        d.status = d.status === 'pending' ? 'completed' : 'pending';
        d.completedAt = d.status === 'completed' ? createdAt : null;
        break;
      case 'updateTodo':
        Object.assign(
          d,
          z
            .object({ title: str, dueAt: date.nullable(), status: z.enum(['pending', 'completed']) })
            .partial()
            .parse(value),
        );
        break;
      case 'updateReminder':
        if (d.status === 'triggered') throw new ConflictException();
        Object.assign(
          d,
          z
            .object({ title: str, remindAt: date, status: z.enum(['cancelled', 'upcoming']) })
            .partial()
            .parse(value),
        );
        break;
      case 'markNotificationRead':
        d.readAt = createdAt;
        break;
      default:
        throw new ConflictException();
    }
    await put(m, u, k, d);
    return true;
  });
}
