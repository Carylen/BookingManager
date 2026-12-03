import { formatNumber, parseRupiah, roomTypeInput } from '@bm/shared';
import { useState } from 'react';
import { useFlash } from '../../app/flash';
import { useOverlays } from '../../app/overlays';
import { useAction } from '../../app/queries';
import { Modal, ModalHeader } from '../../components/ui';
import { useI18n } from '../../i18n';
import { api } from '../../lib/api';

export function RoomTypeModal() {
  const ov = useOverlays();
  const { t } = useI18n();
  return (
    <Modal open={ov.roomType} onClose={ov.closeAll} label={t('rt.title')} width={520}>
      {ov.roomType && <Form />}
    </Modal>
  );
}

function Form() {
  const ov = useOverlays();
  const { t } = useI18n();
  const flash = useFlash();
  const [f, setF] = useState({
    name: '',
    shortName: '',
    agodaName: '',
    eazyName: '',
    capacity: '3',
    sizeM2: '',
    basePrice: '',
    eazyPrice: '',
  });
  const [err, setErr] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.value });
  const save = useAction(
    (body: unknown) => api.post('/room-types', body),
    () => {
      ov.closeAll();
      flash(t('rt.flash', { name: f.name }));
    },
  );
  const submit = () => {
    const parsed = roomTypeInput.safeParse({
      name: f.name,
      shortName: f.shortName || f.name.split(' ')[0],
      agodaName: f.agodaName || f.name,
      eazyName: f.eazyName,
      capacity: Number(f.capacity),
      sizeM2: Number(f.sizeM2) || 0,
      basePrice: parseRupiah(f.basePrice),
      eazyPrice: parseRupiah(f.eazyPrice),
    });
    if (!parsed.success) return setErr(parsed.error.issues[0]?.message ?? t('nc.invalid'));
    setErr('');
    save.mutate(parsed.data);
  };
  const rp = (k: 'basePrice' | 'eazyPrice') => (f[k] ? formatNumber(parseRupiah(f[k])) : '');

  return (
    <>
      <ModalHeader title={t('rt.title')} sub={t('rt.sub')} onClose={ov.closeAll} />
      <div className="form-grid">
        <label className="field">
          {t('rt.name')}
          <input className="fld" value={f.name} onChange={set('name')} placeholder="Deluxe Room" />
        </label>
        <label className="field">
          {t('rt.shortName')}
          <input className="fld" value={f.shortName} onChange={set('shortName')} placeholder="Deluxe" />
        </label>
        <label className="field">
          {t('rt.agodaName')}
          <input
            className="fld"
            value={f.agodaName}
            onChange={set('agodaName')}
            placeholder={t('rt.agodaPlaceholder')}
          />
        </label>
        <label className="field">
          {t('rt.eazyName')}
          <input className="fld" value={f.eazyName} onChange={set('eazyName')} />
        </label>
        <label className="field">
          {t('rt.capacity')}
          <input className="fld" type="number" min={1} value={f.capacity} onChange={set('capacity')} />
        </label>
        <label className="field">
          {t('rt.size')}
          <input className="fld" type="number" min={0} value={f.sizeM2} onChange={set('sizeM2')} />
        </label>
        <label className="field">
          {t('rt.basePrice')}
          <input
            className="fld"
            inputMode="numeric"
            placeholder="Rp"
            value={rp('basePrice')}
            onChange={set('basePrice')}
          />
        </label>
        <label className="field">
          {t('rt.eazyPrice')}
          <input
            className="fld"
            inputMode="numeric"
            placeholder="Rp"
            value={rp('eazyPrice')}
            onChange={set('eazyPrice')}
          />
        </label>
      </div>
      {err && (
        <div role="alert" className="err">
          {err}
        </div>
      )}
      <div className="mfoot">
        <button type="button" className="btn btn-ghost" onClick={ov.closeAll}>
          {t('common.cancel')}
        </button>
        <button type="button" className="btn lift" disabled={save.isPending} onClick={submit}>
          {t('common.save')}
        </button>
      </div>
    </>
  );
}
