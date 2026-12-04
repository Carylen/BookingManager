import type { CSSProperties, ReactNode } from 'react';
import { useT } from '../../i18n';
import type { MsgKey } from '../../i18n/dict';
import { Icon } from './Icon';

export { Icon } from './Icon';

export type Tone = 'green' | 'amber' | 'red' | 'red-2' | 'blue' | 'neutral' | 'grey' | 'done' | 'accent';

export function Chip({
  tone,
  children,
  small,
  dot,
  pulse,
}: { tone: Tone; children: ReactNode; small?: boolean; dot?: boolean; pulse?: boolean }) {
  return (
    <span className={`chip tone-${tone}${small ? ' chip-sm' : ''}`}>
      {dot && <span className={`chip-dot${pulse ? ' ping' : ''}`} />}
      {children}
    </span>
  );
}

/** Segmented control with a sliding indicator */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  itemWidth,
  full,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  /** Fixed px width per item; otherwise items share the width equally */
  itemWidth?: number;
  full?: boolean;
}) {
  const idx = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const n = options.length;
  const ind: CSSProperties = itemWidth
    ? { width: itemWidth, transform: `translateX(${idx * itemWidth}px)` }
    : { width: `calc((100% - 8px) / ${n})`, transform: `translateX(calc(${idx} * 100%))` };
  return (
    <div role="group" aria-label={label} className={`seg${full ? ' seg-full' : ''}`}>
      <div aria-hidden="true" className="seg-ind" style={ind} />
      {options.map((o) => {
        const sel = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={sel}
            className="seg-btn"
            style={itemWidth ? { width: itemWidth } : { flex: 1 }}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  disabled,
  label,
}: { checked: boolean; onChange?: (v: boolean) => void; disabled?: boolean; label?: string }) {
  return (
    <input
      type="checkbox"
      className="sw"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange?.(e.target.checked)}
    />
  );
}

export function CloseButton({ onClick, label }: { onClick: () => void; label?: string }) {
  const t = useT();
  return (
    <button
      type="button"
      aria-label={label ?? t('common.close')}
      onClick={onClick}
      className="icon-btn icon-btn-close"
    >
      <Icon name="close" size={16} stroke={2} />
    </button>
  );
}

/** Centered modal (bottom sheet on phones). Always mounted so it can animate. */
export function Modal({
  open,
  onClose,
  label,
  width,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  width?: number;
  children: ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      aria-hidden={!open}
      className={`modal glass${open ? ' on' : ''}`}
      style={width ? { width: `min(${width}px, calc(100vw - 24px))` } : undefined}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      {open && children}
    </div>
  );
}

export function ModalHeader({
  title,
  sub,
  onClose,
}: { title: string; sub?: ReactNode; onClose: () => void }) {
  return (
    <div className="row between" style={{ gap: 12 }}>
      <div>
        <h2 className="modal-title">{title}</h2>
        {sub && <div className="sub">{sub}</div>}
      </div>
      <CloseButton onClick={onClose} />
    </div>
  );
}

export function ChannelAvatar({
  name,
  initials,
  color,
  logoUrl,
  size = 22,
  radius = 7,
  fontSize = 9,
}: {
  name: string;
  initials: string;
  color: string;
  logoUrl: string | null;
  size?: number;
  radius?: number;
  fontSize?: number;
}) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        background: color,
        color: '#fff',
        fontSize,
        fontWeight: 700,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        flex: 'none',
        border: size > 30 ? '1px solid rgba(23,32,28,.06)' : undefined,
      }}
    >
      {logoUrl ? (
        <img
          width={size}
          height={size}
          src={logoUrl}
          alt={size > 30 ? `Logo ${name}` : ''}
          style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#fff' }}
        />
      ) : (
        initials
      )}
    </span>
  );
}

export function Skeleton({ height = 120 }: { height?: number }) {
  return <div className="skeleton" style={{ height }} aria-hidden="true" />;
}

type StateKind = 'loading' | 'empty' | 'error';
const STATE_TONE: Record<StateKind, Tone> = { loading: 'neutral', empty: 'green', error: 'red' };
const STATE_LABEL: Record<StateKind, MsgKey> = {
  loading: 'state.loading',
  empty: 'state.empty',
  error: 'state.error',
};

/** Full-card loading / empty / error state */
export function StateCard({
  kind,
  title,
  body,
  action,
}: {
  kind: StateKind;
  title: string;
  body: string;
  action?: { label: string; onClick: () => void };
}) {
  const t = useT();
  return (
    <section
      className="card stack"
      role={kind === 'error' ? 'alert' : undefined}
      aria-busy={kind === 'loading'}
      style={{ padding: 28, gap: 14, alignItems: 'flex-start' }}
    >
      <Chip tone={STATE_TONE[kind]}>{t(STATE_LABEL[kind])}</Chip>
      <h2 style={{ fontSize: 18, fontWeight: 650 }}>{title}</h2>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: 'var(--ink-2)', maxWidth: 560 }}>{body}</p>
      {kind === 'loading' && (
        <div aria-hidden="true" className="stack" style={{ width: '100%', gap: 10, marginTop: 4 }}>
          {[60, 85, 45].map((w) => (
            <div key={w} style={{ height: 14, width: `${w}%`, borderRadius: 7, background: 'var(--chip)' }} />
          ))}
        </div>
      )}
      {action && (
        <button type="button" className="btn lift" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </section>
  );
}

export function LoadingCard({ what }: { what: string }) {
  const t = useT();
  return (
    <StateCard
      kind="loading"
      title={t('state.loadingTitle', { what: what.toLowerCase() })}
      body={t('state.loadingBody')}
    />
  );
}

export function ErrorCard({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const t = useT();
  return (
    <StateCard
      kind="error"
      title={t('common.loadError')}
      body={error instanceof Error && error.message ? error.message : t('common.loadErrorSub')}
      action={onRetry ? { label: t('common.retry'), onClick: onRetry } : undefined}
    />
  );
}

export function Pulse({ color }: { color: string }) {
  return (
    <span className="pulse" style={{ color }}>
      <span className="ping" />
      <span />
    </span>
  );
}
