import '@fontsource/fredoka/latin-700.css';
import { useState } from 'react';
import { Eye, EyeOff, Moon, Sun } from 'lucide-react';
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
      <main className="auth-paper">
        <header>
          <div className="wordmark">
            <img src="/nota.svg" width="38" height="38" alt="" />
            Nota<span>.</span>
          </div>
          <AuthTitle register={register} />
        </header>
        <form onSubmit={handleSubmit}>
          <label className="sr-only" htmlFor="email">
            邮箱
          </label>
          <div className="auth-field">
            <input
              required
              id="email"
              type="email"
              autoComplete="email"
              placeholder="邮箱地址"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
            />
          </div>
          <label className="sr-only" htmlFor="password">
            密码
          </label>
          <div className="auth-field">
            <input
              id="password"
              required
              minLength={8}
              type={visible ? 'text' : 'password'}
              autoComplete={register ? 'new-password' : 'current-password'}
              placeholder={register ? '设置密码（至少 8 位）' : '密码'}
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
            {busy ? '请稍候…' : register ? '注册并进入' : '登录'}
          </Button>
        </form>
        <footer>
          <Button tone="plain" onClick={onToggleTheme} aria-label="切换主题">
            {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            {theme === 'light' ? '深色模式' : '浅色模式'}
          </Button>
          <button
            disabled={busy}
            className="auth-switch"
            onClick={() => {
              setRegister(!register);
              setErrorMsg('');
              reveal(false);
            }}
          >
            {register ? '已有账户，去登录' : '注册新账户'}
          </button>
        </footer>
      </main>
    </div>
  );
}

// A small rounded lettering set for the two headings. Retain the text as the accessible name.
const lettering = {
  账: 'M3 16V5Q3 3 5 3H8Q10 3 10 5V16M6.5 7V13Q6.5 19 2 21M8 18l3 3M14 2v19l4-2M20.5 3.5L16.5 8M12 11h10M16 11Q17 17 22 21',
  号: 'M7 3H17Q19 3 19 5V7Q19 9 17 9H7Q5 9 5 7V5Q5 3 7 3ZM2 12.5H22M8 13L6.5 16H18Q19 16 18.5 18L18 20Q17.5 22 13 21',
  登: 'M3 3H10Q8 8 2 11M3 6l2 2M14 2Q16 8 22 11M18 3l-2 2M21 6l-2 2M9 9h6M7 12H17Q18 12 18 13V15Q18 16 17 16H7Q6 16 6 15V13Q6 12 7 12ZM8 18l1 2M16 18l-1 2M3 21H21',
  录: 'M5 3H17Q19 3 19 5V10M6 6.5H19M2 10H22M12 10V19Q12 22 9 21M4 13L7 15M3 20L10 16M20 13L17 15M13 13Q16 18 22 20',
  注: 'M3 3l3 2M2 9l3 2M3 21l3-6M13 2l3 2M9 7h12M15 7v14M10 14h10M8 21h14',
  册: 'M2 21Q5 18 5 11V5Q5 3 7 3H9Q10 3 10 5V19Q10 22 7 21M13 21Q15 17 15 11V5Q15 3 17 3H19Q20 3 20 5V19Q20 22 17 21M2 12H22',
};
function AuthTitle({ register }: { register: boolean }) {
  const title = register ? '账号注册' : '账号登录';
  return (
    <h1>
      <span className="sr-only">{title}</span>
      <svg
        aria-hidden="true"
        width="84"
        height="21"
        viewBox="0 0 96 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {Array.from(title).map((char, index) => (
          <path
            key={char}
            transform={`translate(${index * 24} 0)`}
            d={lettering[char as keyof typeof lettering]}
          />
        ))}
      </svg>
    </h1>
  );
}
