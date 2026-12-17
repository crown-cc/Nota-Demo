import { Usage } from './Usage';
import { Check, Info, LogOut, Moon, RotateCcw, Shield, Sun, Users } from 'lucide-react';
import { QuotaState, ThemeMode, UserAccount } from '../types/nota';

interface SettingsViewProps {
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
      <div className="max-w-3xl mx-auto px-5 md:px-8 py-6 pb-24 md:pb-12 space-y-8">
        <div>
          <h1 className="hidden md:block text-xl font-semibold tracking-tight text-[var(--nota-text)]">
            设置与账户
          </h1>
          <p className="text-xs text-[var(--nota-text-muted)] mt-0.5">管理资料、时区、主题与每日额度</p>
        </div>

        {/* Profile & Preferences */}
        <section className="space-y-3">
          <h2 className="text-xs font-semibold text-[var(--nota-text-muted)] tracking-wide">
            个人资料与偏好
          </h2>
          <div className="rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] divide-y divide-[var(--nota-border)]">
            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-[var(--nota-text)]">显示名称</div>
                <div className="text-xs text-[var(--nota-text-muted)]">
                  {user.email} · {user.role}
                </div>
              </div>
              <input
                type="text"
                defaultValue={user.name}
                onBlur={(e) => onUpdateUser({ name: e.target.value })}
                className="px-3 py-1.5 text-sm rounded-lg border border-[var(--nota-border)] bg-[var(--nota-bg)] text-[var(--nota-text)] focus:outline-none focus:border-[var(--nota-accent)] sm:w-52"
              />
            </div>

            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-[var(--nota-text)]">提醒参考时区</div>
                <div className="text-xs text-[var(--nota-text-muted)]">
                  用于解析「明天下午三点」等日程提醒；Free 额度日界线统一固定为 Asia/Shanghai
                </div>
              </div>
              <select
                value={user.timezone}
                onChange={(e) => onUpdateUser({ timezone: e.target.value })}
                className="px-3 py-1.5 text-xs rounded-lg border border-[var(--nota-border)] bg-[var(--nota-bg)] text-[var(--nota-text)] focus:outline-none focus:border-[var(--nota-accent)]"
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-[var(--nota-text)]">界面主题</div>
                <div className="text-xs text-[var(--nota-text-muted)]">
                  支持暖白纸感浅色与低眩光深色模式
                </div>
              </div>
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
          </div>
        </section>

        {/* Quota Ledger & Plan */}
        <section className="space-y-3">
          <h2 className="text-xs font-semibold text-[var(--nota-text-muted)] tracking-wide">
            每日 AI 额度与权益说明
          </h2>
          <div className="rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-[var(--nota-text)]">
                  当前方案：Free 个人版
                </div>
                <div className="text-xs text-[var(--nota-text-muted)] mt-0.5">
                  计费日 {quota.bucketDay}（Asia/Shanghai 每日 00:00 自动重置）
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-mono-tabular font-semibold text-[var(--nota-text)]">
                  {usedTotal} / {quota.limit}
                </div>
                <div className="text-[11px] text-[var(--nota-text-muted)]">今日剩余 {remaining} 次</div>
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
                <div className="text-[var(--nota-text-muted)] mb-0.5">已提交消耗</div>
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
              说明：发起 AI 便签整理或历史问答计 1
              次额度；查看、编辑、完成待办与接收提醒不计次。若任务未产生有效结果而失败，系统自动释放预占额度。
            </p>
          </div>

          {/* Pro Tier Comparison (Informational Only, No Fake Payment) */}
          <div className="rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[var(--nota-border)]">
              <div>
                <div className="text-sm font-semibold text-[var(--nota-text)]">Nota Pro 权益对比</div>
                <div className="text-xs text-[var(--nota-text-muted)] mt-0.5">
                  适合高频语音记录与深度历史检索用户（当前版本仅展示权益规划，未开通在线支付）
                </div>
              </div>
              <div className="text-base font-mono-tabular font-semibold text-[var(--nota-text)] whitespace-nowrap">
                $6.99 / 月
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 text-xs">
              <div className="space-y-2">
                <div className="font-semibold text-[var(--nota-text)]">Free（当前使用）</div>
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
                    <span>优先队列与超长会议录音分段摘要</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[var(--nota-accent)]" />
                    <span>预留硬件设备联动与外部日历同步</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>
        <Usage uid={user.id} />

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--nota-border)] text-xs text-[var(--nota-danger)] hover:bg-[var(--nota-danger-soft)] whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>退出登录页</span>
        </button>

        <div className="flex items-center gap-1.5 text-[11px] text-[var(--nota-text-muted)]">
          <Shield className="w-3.5 h-3.5" />
          <span>硬件设备绑定与外部日历集成将在后续版本开放</span>
        </div>
      </div>
    </div>
  );
}
