import { useState } from 'react';
import { ArrowRight, AudioLines, Eye, EyeOff, Mail, Lock, Moon, Sun } from 'lucide-react';
import { Button } from './UI';
import { request } from '../services/api';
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
  const [visible, reveal] = useState(false),
    [busy, setBusy] = useState(false);
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await request('login', { email: emailInput, password: passwordInput, register });
      onSelectAccount('');
    } catch {
      setBusy(false);
      setErrorMsg('请检查邮箱、密码或注册状态');
    }
  }

  return (
    <div className="auth-scene">
      <header>
        <div className="wordmark">
          <AudioLines />
          Nota
        </div>
        <Button tone="quiet" onClick={onToggleTheme} aria-label="切换主题">
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
        </Button>
      </header>
      <main className="auth-paper">
        <div className="auth-wave" aria-hidden="true">
          {[4, 8, 5, 12, 24, 14, 36, 26, 10, 18, 8, 4, 9, 16, 30, 17, 10, 6, 3].map((height, i) => (
            <i key={i} style={{ height, animationDelay: i * 38 + 'ms' }} />
          ))}
        </div>
        <h1>{register ? '创建 Nota 账户' : '登录 Nota'}</h1>
        <p>记下此刻的想法，跟进接下来的行动。</p>
        <form onSubmit={handleSubmit}>
          <label htmlFor="email">邮箱</label>
          <div className="auth-field">
            <Mail />
            <input
              required
              id="email"
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
            />
          </div>
          <label htmlFor="password">密码</label>
          <div className="auth-field">
            <Lock />
            <input
              id="password"
              required
              minLength={8}
              type={visible ? 'text' : 'password'}
              autoComplete={register ? 'new-password' : 'current-password'}
              placeholder="至少 8 位"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
            />
            <button
              type="button"
              aria-label={visible ? '隐藏密码' : '显示密码'}
              onClick={() => reveal(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {errorMsg && <p role="alert">{errorMsg}</p>}
          <Button type="submit" disabled={busy}>
            {busy ? '请稍候…' : register ? '注册并进入' : '进入工作台'}
            <ArrowRight size={17} />
          </Button>
        </form>
        <button
          className="auth-switch"
          onClick={() => {
            setRegister(!register);
            setErrorMsg('');
            reveal(false);
          }}
        >
          {register ? '已有账户，去登录' : '注册新账户'}
        </button>
      </main>
    </div>
  );
}
