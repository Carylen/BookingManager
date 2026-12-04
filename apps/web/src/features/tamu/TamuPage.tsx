import { type GuestDetailDto, type GuestRowDto, fmtDayMonth, fmtRange, formatJt } from '@bm/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useFlash } from '../../app/flash';
import { useOverlays } from '../../app/overlays';
import { useAction, useCan, useMeta } from '../../app/queries';
import { ErrorCard, LoadingCard, Skeleton, StateCard } from '../../components/ui';
import { type TFn, useI18n } from '../../i18n';
import { api } from '../../lib/api';
import { initials, money } from '../../lib/labels';

function nowLine(t: TFn, g: GuestRowDto, today: string) {
  const h = g.highlight;
  if (!h) return t('guest.now.never');
  if (h.display === 'in_house')
    return h.checkOut === today
      ? t('guest.now.checkoutToday')
      : t('guest.now.inHouse', { type: h.roomTypeName });
  if (h.display === 'upcoming' || h.display === 'new')
    return h.checkIn === today
      ? t('guest.now.checkinToday')
      : t('guest.now.upcoming', { date: fmtDayMonth(h.checkIn) });
  return h.checkOut === today
    ? t('guest.now.checkoutToday')
    : t('guest.now.last', { date: fmtDayMonth(h.checkOut) });
}

export function TamuPage() {
  const { data, error, refetch } = useQuery({
    queryKey: ['guests'],
    queryFn: () => api.get<{ items: GuestRowDto[] }>('/guests'),
  });
  const { t } = useI18n();
  const today = useMeta().data?.today ?? '';
  const ov = useOverlays();
  const canManage = useCan('booking.manage');
  const [sel, setSel] = useState<string | null>(null);
  const selected = sel ?? data?.items[0]?.id ?? null;

  if (error) return <ErrorCard error={error} onRetry={refetch} />;
  if (!data) return <LoadingCard what={t('nav.tamu.title')} />;
  if (data.items.length === 0) {
    return (
      <StateCard
        kind="empty"
        title={t('empty.guests.title')}
        body={t('empty.guests.body')}
        action={canManage ? { label: t('empty.bookings.action'), onClick: () => ov.openManual() } : undefined}
      />
    );
  }

  return (
    <section className="split">
      <div className="card col-3 stack" style={{ gap: 6 }}>
        <div className="row between" style={{ gap: 12, marginBottom: 8 }}>
          <h2 className="h2">
            {t('guest.all')}{' '}
            <span style={{ color: 'var(--muted)', fontWeight: 400 }}>· {data.items.length}</span>
          </h2>
          <a
            className="btn btn-sm btn-soft"
            style={{ height: 40, textDecoration: 'none' }}
            href="/api/guests/export.csv"
            download
          >
            {t('common.exportCsv')}
          </a>
        </div>
        {data.items.map((g) => {
          const on = g.id === selected;
          return (
            <button
              key={g.id}
              type="button"
              className="row hover-row"
              aria-pressed={on}
              onClick={() => setSel(g.id)}
              style={{
                gap: 14,
                padding: 12,
                borderRadius: 16,
                textAlign: 'left',
                background: on ? '#F0F2EE' : 'transparent',
              }}
            >
              <span
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 13,
                  background: on ? 'var(--accent)' : 'var(--chip)',
                  color: on ? '#fff' : 'var(--ink-2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 13,
                  fontWeight: 650,
                  flex: 'none',
                }}
              >
                {initials(g.name)}
              </span>
              <span className="grow">
                <span style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>{g.name}</span>
                <span className="sub" style={{ display: 'block' }}>
                  {nowLine(t, g, today)}
                </span>
              </span>
              <span style={{ textAlign: 'right', flex: 'none' }}>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 550 }}>{money(t, g.spend)}</span>
                <span className="small" style={{ display: 'block', marginTop: 2 }}>
                  {t('guest.stayCount', { n: g.stays })}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {selected && <Profile key={selected} id={selected} />}
    </section>
  );
}

function Profile({ id }: { id: string }) {
  const { data: g } = useQuery({
    queryKey: ['guest', id],
    queryFn: () => api.get<GuestDetailDto>(`/guests/${id}`),
  });
  const { t } = useI18n();
  const canEdit = useCan('booking.manage');
  const flash = useFlash();
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState('');
  const save = useAction(
    (n: string) => api.patch(`/guests/${id}`, { notes: n }),
    () => {
      setEditing(false);
      flash(t('guest.notesSaved'));
    },
  );

  if (!g)
    return (
      <div className="col-2">
        <Skeleton height={360} />
      </div>
    );
  return (
    <div className="card col-2 stack" style={{ gap: 18 }}>
      <div className="row" style={{ gap: 14 }}>
        <span
          style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            background: 'var(--accent)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 16,
            fontWeight: 650,
          }}
        >
          {initials(g.name)}
        </span>
        <div className="grow">
          <div style={{ fontSize: 17, fontWeight: 650 }}>{g.name}</div>
          <div className="sub">
            {g.source}
            {g.tag ? ` · ${g.tag}` : ''}
            {g.phone ? ` · ${g.phone}` : ''}
          </div>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
        <div className="tile">
          <div className="tile-k">{t('guest.stays')}</div>
          <div style={{ fontSize: 18, fontWeight: 650, marginTop: 4 }}>{g.stays}×</div>
        </div>
        <div className="tile">
          <div className="tile-k">{t('guest.nights')}</div>
          <div style={{ fontSize: 18, fontWeight: 650, marginTop: 4 }}>{g.nights}</div>
        </div>
        <div className="tile">
          <div className="tile-k">{t('guest.spend')}</div>
          <div style={{ fontSize: 18, fontWeight: 650, marginTop: 4 }}>
            {g.spend == null ? '—' : formatJt(g.spend)}
          </div>
        </div>
      </div>
      <div>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>{t('guest.history')}</div>
        {g.history.map((h) => (
          <div
            key={h.bookingId}
            className="row list-item"
            style={{ gap: 12, padding: '10px 0', fontSize: 13 }}
          >
            <span className="grow">
              <span style={{ display: 'block', fontWeight: 550 }}>
                {h.roomTypeName}
                {h.roomNo
                  ? t('guest.roomNo', { no: h.roomNo })
                  : h.stockSource === 'eazy_stock'
                    ? t('guest.eazyStock')
                    : ''}
                {h.display === 'cancelled' ? t('guest.cancelled') : ''}
              </span>
              <span className="muted" style={{ display: 'block', marginTop: 2 }}>
                {fmtRange(h.checkIn, h.checkOut, true)}
              </span>
            </span>
            <span style={{ fontWeight: 550 }}>{money(t, h.total)}</span>
          </div>
        ))}
      </div>
      <div className="stack" style={{ gap: 6 }}>
        <div className="row between">
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t('guest.notes')}</span>
          {canEdit && !editing && (
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                setNotes(g.notes);
                setEditing(true);
              }}
            >
              {t('common.edit')}
            </button>
          )}
        </div>
        {editing ? (
          <>
            <textarea
              className="fld"
              aria-label={t('guest.notes')}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setEditing(false)}>
                {t('common.cancel')}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={save.isPending}
                onClick={() => save.mutate(notes)}
              >
                {t('common.save')}
              </button>
            </div>
          </>
        ) : (
          <div
            style={{
              minHeight: 64,
              borderRadius: 12,
              background: 'var(--soft)',
              padding: 12,
              fontSize: 13,
              lineHeight: 1.5,
              color: 'var(--ink-2)',
            }}
          >
            {g.notes || t('guest.notesNone')}
          </div>
        )}
      </div>
    </div>
  );
}
