// 加载失败的兜底面板：具体原因 + 返回/重试（与 BookDetail 页的错误处理模式一致）。

import { VsWarning } from 'solid-icons/vs';
import { Show } from 'solid-js';

import { useI18n } from '../i18n';
import { isServerUnavailable } from '../offline/net';
import { apiErrorMessage } from '../utils/toast';
import { Button } from './ui';

export const LoadErrorPanel = (props: {
  /** 具体错误（resource.error 等）；undefined 时仅显示通用文案 */
  error?: unknown;
  onBack: () => void;
  onRetry: () => void;
}) => {
  const { t } = useI18n();
  return (
    <div class="flex flex-col items-center gap-4 py-16">
      <VsWarning class="text-muted size-8" />
      <p class="text-muted text-sm">{t('errorLoadFailed')}</p>
      <Show when={props.error !== undefined && props.error !== null}>
        <p class="text-muted max-w-md px-4 text-center text-xs break-words">
          {apiErrorMessage(props.error, t)}
        </p>
      </Show>
      <Show when={isServerUnavailable(props.error)}>
        <p class="text-muted max-w-md px-4 text-center text-xs">
          {t('errorUnavailableHint')}
        </p>
      </Show>
      <div class="flex gap-2">
        <Button onClick={props.onBack} type="button" variant="ghost">
          {t('back')}
        </Button>
        <Button onClick={props.onRetry} type="button">
          {t('retry')}
        </Button>
      </div>
    </div>
  );
};
