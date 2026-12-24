import clsx from 'clsx';
import { Loader2, AlertTriangle, Info, CheckCircle2, XCircle } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function Card({ className, children, pad = true, ...rest }: { className?: string; children: ReactNode; pad?: boolean } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx('card', pad && 'card-pad', className)} {...rest}>{children}</div>;
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md' | 'lg'; loading?: boolean; icon?: ReactNode; to?: string };
const btnBase = 'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-[background,color,box-shadow,transform] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 select-none whitespace-nowrap';
const btnVariant = {
  primary: 'bg-[#81b64c] text-white keep-white font-bold hover:bg-[#a3d160] shadow-[0_4px_0_0_#45753c] active:translate-y-[3px] active:shadow-[0_1px_0_0_#45753c]',
  secondary: 'bg-ink-700 text-ink-100 hover:bg-ink-600 shadow-[0_3px_0_0_rgb(var(--ink-950))] active:translate-y-[2px] active:shadow-[0_1px_0_0_rgb(var(--ink-950))]',
  ghost: 'text-ink-200 hover:bg-ink-800 hover:text-white',
  danger: 'bg-red-500/10 text-red-300 border border-red-500/30 hover:bg-red-500/20',
};
const btnSize = { sm: 'h-8 px-3 text-xs', md: 'h-10 px-4 text-sm', lg: 'h-12 px-6 text-[15px]' };

export function Button({ variant = 'primary', size = 'md', loading, icon, className, children, to, ...rest }: BtnProps) {
  const cls = clsx(btnBase, btnVariant[variant], btnSize[size], className);
  const content = <>{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}{children}</>;
  if (to) return <Link to={to} className={cls}>{content}</Link>;
  return <button className={cls} disabled={loading || rest.disabled} {...rest}>{content}</button>;
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'green' | 'yellow' | 'red' | 'blue'; className?: string }) {
  const tones = {
    neutral: 'bg-ink-800 text-ink-200 border-ink-600',
    green: 'bg-jade-500/10 text-jade-300 border-jade-500/30',
    yellow: 'bg-yellow-500/10 text-yellow-300 border-yellow-500/30',
    red: 'bg-red-500/10 text-red-300 border-red-500/30',
    blue: 'bg-sky-500/10 text-sky-300 border-sky-500/30',
  };
  return <span className={clsx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium', tones[tone], className)}>{children}</span>;
}

export function Progress({ value, className, tone = 'green' }: { value: number; className?: string; tone?: 'green' | 'yellow' }) {
  return (
    <div className={clsx('h-1.5 w-full overflow-hidden rounded-full bg-ink-700', className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className={clsx('h-full rounded-full transition-[width] duration-700 ease-out', tone === 'green' ? 'bg-gradient-to-r from-jade-600 to-jade-400' : 'bg-yellow-400')} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Ring({ value, size = 64, stroke = 6, children }: { value: number; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#1c2426" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#4ade80" strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, value / 100))} style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-sm font-semibold">{children}</div>
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return <div className="flex items-center gap-2 text-sm text-ink-300"><Loader2 className="h-4 w-4 animate-spin text-jade-400" />{label}</div>;
}

export function Notice({ tone = 'info', title, children, className }: { tone?: 'info' | 'warn' | 'error' | 'success'; title?: string; children?: ReactNode; className?: string }) {
  const map = {
    info: ['border-sky-500/30 bg-sky-500/5 text-sky-200', Info],
    warn: ['border-yellow-500/30 bg-yellow-500/5 text-yellow-100', AlertTriangle],
    error: ['border-red-500/30 bg-red-500/5 text-red-200', XCircle],
    success: ['border-jade-500/30 bg-jade-500/5 text-jade-200', CheckCircle2],
  } as const;
  const [cls, Icon] = map[tone];
  return (
    <div className={clsx('flex gap-3 rounded-xl border p-3.5 text-sm', cls, className)} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 space-y-1">{title && <div className="font-semibold">{title}</div>}{children && <div className="text-[13px] leading-relaxed opacity-90">{children}</div>}</div>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: string; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="page-header mb-4 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between sm:gap-4 animate-fade-up">
      <div>
        {eyebrow && <div className="label mb-1 text-jade-400 sm:mb-2">{eyebrow}</div>}
        <h1 className="h-display text-2xl sm:text-3xl text-white">{title}</h1>
        {subtitle && <p className="mt-1 line-clamp-2 max-w-2xl text-[13px] text-ink-300 sm:mt-1.5 sm:line-clamp-none sm:text-sm">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div className={clsx('inline-flex flex-wrap gap-1 rounded-xl border border-ink-700 bg-ink-900 p-1', className)} role="tablist">
      {items.map((it) => (
        <button key={it.value} role="tab" aria-selected={value === it.value} onClick={() => onChange(it.value)}
          className={clsx('rounded-lg px-3 py-1.5 text-sm font-medium transition', value === it.value ? 'bg-ink-700 text-white shadow' : 'text-ink-300 hover:text-white')}>
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, sub, icon }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between"><span className="label">{label}</span>{icon && <span className="text-jade-400">{icon}</span>}</div>
      <div className="mt-2 font-display text-2xl font-semibold text-white tabular-nums">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-ink-300">{sub}</div>}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-ink-600 p-8 text-center">
      <div className="font-medium text-ink-100">{title}</div>
      {children && <div className="mx-auto mt-1 max-w-md text-sm text-ink-300">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
