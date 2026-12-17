import { useRef, useId } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export function Choice<T extends string>({
  label,
  display,
  icon,
  value,
  options,
  onChange,
}: {
  label: string;
  display?: string;
  icon?: React.ReactNode;
  value: T;
  options: readonly { label: string; value: T }[];
  onChange: (value: T) => void;
}) {
  const id = useId(),
    trigger = useRef<HTMLButtonElement>(null);
  return (
    <div
      className="min-w-0 max-w-full"
      onKeyDown={(e) => {
        const panel = document.getElementById(id)!;
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        const items = Array.from(panel.querySelectorAll('button'));
        if (!panel.matches(':popover-open')) {
          panel.showPopover();
          return;
        }
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        items[
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? items.length - 1
              : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
        ]?.focus();
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={label + ' ' + (options.find((o) => o.value === value)?.label ?? value)}
        popoverTarget={id}
        className="choice-trigger inline-flex max-w-full items-center justify-between gap-2 rounded-lg bg-[var(--nota-surface-sub)] hover:bg-[var(--nota-surface-hover)] px-3 py-2 text-[13px] whitespace-nowrap"
      >
        {icon || (
          <>
            <span className="truncate">
              {display ?? options.find((o) => o.value === value)?.label ?? value}
            </span>
            <ChevronDown size={14} />
          </>
        )}
      </button>
      <div
        id={id}
        popover="auto"
        aria-label={label}
        role="group"
        className="choice-panel fixed inset-auto m-0 w-max max-w-[94vw] overflow-y-auto rounded-xl border border-[var(--nota-border)] bg-[var(--nota-surface)] text-[var(--nota-text)] shadow-lg p-1"
        onToggle={(e) => {
          if (e.newState !== 'open') return;
          const el = e.currentTarget,
            r = trigger.current!.getBoundingClientRect();
          const below = innerHeight - r.bottom,
            up = below < Math.min(300, el.scrollHeight) && r.top > below;
          el.style.maxHeight = Math.min(320, (up ? r.top : below) - 12) + 'px';
          el.style.left =
            Math.max(8, Math.min(innerWidth - el.offsetWidth - 8, r.right - el.offsetWidth)) + 'px';
          el.style.top = (up ? r.top - el.offsetHeight - 4 : r.bottom + 4) + 'px';
          el.querySelector<HTMLButtonElement>('button[aria-pressed=true]')?.focus();
        }}
      >
        {options.map((o) => (
          <button
            type="button"
            key={o.value}
            aria-pressed={value === o.value}
            className="w-full flex items-center justify-between gap-4 px-3 py-2 text-[13px] rounded-lg hover:bg-[var(--nota-surface-hover)] focus:bg-[var(--nota-surface-hover)] aria-pressed:text-[var(--nota-accent)]"
            onClick={() => {
              document.getElementById(id)?.hidePopover();
              trigger.current?.focus();
              onChange(o.value);
            }}
          >
            <span className="truncate">{o.label}</span>
            {value === o.value && <Check size={15} />}
          </button>
        ))}
      </div>
    </div>
  );
}
