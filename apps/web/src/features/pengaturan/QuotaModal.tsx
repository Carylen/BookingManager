import { type QuotaInput, quotaInput } from '@bm/shared';
import { useState } from 'react';
import { useFlash } from '../../app/flash';
import { useOverlays } from '../../app/overlays';
import { useAction, useMeta } from '../../app/queries';
import { Modal, ModalHeader } from '../../components/ui';
import { useI18n } from '../../i18n';
import { api } from '../../lib/api';

/** Quota change = new allocation that supersedes the current one (history kept) */
export function QuotaModal() {
  const ov = useOverlays();
  const { t } = useI18n();
  return (
    <Modal open={!!ov.quota} onClose={ov.closeAll} label={t('qm.title')} width={460}>
      {ov.quota && <Form key={ov.quota} roomTypeId={ov.quota} />}
    </Modal>
  );
}

function Form({ roomTypeId }: { roomTypeId: string }) {
  const ov = useOverlays();
  const { t } = useI18n();
  const flash = useFlash();
  const { data: meta } = useMeta();
  const ty = meta?.roomTypes.find((x) => x.id === roomTypeId);
  const year = (meta?.today ?? '').slice(0, 4);
  const [f, setF] = useState({
    n: String(ty?.quota?.n ?? 0),
    validFrom: ty?.quota?.validFrom ?? `${year}-01-01`,
    validTo: ty?.quota?.validTo ?? `${year}-12-31`,
  });
  const [err, setErr] = useState('');
  const save = useAction(
    (input: QuotaInput) => api.post<{ movedBookings: number }>('/quotas', input),
    (res, input) => {
      ov.closeAll();
      flash(
        t('qm.flash', {
          type: ty?.name ?? '',
          n: input.n,
          moved: res.movedBookings ? t('qm.flashMoved', { n: res.movedBookings }) : '',
        }),
      );
    },
  );
  const submit = () => {
    const parsed = quotaInput.safeParse({
      roomTypeId,
      n: Number.parseInt(f.n, 10),
      validFrom: f.validFrom,
      validTo: f.validTo,
      supersedesId: ty?.quota?.id,
    });
    if (!parsed.success) {
      setErr(
        Number.isNaN(Number.parseInt(f.n, 10))
          ? t('qm.errCount')
          : (parsed.error.issues[0]?.message ?? t('nc.invalid')),
      );
      return;
    }
    setErr('');
    save.mutate(parsed.data);
  };

  return (
    <>
      <ModalHeader title={t('qm.title')} sub={ty?.name} onClose={ov.closeAll} />
      <label className="field">
        {t('qm.count')}
        <input
          className="fld"
          type="number"
          min={0}
          value={f.n}
          onChange={(e) => setF({ ...f, n: e.target.value })}
        />
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
        <label className="field">
          {t('qm.from')}
          <input
            className="fld"
            type="date"
            value={f.validFrom}
            onChange={(e) => setF({ ...f, validFrom: e.target.value })}
          />
        </label>
        <label className="field">
          {t('qm.to')}
          <input
            className="fld"
            type="date"
            value={f.validTo}
            onChange={(e) => setF({ ...f, validTo: e.target.value })}
          />
        </label>
      </div>
      {(err || save.error) && (
        <div role="alert" className="err">
          {err || save.error?.message}
        </div>
      )}
      <div
        style={{
          borderRadius: 14,
          background: 'var(--soft)',
          padding: '12px 14px',
          fontSize: 13,
          lineHeight: 1.5,
          color: 'var(--ink-2)',
        }}
      >
        {t('qm.note')}
      </div>
      <div className="mfoot">
        <button type="button" className="btn btn-ghost" onClick={ov.closeAll}>
          {t('common.cancel')}
        </button>
        <button type="button" className="btn lift" disabled={save.isPending} onClick={submit}>
          {t('qm.save')}
        </button>
      </div>
    </>
  );
}
