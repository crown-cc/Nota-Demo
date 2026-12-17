import { db } from './store';
export type Settings = {
  text_model: string;
  text_url: string;
  asr_model: string;
  daily_calls: number;
  max_steps: number;
  holidays: string[];
};
export async function settings(): Promise<Settings> {
  const [row] = await db.query('select * from ai_settings where singleton');
  return row;
}
