// Reader chrome: top/bottom bars + toc / bookmarks / annotations / settings
// panels. Shown on center tap, hidden while reading.

import { useNavigate } from '@solidjs/router';
import {
  VsArrowLeft,
  VsBookmark,
  VsChecklist,
  VsChevronLeft,
  VsChevronRight,
  VsCloudDownload,
  VsEdit,
  VsListOrdered,
  VsNote,
  VsSearch,
  VsSettingsGear,
} from 'solid-icons/vs';
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  on,
  onCleanup,
  onMount,
  Show,
  type Resource,
} from 'solid-js';
import toast from 'solid-toast';

import { markerApi } from '../api';
import type {
  Annotation,
  BookDetail,
  Bookmark,
  BookFormat,
  Chapter,
} from '../api/types';
import { isOnline, OfflineBanner } from '../components/OfflineBanner';
import { ReaderSettingRows } from '../components/settings/ReaderSettingRows';
import { Button, EmptyState, Input, Modal, Spinner } from '../components/ui';
import { useI18n } from '../i18n';
import type { DictKey } from '../i18n/zh-CN';
import { formatPercent } from '../utils/format';
import { apiErrorMessage } from '../utils/toast';
import { isTextEntryTarget } from './gestures';
import { NoteEditorModal } from './NoteEditor';
import OfflinePanel from './OfflinePanel';
import { bookSupportsSearch, searchJumpTarget } from './searchJump';
import SearchPanel from './SearchPanel';
import type { ReaderNavigator } from './types';

export interface ChromeProps {
  annotations: Resource<Annotation[]>;
  book: BookDetail;
  bookmarks: Resource<Bookmark[]>;
  currentPosition: () => null | { locator: string; percent: number };
  navigator: () => null | ReaderNavigator;
  onRetryReconnect: () => void;
  percent: () => number;
  reconnecting: () => boolean;
  refetchAnnotations: () => void;
  refetchBookmarks: () => void;
  visible: () => boolean;
  /** 自动重连已放弃：横幅变为手动重连入口 */
  wsGaveUp: () => boolean;
}

type Panel =
  | 'annotations'
  | 'bookmarks'
  | 'offline'
  | 'search'
  | 'settings'
  | 'toc'
  | null;

const Chrome = (props: ChromeProps) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [panel, setPanel] = createSignal<Panel>(null);

  const open = (next: Exclude<Panel, null>) => setPanel(next);
  // 底栏翻页按钮：与键盘/点击分区同语义，chrome 保持展开便于连续翻页
  const flipPage = (dir: -1 | 1) => {
    props.navigator()?.flipPage(dir);
  };
  const jump = (fn: (nav: ReaderNavigator) => void) => {
    const nav = props.navigator();
    if (nav) fn(nav);
    setPanel(null);
  };

  // Ctrl/Cmd+F 唤出书内搜索（替代浏览器页内查找，pdf 无文本层不接管）；
  // 焦点在输入框时放行原生行为。面板是独立 Modal，chrome 隐藏时也可唤出
  onMount(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 'f' &&
        bookSupportsSearch(props.book.format) &&
        !isTextEntryTarget(event.target)
      ) {
        event.preventDefault();
        open('search');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    onCleanup(() => {
      window.removeEventListener('keydown', onKeyDown);
    });
  });

  return (
    <>
      {/* reconnecting hint is always visible, even with chrome hidden.
          Offline state is already indicated by the offline banner. */}
      <Show when={props.reconnecting() && isOnline()}>
        <div class="bg-fg/70 text-bg safe-top absolute top-0 left-0 z-30 w-full py-1 text-center text-xs">
          {t('readerReconnecting')}
        </div>
      </Show>
      {/* 自动重连放弃：横幅变为可点击的手动重连入口 */}
      <Show when={props.wsGaveUp() && isOnline()}>
        <button
          class="bg-fg/70 text-bg hover:bg-fg/85 safe-top absolute top-0 left-0 z-30 w-full cursor-pointer py-1 text-center text-xs underline-offset-2 hover:underline"
          onClick={() => {
            props.onRetryReconnect();
          }}
        >
          {t('readerReconnectManual')}
        </button>
      </Show>

      <OfflineBanner class="safe-top absolute top-0 left-0 z-30" />

      <Show when={props.visible()}>
        {/* top bar */}
        <div class="safe-top rs-fade-in border-edge bg-surface/95 absolute top-0 left-0 z-20 w-full border-b backdrop-blur">
          <div class="flex h-12 items-center gap-2 px-3">
            <button
              aria-label={t('readerExit')}
              class="text-muted hover:bg-page hover:text-ink flex size-9 cursor-pointer items-center justify-center rounded"
              onClick={() => {
                navigate(`/book/${props.book.book_id}`);
              }}
              type="button"
            >
              <VsArrowLeft class="size-5" />
            </button>
            <div class="min-w-0 flex-1 truncate text-sm font-medium">
              {props.book.title}
            </div>
            {/* 书内全文搜索：txt 精确到字符、epub 到章节；pdf 暂不支持 */}
            <Show when={bookSupportsSearch(props.book.format)}>
              <button
                aria-label={t('readerSearch')}
                class="text-muted hover:bg-page hover:text-ink flex size-9 cursor-pointer items-center justify-center rounded"
                onClick={() => open('search')}
                type="button"
              >
                <VsSearch class="size-5" />
              </button>
            </Show>
            <button
              aria-label={t('offlineCache')}
              class="text-muted hover:bg-page hover:text-ink flex size-9 cursor-pointer items-center justify-center rounded"
              onClick={() => open('offline')}
              type="button"
            >
              <VsCloudDownload class="size-5" />
            </button>
            {/* 定宽右对齐：百分比位数变化（0.8% → 100.0%）时不抖动；
                leading-none 消除不同机型字体行高度量差导致的垂直偏移 */}
            <div class="text-muted min-w-12 pr-1 text-right text-xs leading-none tabular-nums">
              {t('progressPercent', {
                percent: formatPercent(props.percent()),
              })}
            </div>
          </div>
        </div>

        {/* bottom bar */}
        <div class="safe-bottom rs-fade-in border-edge bg-surface/95 absolute bottom-0 left-0 z-20 w-full border-t backdrop-blur">
          <div class="flex h-14 items-stretch px-2">
            <FlipButton
              icon={<VsChevronLeft class="size-6" />}
              label={t('readerPrevPage')}
              onClick={() => {
                flipPage(-1);
              }}
            />
            <BarButton
              icon={<VsListOrdered class="size-5" />}
              label={t('readerToc')}
              onClick={() => open('toc')}
            />
            <BarButton
              icon={<VsBookmark class="size-5" />}
              label={t('readerBookmarks')}
              onClick={() => open('bookmarks')}
            />
            <BarButton
              icon={<VsNote class="size-5" />}
              label={t('readerAnnotations')}
              onClick={() => open('annotations')}
            />
            <BarButton
              icon={<VsSettingsGear class="size-5" />}
              label={t('readerSettings')}
              onClick={() => open('settings')}
            />
            <FlipButton
              icon={<VsChevronRight class="size-6" />}
              label={t('readerNextPage')}
              onClick={() => {
                flipPage(1);
              }}
            />
          </div>
        </div>
      </Show>

      <TocPanel
        book={props.book}
        currentChapterPosition={() =>
          props.navigator()?.currentChapterPosition() ?? null
        }
        onClose={() => setPanel(null)}
        onJump={position => {
          jump(nav => {
            void nav.jumpToChapter(position);
          });
        }}
        open={panel() === 'toc'}
      />
      <BookmarksPanel
        book={props.book}
        bookmarks={props.bookmarks}
        currentPosition={props.currentPosition}
        onClose={() => setPanel(null)}
        onJump={locator => {
          jump(nav => {
            void nav.jumpToLocator(locator);
          });
        }}
        open={panel() === 'bookmarks'}
        refetch={props.refetchBookmarks}
      />
      <AnnotationsPanel
        annotations={props.annotations}
        book={props.book}
        currentPosition={props.currentPosition}
        onClose={() => setPanel(null)}
        onJump={locator => {
          jump(nav => {
            void nav.jumpToLocator(locator);
          });
        }}
        open={panel() === 'annotations'}
        refetch={props.refetchAnnotations}
      />
      <OfflinePanel
        book={props.book}
        currentPosition={props.currentPosition}
        onClose={() => setPanel(null)}
        open={panel() === 'offline'}
      />
      {/* 命中跳转：txt 走 locator（纯数字串）、epub 走章节，均入串行跳转链，
          永不 reject（R1 同款修法） */}
      <SearchPanel
        book={props.book}
        onClose={() => setPanel(null)}
        onJump={match => {
          // 先换算目标再入跳转链（避免在链内读取响应式 props）
          const target = searchJumpTarget(props.book, match);
          jump(nav => {
            if (!target) return;
            if (target.kind === 'chapter') {
              void nav.jumpToChapter(target.position);
            } else {
              void nav.jumpToLocator(target.locator);
            }
          });
        }}
        open={panel() === 'search'}
      />
      <SettingsPanel
        bookFormat={props.book.format}
        onClose={() => setPanel(null)}
        open={panel() === 'settings'}
      />
    </>
  );
};

export default Chrome;

// empty-string labels fall back to the percent display (label is optional)
const bookmarkTitle = (
  bookmark: Bookmark,
  t: (key: DictKey, params?: Record<string, number | string>) => string,
): string =>
  bookmark.label && bookmark.label.length > 0
    ? bookmark.label
    : t('progressPercent', { percent: formatPercent(bookmark.percent) });

// 书签/批注列表加载失败（服务端不可用且无缓存）：具体原因 + 重试入口，避免 Spinner 永挂
const ListError = (errorProps: {
  error: () => unknown;
  onRetry: () => void;
}) => {
  const { t } = useI18n();
  return (
    <div class="flex flex-col items-center gap-3 py-6">
      <p class="text-muted text-sm">{t('errorLoadFailed')}</p>
      <p class="text-muted text-xs break-words">
        {apiErrorMessage(errorProps.error(), t)}
      </p>
      <Button onClick={errorProps.onRetry} variant="ghost">
        {t('retry')}
      </Button>
    </div>
  );
};

// resource 未就绪时的占位：出错给重试，否则转圈
const ListPending = (pendingProps: {
  error: () => unknown;
  onRetry: () => void;
}) => (
  <Show
    fallback={
      <div class="flex justify-center py-6">
        <Spinner />
      </div>
    }
    when={pendingProps.error() !== undefined}
  >
    <ListError error={pendingProps.error} onRetry={pendingProps.onRetry} />
  </Show>
);

const BarButton = (buttonProps: {
  icon: import('solid-js').JSX.Element;
  label: string;
  onClick: () => void;
}) => (
  <button
    class="text-muted hover:bg-page hover:text-ink flex min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded px-1"
    onClick={() => {
      buttonProps.onClick();
    }}
    type="button"
  >
    {buttonProps.icon}
    <span class="text-xs">{buttonProps.label}</span>
  </button>
);

// 底栏两侧的章内翻页按钮（与键盘/点击分区同语义）
const FlipButton = (buttonProps: {
  icon: import('solid-js').JSX.Element;
  label: string;
  onClick: () => void;
}) => (
  <button
    aria-label={buttonProps.label}
    class="text-muted hover:bg-page hover:text-ink flex w-12 shrink-0 cursor-pointer items-center justify-center rounded"
    onClick={() => {
      buttonProps.onClick();
    }}
    type="button"
  >
    {buttonProps.icon}
  </button>
);

// ---------------------------------------------------------------------------
// toc
// ---------------------------------------------------------------------------

const TocPanel = (panelProps: {
  book: BookDetail;
  currentChapterPosition: () => null | number;
  onClose: () => void;
  onJump: (position: number) => void;
  open: boolean;
}) => {
  const { t } = useI18n();
  const [query, setQuery] = createSignal('');
  const keyword = () => query().trim().toLowerCase();
  // 当前章 = 按 position 升序的章节里最后一个 position <= 阅读位置的章节。
  // pdf outline 页码可能乱序，不做提前退出
  const currentChapter = createMemo(() => {
    const at = panelProps.currentChapterPosition();
    if (at === null) return null;
    let found: Chapter | null = null;
    for (const chapter of panelProps.book.chapters) {
      if (chapter.position <= at) found = chapter;
    }
    return found;
  });
  const filtered = () => {
    const kw = keyword();
    const chapters = panelProps.book.chapters;
    if (kw.length === 0) return chapters;
    return chapters.filter(chapter => chapter.title.toLowerCase().includes(kw));
  };

  // 关闭时清空搜索词（含跳转关闭路径——跳转不经过 onClose）：下次打开仍
  // 以当前章节定位为主视图
  createEffect(
    on(
      () => panelProps.open,
      (open, prevOpen) => {
        if (prevOpen && !open) setQuery('');
      },
    ),
  );

  // 打开面板时把当前章节滚到列表中部；搜索态下列表由关键词主导，不定位
  let listEl: HTMLUListElement | undefined;
  createEffect(() => {
    if (!panelProps.open || keyword().length > 0) return;
    const chapter = currentChapter();
    const list = listEl;
    if (chapter === null || list === undefined) return;
    const item = list.children[panelProps.book.chapters.indexOf(chapter)];
    if (!(item instanceof HTMLElement)) return;
    list.scrollTop =
      item.offsetTop - (list.clientHeight - item.offsetHeight) / 2;
  });

  return (
    <Modal
      onClose={panelProps.onClose}
      open={panelProps.open}
      title={t('readerToc')}
    >
      <Show
        fallback={<EmptyState text={t('noChapters')} />}
        when={panelProps.book.chapters.length > 0}
      >
        <div class="mb-2">
          <Input
            onInput={setQuery}
            placeholder={t('readerTocSearchPlaceholder')}
            value={query()}
          />
        </div>
        <Show
          fallback={<EmptyState text={t('readerSearchNoResults')} />}
          when={filtered().length > 0}
        >
          <ul class="relative max-h-[60vh] overflow-y-auto" ref={listEl}>
            <For each={filtered()}>
              {chapter => (
                <li>
                  <button
                    class={`hover:bg-page w-full cursor-pointer rounded px-2 py-2.5 text-left text-sm ${chapter === currentChapter() ? 'text-accent font-medium' : ''}`}
                    onClick={() => {
                      panelProps.onJump(chapter.position);
                    }}
                    type="button"
                  >
                    {chapter.title}
                  </button>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </Show>
    </Modal>
  );
};

// ---------------------------------------------------------------------------
// bookmarks
// ---------------------------------------------------------------------------

const BookmarksPanel = (panelProps: {
  book: BookDetail;
  bookmarks: Resource<Bookmark[]>;
  currentPosition: ChromeProps['currentPosition'];
  onClose: () => void;
  onJump: (locator: string) => void;
  open: boolean;
  refetch: () => void;
}) => {
  const { t } = useI18n();
  const [label, setLabel] = createSignal('');
  const [busy, setBusy] = createSignal(false);

  const add = async () => {
    const pos = panelProps.currentPosition();
    if (!pos || busy()) return;
    setBusy(true);
    try {
      await markerApi.addBookmark(
        panelProps.book.book_id,
        pos.locator,
        pos.percent,
        label() || undefined,
      );
      setLabel('');
      panelProps.refetch();
      toast.success(t('readerBookmarkAdded'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    try {
      await markerApi.removeBookmark(panelProps.book.book_id, id);
      panelProps.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('errorGeneric'));
    }
  };

  return (
    <Modal
      onClose={panelProps.onClose}
      open={panelProps.open}
      title={t('readerBookmarks')}
    >
      <div class="mb-3 flex gap-2">
        <Input
          class="flex-1"
          onInput={setLabel}
          placeholder={t('addBookmarkLabel')}
          value={label()}
        />
        <Button disabled={busy()} onClick={() => void add()}>
          {t('addBookmark')}
        </Button>
      </div>
      <Show
        fallback={
          <ListPending
            error={() => panelProps.bookmarks.error}
            onRetry={panelProps.refetch}
          />
        }
        when={panelProps.bookmarks()}
      >
        {list => (
          <Show
            fallback={<EmptyState text={t('noBookmarks')} />}
            when={list().length > 0}
          >
            <ul class="max-h-[50vh] overflow-y-auto">
              <For each={list()}>
                {bookmark => (
                  <li class="flex items-center gap-2">
                    <button
                      class="hover:bg-page min-w-0 flex-1 cursor-pointer truncate rounded px-2 py-2.5 text-left text-sm"
                      onClick={() => {
                        panelProps.onJump(bookmark.locator);
                      }}
                      type="button"
                    >
                      {bookmarkTitle(bookmark, t)}
                    </button>
                    <button
                      aria-label={t('delete')}
                      class="text-muted cursor-pointer rounded px-2 py-1 text-xs hover:text-red-700 dark:hover:text-red-400"
                      onClick={() => void remove(bookmark.id)}
                      type="button"
                    >
                      {t('delete')}
                    </button>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        )}
      </Show>
    </Modal>
  );
};

// ---------------------------------------------------------------------------
// annotations
// ---------------------------------------------------------------------------

const AnnotationsPanel = (panelProps: {
  annotations: Resource<Annotation[]>;
  book: BookDetail;
  currentPosition: ChromeProps['currentPosition'];
  onClose: () => void;
  onJump: (locator: string) => void;
  open: boolean;
  refetch: () => void;
}) => {
  const { t } = useI18n();
  const [draft, setDraft] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  // 正在编辑笔记的批注（有 content 的条目才可编辑）
  const [editing, setEditing] = createSignal<Annotation | null>(null);

  const add = async () => {
    const pos = panelProps.currentPosition();
    const content = draft().trim();
    if (!pos || !content || busy()) return;
    setBusy(true);
    try {
      await markerApi.addAnnotation(panelProps.book.book_id, {
        content,
        kind: 'note',
        start_locator: pos.locator,
        start_percent: pos.percent,
      });
      setDraft('');
      panelProps.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async (content: string) => {
    const target = editing();
    if (!target || busy()) return;
    setBusy(true);
    try {
      await markerApi.updateAnnotation(panelProps.book.book_id, target.id, {
        content,
      });
      setEditing(null);
      panelProps.refetch();
      toast.success(t('readerNoteSaved'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    try {
      await markerApi.removeAnnotation(panelProps.book.book_id, id);
      panelProps.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('errorGeneric'));
    }
  };

  return (
    <>
      <Modal
        onClose={panelProps.onClose}
        open={panelProps.open}
        title={t('readerAnnotations')}
      >
        <div class="mb-3">
          <textarea
            class="border-edge bg-surface text-ink focus:border-accent h-20 w-full rounded border px-3 py-2 text-sm outline-none"
            onInput={event => setDraft(event.currentTarget.value)}
            placeholder={t('readerNotePlaceholder')}
            value={draft()}
          />
          <div class="mt-2 flex justify-end">
            <Button
              disabled={busy() || !draft().trim()}
              onClick={() => void add()}
            >
              {t('readerSaveNote')}
            </Button>
          </div>
        </div>
        <Show
          fallback={
            <ListPending
              error={() => panelProps.annotations.error}
              onRetry={panelProps.refetch}
            />
          }
          when={panelProps.annotations()}
        >
          {list => (
            <Show
              fallback={<EmptyState text={t('noAnnotations')} />}
              when={list().length > 0}
            >
              <ul class="max-h-[50vh] space-y-2 overflow-y-auto">
                <For each={list()}>
                  {annotation => (
                    <li class="border-edge rounded border p-2">
                      <div class="text-muted flex items-center justify-between text-xs">
                        <span>
                          {annotation.kind === 'note'
                            ? t('kindNote')
                            : t('kindHighlight')}
                          {' · '}
                          {t('progressPercent', {
                            percent: formatPercent(annotation.start_percent),
                          })}
                        </span>
                        <span class="flex gap-2">
                          <button
                            class="hover:text-ink cursor-pointer"
                            onClick={() => {
                              panelProps.onJump(annotation.start_locator);
                            }}
                            type="button"
                          >
                            <VsChecklist class="size-4" />
                          </button>
                          <button
                            aria-label={t('delete')}
                            class="cursor-pointer hover:text-red-700 dark:hover:text-red-400"
                            onClick={() => void remove(annotation.id)}
                            type="button"
                          >
                            {t('delete')}
                          </button>
                        </span>
                      </div>
                      <Show when={annotation.excerpt}>
                        <p class="border-edge text-muted mt-1 border-l-2 pl-2 text-xs">
                          {annotation.excerpt}
                        </p>
                      </Show>
                      <Show when={annotation.content}>
                        <p class="mt-1 text-sm">{annotation.content}</p>
                      </Show>
                      <Show when={annotation.content !== null}>
                        <button
                          class="text-muted hover:text-ink mt-1 flex cursor-pointer items-center gap-1 text-xs"
                          onClick={() => setEditing(annotation)}
                          type="button"
                        >
                          <VsEdit class="size-3.5" />
                          {t('readerEditNote')}
                        </button>
                      </Show>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          )}
        </Show>
      </Modal>
      <NoteEditorModal
        busy={busy()}
        initial={editing()?.content ?? ''}
        onClose={() => setEditing(null)}
        onSave={content => void saveEdit(content)}
        open={editing() !== null}
        title={t('readerEditNote')}
      />
    </>
  );
};

// ---------------------------------------------------------------------------
// settings
// ---------------------------------------------------------------------------

const SettingsPanel = (panelProps: {
  bookFormat: BookFormat;
  onClose: () => void;
  open: boolean;
}) => {
  const { t } = useI18n();

  return (
    <Modal
      onClose={panelProps.onClose}
      open={panelProps.open}
      title={t('readerSettings')}
    >
      <div class="max-h-[60vh] overflow-y-auto pr-1">
        <ReaderSettingRows bookFormat={panelProps.bookFormat} />
      </div>
    </Modal>
  );
};
