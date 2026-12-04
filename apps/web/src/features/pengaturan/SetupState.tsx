import { useNavigate } from '@tanstack/react-router';
import { StateCard } from '../../components/ui';
import { useI18n } from '../../i18n';
import type { MsgKey } from '../../i18n/dict';

/** Shown where a page needs room types + quota before it can say anything useful. */
export function SetupState({
  title = 'empty.setup.title',
  body = 'empty.setup.body',
}: { title?: MsgKey; body?: MsgKey }) {
  const { t } = useI18n();
  const nav = useNavigate();
  return (
    <StateCard
      kind="empty"
      title={t(title)}
      body={t(body)}
      action={{
        label: t('empty.setup.action'),
        onClick: () => nav({ to: '/pengaturan', search: { tab: 'types' } }),
      }}
    />
  );
}
