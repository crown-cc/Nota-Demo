import { Plan, PushSettings } from './Actions';
import type { Run } from './CalendarView';
import { Choice } from './Choice';
import { Usage } from './Usage';
import {
  Globe,
  UserRound,
  Palette,
  Check,
  Info,
  LogOut,
  Moon,
  RotateCcw,
  Sun,
  Users,
} from 'lucide-react';
import { QuotaState, ThemeMode, UserAccount } from '../types/nota';

interface SettingsViewProps {
  run: Run;
  user: UserAccount;
  accounts: UserAccount[];
  quota: QuotaState;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onUpdateUser: (patch: Partial<Pick<UserAccount, 'name' | 'timezone'>>) => void;
  onSwitchAccount: (userId: string) => void;
  onSignOut: () => void;
}

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Shanghai', label: 'Asia/Shanghai (北京时间 UTC+8)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (东京时间 UTC+9)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (新加坡时间 UTC+8)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (太平洋时间)' },
  { value: 'Europe/London', label: 'Europe/London (伦敦时间)' },
];

export function SettingsView({
  run,
  user,
  accounts,
  quota,
  theme,
  onToggleTheme,
  onUpdateUser,
  onSwitchAccount,
  onSignOut,
}: SettingsViewProps) {
  const remaining = Math.max(0, quota.limit - quota.used - quota.reserved);
  const usedTotal = quota.used + quota.reserved;
  const pct = quota.isUnlimited ? 100 : Math.min(100, Math.round((usedTotal / quota.limit) * 100));

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[var(--nota-bg)]">
      <div className="max-w-[668px] mx-auto px-4 sm:px-6 pt-2 pb-10 space-y-6">
        <h1 className="hidden md:block text-[15px] leading-9 font-semibold">设置与账户</h1>
        <section className="account-card">
          <div className="flex gap-3 items-center">
            <span className="size-12 shrink-0 grid place-items-center rounded-full bg-[var(--nota-surface)] text-xl text-[var(--nota-accent)] font-medium">
              {Array.from(user.name)[0]}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base font-medium">{user.name}</h2>
              <p className="truncate text-xs mt-1 text-[var(--nota-text-secondary)]">{user.email}</p>
            </div>
            <span className="text-xs rounded-md px-2 py-1 bg-[var(--nota-surface)] text-[var(--nota-accent)]">
              {quota.isUnlimited ? 'Pro' : 'Free'}
            </span>
          </div>
          <div className="mt-6 mb-2 flex justify-between text-[13px]">
            <span>今日 AI 额度</span>
            <span>{quota.isUnlimited ? '不限次数' : `剩余 ${remaining} / ${quota.limit} 次`}</span>
          </div>
          <div className="rounded-full bg-[var(--nota-surface)] h-1.5 overflow-hidden">
            <div
              className="bg-[var(--nota-accent)] h-full rounded-full"
              style={{ width: (quota.isUnlimited ? 100 : 100 - pct) + '%' }}
            />
          </div>
          <Plan pro={quota.isUnlimited} run={run} />
        </section>
        <PushSettings uid={user.id} />{' '}
        <section className="preferences">
          <label>
            <UserRound />
            <span>显示名称</span>
            <input
              type="text"
              defaultValue={user.name}
              onBlur={(e) => {
                const name = e.target.value.trim();
                if (name && name !== user.name) onUpdateUser({ name });
                else e.target.value = user.name;
              }}
              className="min-w-0 flex-1 text-right px-1 py-1.5 text-sm rounded-lg border border-[var(--nota-border)] bg-[var(--nota-bg)] text-[var(--nota-text)] focus:outline-none focus:border-[var(--nota-accent)] sm:w-52"
            />
          </label>
          <div>
            <Globe />
            <span>提醒时区</span>
            <Choice
              label="提醒参考时区"
              display={user.timezone.split('/').pop()?.replaceAll('_', ' ')}
              value={user.timezone}
              options={TIMEZONE_OPTIONS}
              onChange={(timezone) => onUpdateUser({ timezone })}
            />
          </div>
          <div>
            <Palette />
            <span>界面主题</span>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border border-[var(--nota-border)] bg-[var(--nota-bg)] text-xs font-medium text-[var(--nota-text)] hover:bg-[var(--nota-surface-hover)] transition-colors whitespace-nowrap"
            >
              {theme === 'light' ? (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span>切换深色模式</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span>切换浅色模式</span>
                </>
              )}
            </button>
          </div>
        </section>
        <Usage uid={user.id} />
        <details className="rounded-xl bg-[var(--nota-surface)] p-4 text-sm">
          <summary className="font-medium">额度规则与方案权益</summary>

          <div className="rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-[var(--nota-text)]">
                  当前方案 · {quota.isUnlimited ? 'Pro' : 'Free 个人版'}
                </div>
                <div className="text-xs text-[var(--nota-text-muted)] mt-0.5">
                  计费日 {quota.bucketDay}（Asia/Shanghai 每日 00:00 自动重置）
                </div>
              </div>
              <div className="text-right whitespace-nowrap shrink-0">
                <div className="text-lg font-mono-tabular font-semibold text-[var(--nota-text)]">
                  {quota.isUnlimited ? '不限次数' : usedTotal + ' / ' + quota.limit}
                </div>
                <div className="text-[11px] text-[var(--nota-text-muted)]">
                  {quota.isUnlimited ? '模拟订阅中' : '今日剩余 ' + remaining + ' 次'}
                </div>
              </div>
            </div>

            <div className="w-full h-2 rounded-full bg-[var(--nota-surface-sub)] overflow-hidden">
              <div
                className="h-full bg-[var(--nota-accent)] transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
              <div className="p-3 rounded-lg bg-[var(--nota-surface-sub)]">
                <div className="text-[var(--nota-text-muted)] mb-0.5">Free 已提交消耗</div>
                <div className="font-mono-tabular font-semibold text-[var(--nota-text)]">
                  {quota.used} 次
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[var(--nota-surface-sub)]">
                <div className="text-[var(--nota-text-muted)] mb-0.5">处理中预占</div>
                <div className="font-mono-tabular font-semibold text-[var(--nota-text)]">
                  {quota.reserved} 次
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[var(--nota-surface-sub)]">
                <div className="text-[var(--nota-text-muted)] mb-0.5">计次规则</div>
                <div className="text-[var(--nota-text)]">澄清续接不重复扣次</div>
              </div>
            </div>

            <p className="text-xs text-[var(--nota-text-muted)] leading-relaxed">
              Free 方案发起 AI 便签整理、助手对话或历史问答计 1
              次额度；查看、编辑、完成待办与接收提醒不计次。若任务未产生有效结果而失败，系统自动释放预占额度。
            </p>
          </div>

          {/* Pro Tier Comparison (Informational Only, No Fake Payment) */}
          <div className="rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[var(--nota-border)]">
              <div>
                <div className="text-sm font-semibold text-[var(--nota-text)]">Nota Pro 权益对比</div>
                <div className="text-xs text-[var(--nota-text-muted)] mt-0.5">
                  适合高频语音记录与深度历史检索用户（仅模拟订阅，不产生费用）
                </div>
              </div>
              <div className="text-base font-mono-tabular font-semibold text-[var(--nota-text)] whitespace-nowrap">
                $6.99 / 月
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 text-xs">
              <div className="space-y-2">
                <div className="font-semibold text-[var(--nota-text)]">Free</div>
                <ul className="space-y-1.5 text-[var(--nota-text-secondary)]">
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[var(--nota-text-muted)]" />
                    <span>每日 10 次 AI 整理与历史问答</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[var(--nota-text-muted)]" />
                    <span>不限次保存原文、编辑待办与站内提醒</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[var(--nota-text-muted)]" />
                    <span>完整 Agent 执行轨迹溯源</span>
                  </li>
                </ul>
              </div>

              <div className="space-y-2">
                <div className="font-semibold text-[var(--nota-text)]">Pro 会员权益</div>
                <ul className="space-y-1.5 text-[var(--nota-text-secondary)]">
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[var(--nota-accent)]" />
                    <span>无限次语音转写、AI 整理与历史问答</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[var(--nota-accent)]" />
                    <span>模拟订阅可随时取消</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[var(--nota-accent)]" />
                    <span>恢复 Free 后保留历史数据</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </details>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--nota-border)] text-xs text-[var(--nota-danger)] hover:bg-[var(--nota-danger-soft)] whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>退出登录</span>
        </button>
      </div>
    </div>
  );
}
