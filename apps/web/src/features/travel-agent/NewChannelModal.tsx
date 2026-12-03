import { type ChannelType, type CollectionModel, type EazyMode, channelInput } from '@bm/shared';
import { useState } from 'react';
import { useFlash } from '../../app/flash';
import { useOverlays } from '../../app/overlays';
import { useAction } from '../../app/queries';
import { Modal, ModalHeader } from '../../components/ui';
import { useI18n } from '../../i18n';
import { api } from '../../lib/api';

export function NewChannelModal() {
  const ov = useOverlays();
  const { t } = useI18n();
  return (
    <Modal open={ov.newChannel} onClose={ov.closeAll} label={t('nc.title')} width={520}>
      {ov.newChannel && <Form />}
    </Modal>
  );
}

function Form() {
  const ov = useOverlays();
  const { t } = useI18n();
  const flash = useFlash();
  const [f, setF] = useState({
    name: '',
    type: 'travel_agent' as ChannelType,
    collectionModel: 'agent_collect' as CollectionModel,
    eazyMode: 'confirm' as EazyMode,
    senderDomain: '',
    requireDkim: true,
  });
  const [err, setErr] = useState('');
  const save = useAction(
    (body: unknown) => api.post<{ id: string }>('/channels', body),
    (res) => {
      flash(t('nc.flash', { name: f.name }));
      ov.openChannel(res.id);
    },
  );
  const submit = () => {
    const parsed = channelInput.safeParse({
      ...f,
      senderDomain: f.senderDomain.trim() || null,
      requireDkim: f.senderDomain ? f.requireDkim : false,
    });
    if (!parsed.success) return setErr(parsed.error.issues[0]?.message ?? t('nc.invalid'));
    setErr('');
    save.mutate(parsed.data);
  };
  return (
    <>
      <ModalHeader title={t('nc.title')} sub={t('nc.sub')} onClose={ov.closeAll} />
      <div className="form-grid">
        <label className="field">
          {t('nc.name')}
          <input
            className="fld"
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
            placeholder="Tiket.com"
          />
        </label>
        <label className="field">
          {t('nc.type')}
          <select
            className="fld"
            value={f.type}
            onChange={(e) => setF({ ...f, type: e.target.value as ChannelType })}
          >
            <option value="ota">{t('chType.ota')}</option>
            <option value="travel_agent">{t('chType.travel_agent')}</option>
            <option value="direct">{t('chType.direct')}</option>
          </select>
        </label>
        <label className="field">
          {t('nc.collect')}
          <select
            className="fld"
            value={f.collectionModel}
            onChange={(e) => setF({ ...f, collectionModel: e.target.value as CollectionModel })}
          >
            <option value="agent_collect">{t('cm.collect.agent')}</option>
            <option value="property_collect">{t('cm.collect.property')}</option>
          </select>
        </label>
        <label className="field">
          {t('nc.eazy')}
          <select
            className="fld"
            value={f.eazyMode}
            onChange={(e) => setF({ ...f, eazyMode: e.target.value as EazyMode })}
          >
            <option value="auto">{t('eazyMode.auto')}</option>
            <option value="confirm">{t('eazyMode.confirm')}</option>
            <option value="off">{t('eazyMode.off')}</option>
          </select>
        </label>
        <label className="field">
          {t('nc.domain')}
          <input
            className="fld mono"
            value={f.senderDomain}
            onChange={(e) => setF({ ...f, senderDomain: e.target.value })}
            placeholder={t('nc.domainPlaceholder')}
          />
        </label>
        <label className="row" style={{ gap: 12, fontSize: 13, fontWeight: 550, paddingTop: 22 }}>
          <input
            type="checkbox"
            className="sw"
            checked={f.requireDkim}
            disabled={!f.senderDomain}
            onChange={(e) => setF({ ...f, requireDkim: e.target.checked })}
          />
          {t('nc.dkim')}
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
          {t('nc.save')}
        </button>
      </div>
    </>
  );
}
