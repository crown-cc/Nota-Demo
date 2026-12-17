import { generateVAPIDKeys, sendNotification } from 'web-push';
import { db } from '../database/store';
import { z } from 'zod';
async function keys() {
  const [row] = await db.query('select keys from push_keys');
  if (row) return row.keys;
  await db.query('insert into push_keys values(true,$1) on conflict do nothing', [generateVAPIDKeys()]);
  return (await db.query('select keys from push_keys'))[0].keys;
}
export async function pushKey() {
  return (await keys()).publicKey;
}
export async function subscribe(token: string, data: unknown) {
  if (data === null) {
    await db.query('delete from push_devices where token=$1', [token]);
    return true;
  }
  const subscription = z
    .object({
      endpoint: z.url().refine((s) => {
        const url = new URL(s);
        return (
          url.protocol === 'https:' &&
          !url.port &&
          !url.username &&
          !url.password &&
          /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([\w-]+\.)?push\.apple\.com|[\w-]+\.notify\.windows\.com)$/.test(
            url.hostname,
          )
        );
      }),
      keys: z.object({ auth: z.base64url(), p256dh: z.base64url() }),
    })
    .parse(data);
  await db.query(
    'insert into push_devices values($1,$2,$3) on conflict(endpoint) do update set token=$2,subscription=$3',
    [subscription.endpoint, token, subscription],
  );
  return true;
}
export async function notify(u: string, id: string, title: string) {
  const devices = await db.query(
    'select subscription from push_devices join sessions using(token) where u=$1 and expires>now()',
    [u],
  );
  if (!devices.length) return;
  const vapidDetails = {
    subject: process.env.VAPID_SUBJECT || 'mailto:admin@example.org',
    ...(await keys()),
  };
  await Promise.all(
    devices.map(async ({ subscription }) => {
      try {
        await sendNotification(subscription, JSON.stringify({ id, title: title.slice(0, 150) }), {
          vapidDetails,
          TTL: 3600,
          timeout: 8000,
        });
      } catch (e) {
        if ([404, 410].includes(e.statusCode))
          await db.query('delete from push_devices where endpoint=$1', [subscription.endpoint]);
        else console.warn('Web Push failed', e.statusCode);
      }
    }),
  );
}
