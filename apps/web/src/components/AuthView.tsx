import React, { useState } from 'react';
import { ArrowRight, AudioLines, Lock, Mail, Moon, ShieldCheck, Sun } from 'lucide-react';
import { ThemeMode, UserAccount } from '../types/nota';

interface AuthViewProps {
  accounts: UserAccount[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSelectAccount: (userId: string) => void;
}

export function AuthView({ accounts, theme, onToggleTheme, onSelectAccount }: AuthViewProps) {
  const [register, setRegister] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  async function handleSubmit(e) {
    e.preventDefault();
    try {
      await request('login', { email: emailInput, password: passwordInput, register });
      onSelectAccount('');
    } catch {
      setErrorMsg('请检查邮箱、密码或注册状态');
    }
  }

  return (
    <div className="min-h-screen bg-[var(--nota-bg)] text-[var(--nota-text)] flex flex-col justify-between px-6 py-8">
      <header className="max-w-4xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[var(--nota-accent)] text-[var(--nota-accent-fg)] flex items-center justify-center">
            <AudioLines className="w-4 h-4" />
          </div>
          <span className="text-lg font-semibold tracking-tight">Nota</span>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--nota-border)] bg-[var(--nota-surface)] text-xs font-medium text-[var(--nota-text-secondary)] hover:bg-[var(--nota-surface-hover)] transition-colors whitespace-nowrap shrink-0"
          aria-label="切换主题"
        >
          {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
          <span>{theme === 'light' ? '深色模式' : '浅色模式'}</span>
        </button>
      </header>

      <main className="max-w-md w-full mx-auto my-10">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--nota-text)] mb-2">
            登录 Nota 工作台
          </h1>
          <p className="text-sm text-[var(--nota-text-secondary)] leading-relaxed">
            记录想法，跟进每一个行动。
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-5 rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-[var(--nota-text-secondary)] mb-1.5">
              账户邮箱
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--nota-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[var(--nota-border)] bg-[var(--nota-bg)] text-[var(--nota-text)] focus:outline-none focus:border-[var(--nota-accent)]"
                placeholder="name@nota.app"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--nota-text-secondary)] mb-1.5">
              密码（至少 8 位）
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--nota-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[var(--nota-border)] bg-[var(--nota-bg)] text-[var(--nota-text)] focus:outline-none focus:border-[var(--nota-accent)]"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="text-xs text-[var(--nota-danger)] bg-[var(--nota-danger-soft)] px-3 py-2 rounded-lg">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-lg bg-[var(--nota-accent)] hover:bg-[var(--nota-accent-hover)] text-[var(--nota-accent-fg)] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            {register ? '注册并进入' : '进入工作台'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </main>

      <footer className="max-w-4xl w-full mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--nota-text-muted)]">
        <div className="inline-flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5" />
          <button onClick={() => setRegister(!register)}>
            {register ? '已有账户，去登录' : '注册新账户'}
          </button>
        </div>
        <span>Nota 语音便签与行动助手</span>
      </footer>
    </div>
  );
}
import { request } from '../services/api';
