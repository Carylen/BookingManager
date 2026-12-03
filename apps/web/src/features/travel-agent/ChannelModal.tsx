import {
  type ChannelDetailDto,
  type ChannelType,
  type CollectionModel,
  type CommissionModel,
  type CommissionSimDto,
  type EazyMode,
  LOGO_MAX_BYTES,
  LOGO_TYPES,
  type RuleTestResultDto,
  addDays,
  fmtDayMonthYear,
  formatNumber,
  formatPct,
  formatRp,
  parseRupiah,
} from '@bm/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useFlash } from '../../app/flash';
import { useOverlays } from '../../app/overlays';
import { useAction, useCan, useMeta } from '../../app/queries';
import { ChannelAvatar, CloseButton, Icon, Modal, Segmented, Switch } from '../../components/ui';
import { type TFn, useI18n } from '../../i18n';
import type { MsgKey } from '../../i18n/dict';
import { api } from '../../lib/api';
import { ruleValue } from './commission';

type Tab = 'general' | 'rules' | 'mapping' | 'commission';

export function ChannelModal() {
  const ov = useOverlays();
  const { t } = useI18n();
  return (
    <Modal open={!!ov.channel} onClose={ov.closeAll} label={t('cm.label')} width={900}>
      {ov.channel && <Body key={ov.channel} id={ov.channel} />}
    </Modal>
  );
}

const useChannel = (id: string) =>
  useQuery({ queryKey: ['channel', id], queryFn: () => api.get<ChannelDetailDto>(`/channels/${id}`) });

function Body({ id }: { id: string }) {
  const ov = useOverlays();
  const { t } = useI18n();
  const flash = useFlash();
  const { data: c } = useChannel(id);
  const canManage = useCan('channel.manage');
  const [tab, setTab] = useState<Tab>('general');
  const patch = useAction(
    (body: Record<string, unknown>) => api.patch(`/channels/${id}`, body),
    (_r, body) =>
      'active' in body &&
      flash(
        t('cm.flashActive', {
          name: c?.name ?? '',
          state: body.active ? t('cm.activated') : t('cm.deactivated'),
        }),
      ),
  );
  if (!c) return <div className="empty">{t('common.loading')}</div>;

  return (
    <>
      <div className="row" style={{ gap: 14 }}>
        <ChannelAvatar
          name={c.name}
          initials={c.initials}
          color={c.color}
          logoUrl={c.logoUrl}
          size={52}
          radius={16}
          fontSize={15}
        />
        <div className="grow">
          <div style={{ fontSize: 20, fontWeight: 650, letterSpacing: '-0.02em' }}>{c.name}</div>
          <div className="sub">
            {t('cm.bookingCount', { type: t(`chType.${c.type}` as MsgKey), n: c.bookingCount })}
          </div>
        </div>
        <label className="row" style={{ gap: 10, fontSize: 14, fontWeight: 550 }}>
          {t('cm.channelActive')}
          <Switch
            checked={c.active}
            disabled={!canManage || patch.isPending}
            onChange={(v) => patch.mutate({ active: v })}
            label={t('cm.channelActive')}
          />
        </label>
        <CloseButton onClick={ov.closeAll} />
      </div>
      <div className="scroll-x" style={{ margin: -4, padding: 4 }}>
        <Segmented
          label={t('cm.config')}
          itemWidth={124}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'general', label: t('cm.tab.general') },
            { value: 'rules', label: t('cm.tab.rules') },
            { value: 'mapping', label: t('cm.tab.mapping') },
            { value: 'commission', label: t('cm.tab.commission') },
          ]}
        />
      </div>
      <div key={tab} className="in-r stack" style={{ gap: 16 }}>
        {tab === 'general' && <General c={c} canManage={canManage} onPatch={(b) => patch.mutate(b)} />}
        {tab === 'rules' && <Rules c={c} canManage={canManage} />}
        {tab === 'mapping' && <Mapping c={c} canManage={canManage} />}
        {tab === 'commission' && <Commission c={c} />}
      </div>
    </>
  );
}

/** Resize to 256×256 WebP before upload (server also validates type/size) */
async function toLogoWebp(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const s = Math.min(256 / bmp.width, 256 / bmp.height);
    const w = bmp.width * s;
    const h = bmp.height * s;
    cv.getContext('2d')!.drawImage(bmp, (256 - w) / 2, (256 - h) / 2, w, h);
    const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/webp', 0.9));
    return blob && blob.type === 'image/webp' ? new File([blob], 'logo.webp', { type: 'image/webp' }) : file;
  } catch {
    return file;
  }
}

function General({
  c,
  canManage,
  onPatch,
}: { c: ChannelDetailDto; canManage: boolean; onPatch: (b: Record<string, unknown>) => void }) {
  const { t } = useI18n();
  const flash = useFlash();
  const [domain, setDomain] = useState(c.senderDomain ?? '');
  const upload = useAction(
    async (file: File) => {
      const fd = new FormData();
      fd.append('file', await toLogoWebp(file));
      return api.put(`/channels/${c.id}/logo`, fd);
    },
    () => flash(t('cm.logoUpdated', { name: c.name })),
  );
  const remove = useAction(
    () => api.del(`/channels/${c.id}/logo`),
    () => flash(t('cm.logoDeleted', { name: c.name })),
  );
  const onFile = (f?: File) => {
    if (!f) return;
    if (!(LOGO_TYPES as readonly string[]).includes(f.type)) return flash(t('cm.logoFormat'), true);
    if (f.size > LOGO_MAX_BYTES) return flash(t('cm.logoSize'), true);
    upload.mutate(f);
  };

  return (
    <>
      <div
        className="row wrap"
        style={{ gap: 14, padding: 14, borderRadius: 16, background: 'var(--soft-2)' }}
      >
        <span style={{ border: '1px dashed rgba(23,32,28,.2)', borderRadius: 16, display: 'inline-flex' }}>
          <ChannelAvatar
            name={c.name}
            initials={c.initials}
            color={c.color}
            logoUrl={c.logoUrl}
            size={64}
            radius={16}
            fontSize={18}
          />
        </span>
        <div style={{ flex: '1 1 200px', minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>{t('cm.logo')}</div>
          <div className="small" style={{ marginTop: 2, lineHeight: 1.5 }}>
            {t('cm.logoSub')}
          </div>
        </div>
        {canManage && (
          <>
            <label
              className="btn btn-sm lift"
              style={{ height: 40, cursor: 'pointer', position: 'relative' }}
            >
              {upload.isPending ? t('cm.logoUploading') : c.logoUrl ? t('cm.logoChange') : t('cm.logoUpload')}
              <input
                type="file"
                accept={LOGO_TYPES.join(',')}
                className="sr-only"
                onChange={(e) => onFile(e.target.files?.[0])}
              />
            </label>
            {c.logoUrl && (
              <button
                type="button"
                className="btn btn-sm btn-white"
                style={{ height: 40 }}
                disabled={remove.isPending}
                onClick={() => remove.mutate(undefined)}
              >
                {t('cm.logoRemove')}
              </button>
            )}
          </>
        )}
      </div>
      <div>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>{t('cm.eazyOrder')}</div>
        <Segmented
          full
          role="radio"
          label={t('cm.eazyMode')}
          value={c.eazyMode}
          onChange={(v: EazyMode) => canManage && onPatch({ eazyMode: v })}
          options={[
            { value: 'auto', label: t('eazyMode.auto') },
            { value: 'confirm', label: t('eazyMode.confirm') },
            { value: 'off', label: t('eazyMode.off') },
          ]}
        />
        <div className="small" style={{ marginTop: 8, lineHeight: 1.5 }}>
          {t(`cm.ezHint.${c.eazyMode}` as MsgKey)}
        </div>
      </div>
      <div className="form-grid">
        <label className="field">
          {t('cm.type')}
          <select
            className="fld"
            disabled={!canManage}
            value={c.type}
            onChange={(e) => onPatch({ type: e.target.value as ChannelType })}
          >
            <option value="ota">{t('chType.ota')}</option>
            <option value="travel_agent">{t('chType.travel_agent')}</option>
            <option value="direct">{t('chType.direct')}</option>
          </select>
        </label>
        <label className="field">
          {t('cm.collect')}
          <select
            className="fld"
            disabled={!canManage}
            value={c.collectionModel}
            onChange={(e) => onPatch({ collectionModel: e.target.value as CollectionModel })}
          >
            <option value="agent_collect">{t('cm.collect.agent')}</option>
            <option value="property_collect">{t('cm.collect.property')}</option>
          </select>
        </label>
        <label className="field">
          {t('cm.domain')}
          <input
            className="fld mono"
            disabled={!canManage}
            value={domain}
            placeholder="—"
            onChange={(e) => setDomain(e.target.value)}
            onBlur={() =>
              domain !== (c.senderDomain ?? '') && onPatch({ senderDomain: domain.trim() || null })
            }
          />
        </label>
        <label className="row" style={{ gap: 12, fontSize: 13, fontWeight: 550, paddingTop: 22 }}>
          <Switch
            checked={c.requireDkim}
            disabled={!canManage}
            onChange={(v) => onPatch({ requireDkim: v })}
            label={t('cm.dkim')}
          />
          {t('cm.dkim')}
        </label>
      </div>
    </>
  );
}

function Rules({ c, canManage }: { c: ChannelDetailDto; canManage: boolean }) {
  const { t } = useI18n();
  const flash = useFlash();
  const [result, setResult] = useState<RuleTestResultDto | null>(null);
  const test = useAction(
    () => api.post<RuleTestResultDto>(`/channels/${c.id}/rules/test`),
    (r) => setResult(r),
  );
  const publish = useAction(
    () => api.post(`/channels/${c.id}/rules/publish`),
    () => {
      setResult(null);
      flash(t('cm.published', { name: c.name }));
    },
  );
  if (!c.hasEmail) return <div className="sub">{t('cm.rulesManual')}</div>;

  const draft = c.rules.draft;
  const shown = draft ?? c.rules.published;
  const nextVer = draft?.version ?? (c.rules.published?.version ?? 0) + 1;
  const passed = (result?.passed ?? draft?.testStatus === 'passed') === true;
  const resFor = (field: string) => {
    const r = result?.fields.find((x) => x.field === field);
    if (r) return { text: `${r.passed}/${r.total}`, ok: r.passed === r.total };
    if (draft?.testStatus === 'passed') return { text: `${c.sampleCount}/${c.sampleCount}`, ok: true };
    return { text: test.isPending ? '…' : '—', ok: false };
  };
  const msg = test.isPending
    ? t('cm.testRunning', { n: c.sampleCount })
    : passed
      ? t('cm.testPassed', { n: c.sampleCount })
      : result
        ? t('cm.testFailed')
        : t('cm.testIdle');

  return (
    <>
      <div className="row wrap" style={{ gap: 8 }}>
        {c.rules.published && (
          <span className="chip tone-green">{t('cm.rulePublished', { v: c.rules.published.version })}</span>
        )}
        <span className="chip tone-amber">
          {draft ? t('cm.ruleDraft', { v: draft.version }) : t('cm.ruleNoDraft')}
        </span>
        <span className="small">{t('cm.samplesStored', { n: c.sampleCount })}</span>
      </div>
      <div className="scroll-x">
        <table className="tbl" style={{ minWidth: 560 }}>
          <thead>
            <tr>
              <th>{t('cm.rule.field')}</th>
              <th>{t('cm.rule.method')}</th>
              <th>{draft ? t('cm.rule.ruleDraft') : t('cm.rule.rulePub')}</th>
              <th>{t('cm.rule.result')}</th>
            </tr>
          </thead>
          <tbody>
            {shown?.fields.map((f) => {
              const r = resFor(f.field);
              return (
                <tr key={f.field}>
                  <td style={{ fontWeight: 550 }}>{f.field}</td>
                  <td>
                    <span className="chip chip-sm tone-neutral">{t(`cm.method.${f.method}` as MsgKey)}</span>
                  </td>
                  <td className="mono" style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                    {f.rule}
                  </td>
                  <td style={{ color: r.ok ? 'var(--accent-ink)' : 'var(--muted)', fontWeight: 600 }}>
                    {r.text}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div role="status" style={{ fontSize: 13, color: passed ? 'var(--accent-ink)' : 'var(--muted)' }}>
        {msg}
      </div>
      {canManage && (
        <div className="row wrap" style={{ gap: 10 }}>
          <button
            type="button"
            className="btn btn-soft lift"
            disabled={test.isPending}
            onClick={() => test.mutate(undefined)}
          >
            {test.isPending ? t('cm.testBtnRunning') : t('cm.testBtn')}
          </button>
          <button
            type="button"
            className="btn lift"
            disabled={!passed || publish.isPending}
            onClick={() => publish.mutate(undefined)}
          >
            {t('cm.publish', { v: nextVer })}
          </button>
        </div>
      )}
    </>
  );
}

function Mapping({ c, canManage }: { c: ChannelDetailDto; canManage: boolean }) {
  const { t } = useI18n();
  const { data: meta } = useMeta();
  const save = useAction((v: { id: string; roomTypeId: string | null }) =>
    api.put(`/channels/${c.id}/mappings`, [v]),
  );
  if (c.mappings.length === 0) return <div className="sub">{t('cm.mapManual')}</div>;
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="muted" style={{ fontSize: 13 }}>
        {t('cm.mapIntro')}
      </div>
      {c.mappings.map((m) => (
        <div key={m.id} className="row wrap list-item" style={{ gap: '10px 14px', padding: '12px 0' }}>
          <span className="mono" style={{ flex: '1 1 200px', fontSize: 13 }}>
            {m.externalName}
          </span>
          <Icon name="arrow" size={16} stroke={2} color="var(--faint)" />
          <select
            className="fld"
            aria-label={t('cm.mapTypeFor', { name: m.externalName })}
            disabled={!canManage}
            value={m.roomTypeId ?? ''}
            onChange={(e) => save.mutate({ id: m.id, roomTypeId: e.target.value || null })}
            style={{
              flex: '1 1 200px',
              width: 'auto',
              borderColor: m.roomTypeId ? undefined : 'var(--amber)',
            }}
          >
            <option value="">{t('cm.mapUnmapped')}</option>
            {meta?.roomTypes.map((ty) => (
              <option key={ty.id} value={ty.id}>
                {ty.name}
              </option>
            ))}
          </select>
        </div>
      ))}
    </div>
  );
}

function Commission({ c }: { c: ChannelDetailDto }) {
  const { t } = useI18n();
  const { data: meta } = useMeta();
  const canEdit = useCan('commission.manage');
  const flash = useFlash();
  const types = meta?.roomTypes ?? [];
  const typeName = (id: string | null) =>
    id ? (types.find((ty) => ty.id === id)?.name ?? '—') : t('cm.comm.allTypes');
  const [sim, setSim] = useState({
    roomTypeId: types.at(-1)?.id ?? '',
    checkIn: meta ? addDays(meta.today, 2) : '',
    total: '3960000',
  });
  const [debounced, setDebounced] = useState(sim);
  useEffect(() => {
    const tm = setTimeout(() => setDebounced(sim), 300);
    return () => clearTimeout(tm);
  }, [sim]);
  const { data: out } = useQuery({
    queryKey: ['commission-sim', c.id, debounced, c.commissionRules.length],
    queryFn: () =>
      api.post<CommissionSimDto>(`/channels/${c.id}/commission-rules/simulate`, {
        ...debounced,
        total: parseRupiah(debounced.total),
        nights: 1,
      }),
    enabled: !!(debounced.roomTypeId && debounced.checkIn),
  });

  const [adding, setAdding] = useState(false);
  const [nr, setNr] = useState({
    label: '',
    roomTypeId: '',
    model: 'percent' as CommissionModel,
    value: '15',
    stack: false,
    validFrom: meta?.today ?? '',
    validTo: '',
  });
  const add = useAction(
    () =>
      api.post(`/channels/${c.id}/commission-rules`, {
        label: nr.label,
        roomTypeId: nr.roomTypeId || null,
        model: nr.model,
        value:
          nr.model === 'percent'
            ? Math.round(Number(nr.value.replace(',', '.')) * 100)
            : parseRupiah(nr.value),
        base: 'room',
        stack: nr.stack,
        validFrom: nr.validFrom,
        validTo: nr.validTo || null,
      }),
    () => {
      setAdding(false);
      flash(t('cm.comm.added'));
    },
  );

  const simText = (tt: TFn) => {
    if (!out) return '…';
    if (out.source === 'none') return tt('cm.comm.simNone');
    const b = out.base!;
    const specific = b.roomTypeId
      ? tt('cm.comm.simSpecific', { type: typeName(b.roomTypeId) })
      : tt('cm.comm.simGeneral');
    const stacked = out.stacked
      .map((s) =>
        tt('cm.comm.simStack', { label: s.label || tt('cm.comm.program'), pct: formatPct(s.value) }),
      )
      .join('');
    const total = out.pctBp != null ? tt('cm.comm.simTotalEq', { pct: formatPct(out.pctBp) }) : '';
    return tt('cm.comm.simRule', {
      rule: ruleValue(tt, b),
      specific,
      stacked,
      total,
      amount: formatRp(out.amount),
      received: formatRp(out.received),
    });
  };

  return (
    <>
      <div className="scroll-x">
        <table className="tbl" style={{ minWidth: 560 }}>
          <thead>
            <tr>
              <th>{t('cm.comm.rule')}</th>
              <th>{t('cm.comm.scope')}</th>
              <th>{t('cm.comm.valid')}</th>
              <th>{t('cm.comm.base')}</th>
            </tr>
          </thead>
          <tbody>
            {c.commissionRules.length === 0 && (
              <tr>
                <td colSpan={4} className="empty">
                  {t('cm.comm.empty')}
                </td>
              </tr>
            )}
            {c.commissionRules.map((r) => (
              <tr key={r.id}>
                <td style={{ fontWeight: 600 }}>{ruleValue(t, r)}</td>
                <td style={{ color: 'var(--ink-2)' }}>
                  {r.label && r.stack ? `${r.label} · ` : ''}
                  {typeName(r.roomTypeId)}
                </td>
                <td style={{ color: 'var(--ink-2)' }}>
                  {fmtDayMonthYear(r.validFrom)} – {r.validTo ? fmtDayMonthYear(r.validTo) : ''}
                </td>
                <td className="muted">{r.base === 'room' ? t('cm.comm.baseRoom') : t('cm.comm.baseTax')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="stack" style={{ borderRadius: 16, background: 'var(--soft)', padding: 14, gap: 10 }}>
        <div style={{ fontSize: 13, fontWeight: 600 }}>{t('cm.comm.sim')}</div>
        <div
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}
        >
          <label className="field" style={{ fontSize: 12 }}>
            {t('cm.comm.simType')}
            <select
              className="fld"
              value={sim.roomTypeId}
              onChange={(e) => setSim({ ...sim, roomTypeId: e.target.value })}
            >
              {types.map((ty) => (
                <option key={ty.id} value={ty.id}>
                  {ty.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field" style={{ fontSize: 12 }}>
            {t('cm.comm.simCheckin')}
            <input
              className="fld"
              type="date"
              value={sim.checkIn}
              onChange={(e) => setSim({ ...sim, checkIn: e.target.value })}
            />
          </label>
          <label className="field" style={{ fontSize: 12 }}>
            {t('cm.comm.simTotal')}
            <input
              className="fld"
              inputMode="numeric"
              value={formatNumber(parseRupiah(sim.total))}
              onChange={(e) => setSim({ ...sim, total: e.target.value })}
            />
          </label>
        </div>
        <div role="status" style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--ink-2)' }}>
          {simText(t)}
        </div>
      </div>
      {canEdit && !adding && (
        <button
          type="button"
          className="btn btn-sm btn-soft"
          style={{ alignSelf: 'flex-start', height: 40 }}
          onClick={() => setAdding(true)}
        >
          {t('cm.comm.add')}
        </button>
      )}
      {adding && (
        <div
          className="stack"
          style={{ gap: 10, border: '1px solid var(--line)', borderRadius: 16, padding: 14 }}
        >
          <div className="form-grid">
            <label className="field">
              {t('cm.comm.label')}
              <input
                className="fld"
                value={nr.label}
                placeholder={t('cm.comm.labelPlaceholder')}
                onChange={(e) => setNr({ ...nr, label: e.target.value })}
              />
            </label>
            <label className="field">
              {t('cm.comm.simType')}
              <select
                className="fld"
                value={nr.roomTypeId}
                onChange={(e) => setNr({ ...nr, roomTypeId: e.target.value })}
              >
                <option value="">{t('cm.comm.allTypes')}</option>
                {types.map((ty) => (
                  <option key={ty.id} value={ty.id}>
                    {ty.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {t('cm.comm.model')}
              <select
                className="fld"
                value={nr.model}
                onChange={(e) => setNr({ ...nr, model: e.target.value as CommissionModel })}
              >
                <option value="percent">{t('cm.comm.model.percent')}</option>
                <option value="fixed_per_booking">{t('cm.comm.model.fixed_per_booking')}</option>
                <option value="fixed_per_night">{t('cm.comm.model.fixed_per_night')}</option>
                <option value="net_rate">{t('cm.comm.model.net_rate')}</option>
              </select>
            </label>
            <label className="field">
              {nr.model === 'percent' ? t('cm.comm.valuePct') : t('cm.comm.valueRp')}
              <input
                className="fld"
                inputMode="decimal"
                value={nr.value}
                onChange={(e) => setNr({ ...nr, value: e.target.value })}
              />
            </label>
            <label className="field">
              {t('cm.comm.validFrom')}
              <input
                className="fld"
                type="date"
                value={nr.validFrom}
                onChange={(e) => setNr({ ...nr, validFrom: e.target.value })}
              />
            </label>
            <label className="field">
              {t('cm.comm.validTo')}
              <input
                className="fld"
                type="date"
                value={nr.validTo}
                onChange={(e) => setNr({ ...nr, validTo: e.target.value })}
              />
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={nr.stack}
              onChange={(e) => setNr({ ...nr, stack: e.target.checked })}
            />
            <span>{t('cm.comm.stack')}</span>
          </label>
          <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAdding(false)}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={add.isPending || !nr.validFrom}
              onClick={() => add.mutate(undefined)}
            >
              {t('cm.comm.saveRule')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
