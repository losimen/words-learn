// Words (`/words`): the list with its search, and the doors to everything that can be done with a card —
// add (one or many), look at, edit, delete, undo an add.
import { DEFAULT_FOREIGN_LANG, DEFAULT_NATIVE_LANG, DEFAULT_TIMEZONE, STAGE_COPY, type CardDto, type Stage } from '@words/core';
import { useEffect, useState, type ReactNode } from 'react';
import { useLocation, useSearch } from 'wouter';
import { useCardsQuery, useMeQuery } from '../api/queries';
import { Button } from '../components/Button';
import { EmptyState } from '../components/states/EmptyState';
import { ErrorState } from '../components/states/ErrorState';
import { Skeleton, SkeletonGroup } from '../components/states/Skeleton';
import { AddSheet } from '../components/words/AddSheet';
import { CardRow } from '../components/words/CardRow';
import { CardSheet } from '../components/words/CardSheet';
import { SearchField } from '../components/words/SearchField';
import { StageDot } from '../components/words/StageDot';
import { UndoBanner } from '../components/words/UndoBanner';
import { cx } from '../lib/cx';
import { S } from '../strings';
import styles from './WordsScreen.module.css';

const STAGES: readonly Stage[] = ['new', 'learning', 'learned'];
const SKELETON_ROWS = [62, 48, 70, 40, 56, 66];

function ListSkeleton() {
  return (
    <SkeletonGroup className={styles.skeleton}>
      {SKELETON_ROWS.map((width) => (
        <div key={width} className={styles.skeletonRow}>
          <Skeleton width={`${width}%`} height={18} />
          <Skeleton width={`${width - 22}%`} height={12} />
        </div>
      ))}
    </SkeletonGroup>
  );
}

export function WordsScreen() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const wantsAdd = new URLSearchParams(search).get('add') === '1';

  const me = useMeQuery().data;
  const foreignLang = me?.user.foreignLang ?? DEFAULT_FOREIGN_LANG;
  const nativeLang = me?.user.nativeLang ?? DEFAULT_NATIVE_LANG;

  const [query, setQuery] = useState('');
  const cards = useCardsQuery(query);
  const [adding, setAdding] = useState(wantsAdd);
  const [opened, setOpened] = useState<CardDto | null>(null);

  // `/words?add=1` is a one-time instruction ("add words" elsewhere in the app), not a state of this screen:
  // once it has opened the sheet it leaves the address, so that closing the sheet or reloading does not repeat it.
  useEffect(() => {
    if (!wantsAdd) return;
    setAdding(true);
    navigate('/words', { replace: true });
  }, [navigate, wantsAdd]);

  const list = cards.data;
  const total = list?.total ?? 0;
  /** nothing at all yet — as opposed to a search without hits */
  const noCards = list !== undefined && total === 0 && list.query === '' && query === '';

  let body: ReactNode;
  if (list === undefined) {
    body = cards.isError ? <ErrorState error={cards.error} busy={cards.isFetching} onAction={() => void cards.refetch()} /> : <ListSkeleton />;
  } else if (noCards) {
    body = (
      <EmptyState
        title={S.words.emptyTitle}
        body={S.words.emptyBody}
        action={
          <Button variant="primary" onClick={() => setAdding(true)}>
            {S.words.emptyAction}
          </Button>
        }
      />
    );
  } else if (total === 0) {
    body = <p className={styles.nothing}>{S.words.nothingFound(list.query || query)}</p>;
  } else {
    body = (
      <>
        <p className={styles.legend}>
          <span>{S.words.legendLabel}</span>
          {STAGES.map((stage) => (
            <span key={stage} className={styles.legendItem}>
              <StageDot stage={stage} decorative />
              {STAGE_COPY[stage].one}
            </span>
          ))}
        </p>
        <ul className={styles.list}>
          {list.items.map((card) => (
            <CardRow key={card.id} card={card} foreignLang={foreignLang} nativeLang={nativeLang} onOpen={setOpened} />
          ))}
        </ul>
        <p className={styles.shown}>{S.words.shown(list.items.length, total)}</p>
        {cards.hasNextPage && (
          <Button block busy={cards.isFetchingNextPage} onClick={() => void cards.fetchNextPage()}>
            {S.common.more}
          </Button>
        )}
      </>
    );
  }

  return (
    <div className={cx('screen', styles.words)}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <h1 className="title">{S.words.title}</h1>
          {list !== undefined && <p className={styles.count}>{S.words.count(total)}</p>}
        </div>
        {/* one filled action per view: on the empty page it is the invitation below */}
        <Button variant={noCards ? 'secondary' : 'primary'} className={styles.add} onClick={() => setAdding(true)}>
          {S.words.add}
        </Button>
      </header>

      <SearchField onQuery={setQuery} />
      <UndoBanner />

      {/* while another search is on its way the previous list stays, dimmed */}
      <div className={cx(styles.body, cards.isPlaceholderData && styles.stale)} aria-busy={cards.isPlaceholderData || undefined}>
        {body}
      </div>

      {adding && <AddSheet foreignLang={foreignLang} nativeLang={nativeLang} onClose={() => setAdding(false)} />}
      {opened !== null && (
        <CardSheet
          key={opened.id}
          card={opened}
          foreignLang={foreignLang}
          nativeLang={nativeLang}
          timezone={me?.user.timezone ?? DEFAULT_TIMEZONE}
          onClose={() => setOpened(null)}
        />
      )}
    </div>
  );
}
