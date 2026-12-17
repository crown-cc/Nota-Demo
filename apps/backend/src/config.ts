import { config } from 'dotenv';
import { resolve } from 'node:path';
export const backendDir = resolve(__dirname, '..');
config({ path: resolve(backendDir, '.env'), quiet: true });
export const audioRoot =
  process.env.NODE_ENV === 'production' ? '/audio' : resolve(backendDir, '../../audio');
export const credentials = {
  get deepseek() {
    return process.env.DEEPSEEK_API_KEY;
  },
  get bailian() {
    return process.env.BAILIAN_API_KEY;
  },
  get bailianURL() {
    return process.env.BAILIAN_BASE_URL;
  },
};
