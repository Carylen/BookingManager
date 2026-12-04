import {
  type AvailabilityDto,
  type ManualBookingInput,
  type PaymentStatus,
  addDays,
  fmtRange,
  formatNumber,
  formatRp,
  manualBookingInput,
  parseRupiah,
} from '@bm/shared';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useFlash } from '../../app/flash';
import { useOverlays } from '../../app/overlays';
import { useAction, useMeta } from '../../app/queries';
import { Icon, Modal, ModalHeader, Segmented } from '../../components/ui';
import { useI18n } from '../../i18n';
import type { MsgKey } from '../../i18n/dict';
import { api, qs } from '../../lib/api';
import { srcLower } from '../../lib/labels';

const isDirect = (c: { type: string; active: boolean }) => c.type === 'direct' && c.active;

export function ManualBookingModal() {
  const ov = useOverlays();
  const { t } = useI18n();
  const hasDirect = useMeta().data?.channels.some(isDirect) ?? false;
  return (
    <Modal open={!!ov.manual} onClose={ov.closeAll} label={t('mb.title')}>
      {ov.manual && (hasDirect ? <Form key={JSON.stringify(ov.manual)} /> : <NoDirectChannel />)}
    </Modal>
  );
}

function NoDirectChannel() {
  const ov = useOverlays();
  const { t } = useI18n();
  const nav = useNavigate();
  return (
    <>
      <ModalHeader title={t('mb.title')} sub={t('mb.sub')} onClose={ov.closeAll} />
      <p className="detail-p">{t('mb.noChannel')}</p>
      <div className="mfoot">
        <button type="button" className="btn btn-ghost" onClick={ov.closeAll}>
          {t('common.cancel')}
        </button>
        <button type="button" className="btn" onClick={() => nav({ to: '/travel-agent' })}>
          {t('mb.openChannels')}
        </button>
      </div>
    </>
  );
}

function Form() {
  const ov = useOverlays();
  const { t } = useI18n();
  const flash = useFlash();
  const { data: meta } = useMeta();
  const prefill = ov.manual ?? {};
  const today = meta?.today ?? '';
  const sources = (meta?.channels ?? []).filter(isDirect);
  const [f, setF] = useState(() => ({
    channelId: sources[0]?.id ?? '',
    guestName: '',
    phone: '',
    roomTypeId: prefill.roomTypeId ?? meta?.roomTypes[0]?.id ?? '',
    pax: 2,
    checkIn: prefill.checkIn ?? addDays(today, 4),
    checkOut: prefill.checkOut ?? addDays(today, 6),
    total: '',
    paymentStatus: 'unpaid' as PaymentStatus,
    ycsClosed: false,
  }));
  const set = (p: Partial<typeof f>) => setF((s) => ({ ...s, ...p }));

  const datesOk = f.checkIn && f.checkOut && f.checkOut > f.checkIn;
  const pastErr = f.checkIn && f.checkIn < today;
  const { data: avail } = useQuery({
    queryKey: ['availability', f.roomTypeId, f.checkIn, f.checkOut],
    queryFn: () =>
      api.get<AvailabilityDto>(
        `/availability${qs({ roomTypeId: f.roomTypeId, checkIn: f.checkIn, checkOut: f.checkOut })}`,
      ),
    enabled: !!(datesOk && f.roomTypeId),
  });

  const type = meta?.roomTypes.find((x) => x.id === f.roomTypeId);
  const channel = sources.find((c) => c.id === f.channelId);
  const range = datesOk ? fmtRange(f.checkIn, f.checkOut) : '';
  const dateErr = !datesOk || pastErr ? t('mb.dateErr') : '';
  const availMsg = dateErr
    ? dateErr
    : !avail
      ? t('mb.checking')
      : avail.stockSource === 'eazy_stock'
        ? t('mb.availEazy', { type: type?.name ?? '', range, cost: formatRp(avail.eazyCostEstimate) })
        : t('mb.availOwn', { type: type?.name ?? '', range, n: avail.minFree });
  const availColor = dateErr
    ? 'var(--red-ink-2)'
    : avail?.stockSource === 'eazy_stock'
      ? 'var(--amber-text)'
      : 'var(--accent)';

  const save = useAction(
    (input: ManualBookingInput) => api.post('/bookings', input),
    () => {
      ov.closeAll();
      const mode = channel?.eazyMode;
      flash(
        t('mb.flash', {
          name: f.guestName.trim(),
          src: avail ? srcLower(t, avail.stockSource) : '',
          draft: mode === 'confirm' ? t('mb.flashDraft') : '',
        }),
      );
    },
  );

  const submit = () => {
    const parsed = manualBookingInput.safeParse({
      ...f,
      phone: f.phone || undefined,
      total: parseRupiah(f.total),
    });
    if (!parsed.success) {
      flash(parsed.error.issues[0]?.message ?? t('mb.incomplete'), true);
      return;
    }
    if (pastErr) {
      flash(t('mb.dateErr'), true);
      return;
    }
    save.mutate(parsed.data);
  };

  return (
    <>
      <ModalHeader title={t('mb.title')} sub={t('mb.sub')} onClose={ov.closeAll} />
      {sources.length > 0 && (
        <Segmented
          full
          label={t('mb.channel')}
          value={f.channelId}
          onChange={(v) => set({ channelId: v })}
          options={sources.map((s) => ({ value: s.id, label: s.name }))}
        />
      )}
      <div className="form-grid">
        <label className="field">
          {t('mb.guestName')}
          <input
            className="fld"
            type="text"
            placeholder={t('mb.guestNamePlaceholder')}
            value={f.guestName}
            onChange={(e) => set({ guestName: e.target.value })}
          />
        </label>
        <label className="field">
          {t('mb.phone')}
          <input
            className="fld"
            type="tel"
            placeholder="08xx"
            value={f.phone}
            onChange={(e) => set({ phone: e.target.value })}
          />
        </label>
        <label className="field">
          {t('mb.type')}
          <select className="fld" value={f.roomTypeId} onChange={(e) => set({ roomTypeId: e.target.value })}>
            {meta?.roomTypes.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t('mb.pax')}
          <input
            className="fld"
            type="number"
            min={1}
            max={type?.capacity ?? 10}
            value={f.pax}
            onChange={(e) => set({ pax: Number(e.target.value) || 1 })}
          />
        </label>
        <label className="field">
          {t('mb.checkin')}
          <input
            className="fld"
            type="date"
            min={today}
            value={f.checkIn}
            onChange={(e) => set({ checkIn: e.target.value })}
          />
        </label>
        <label className="field">
          {t('mb.checkout')}
          <input
            className="fld"
            type="date"
            min={f.checkIn}
            value={f.checkOut}
            onChange={(e) => set({ checkOut: e.target.value })}
          />
        </label>
        <label className="field">
          {t('mb.total')}
          <input
            className="fld"
            type="text"
            inputMode="numeric"
            placeholder="Rp"
            value={f.total ? formatNumber(parseRupiah(f.total)) : ''}
            onChange={(e) => set({ total: e.target.value })}
          />
        </label>
        <label className="field">
          {t('mb.payStatus')}
          <select
            className="fld"
            value={f.paymentStatus}
            onChange={(e) => set({ paymentStatus: e.target.value as PaymentStatus })}
          >
            {(['unpaid', 'dp', 'paid'] as const).map((s) => (
              <option key={s} value={s}>
                {t(`mb.pay.${s}` as MsgKey)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div
        role="status"
        className="row"
        style={{ alignItems: 'flex-start', gap: 8, fontSize: 13, lineHeight: 1.45, color: availColor }}
      >
        <span style={{ marginTop: 1 }}>
          <Icon name="info" size={16} stroke={2} />
        </span>
        {availMsg}
      </div>
      <div
        style={{
          borderRadius: 16,
          background: 'var(--soft)',
          padding: 14,
          fontSize: 13,
          color: 'var(--ink-2)',
          lineHeight: 1.5,
        }}
      >
        {channel
          ? t('mb.ezNote', {
              mode: `${t('mb.ezModePrefix', { channel: channel.name, mode: t(`eazyMode.${channel.eazyMode}` as MsgKey) })} ${t(`mb.ez.${channel.eazyMode}` as MsgKey)}`,
            })
          : ''}
      </div>
      <label className="check">
        <input type="checkbox" checked={f.ycsClosed} onChange={(e) => set({ ycsClosed: e.target.checked })} />
        <span>
          {t('mb.ycsClosed', {
            detail: range ? t('mb.ycsClosedDetail', { type: type?.name ?? '', range }) : '',
          })}
        </span>
      </label>
      <div className="mfoot">
        <button type="button" className="btn btn-ghost" onClick={ov.closeAll}>
          {t('common.cancel')}
        </button>
        <button type="button" className="btn lift" disabled={save.isPending || !f.ycsClosed} onClick={submit}>
          {t('mb.save')}
        </button>
      </div>
    </>
  );
}
