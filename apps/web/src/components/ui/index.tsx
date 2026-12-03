import type { CSSProperties, ReactNode } from 'react';
import { useT } from '../../i18n';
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

/** Segmented control with sliding white indicator */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  itemWidth,
  full,
  role = 'tab',
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  /** Fixed px width per item; otherwise items share the width equally */
  itemWidth?: number;
  full?: boolean;
  role?: 'tab' | 'radio';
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
    <div
      role={role === 'tab' ? 'tablist' : 'radiogroup'}
      aria-label={label}
      className={`seg${full ? ' seg-full' : ''}`}
    >
      <div aria-hidden="true" className="seg-ind" style={ind} />
      {options.map((o) => {
        const sel = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role={role}
            aria-selected={role === 'tab' ? sel : undefined}
            aria-checked={role === 'radio' ? sel : undefined}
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

export function ErrorCard({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const t = useT();
  return (
    <div className="card row wrap" role="alert" style={{ gap: 12 }}>
      <Icon name="info" color="var(--red)" />
      <div className="grow">
        <div style={{ fontWeight: 600 }}>{t('common.loadError')}</div>
        <div className="sub">{error instanceof Error ? error.message : t('common.loadErrorSub')}</div>
      </div>
      {onRetry && (
        <button type="button" className="btn btn-sm btn-soft" onClick={onRetry}>
          {t('common.retry')}
        </button>
      )}
    </div>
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
