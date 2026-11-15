// Statistics (`/stats`): a ledger of what the server counted. Everything shown is a field of `Stats` — the only
// arithmetic here is the sum of the week (and the heights of its bars).
import {
  modeLabel,
  queueLine,
  verdictCopy,
  type DayStat,
  type MeResponse,
  type Stats,
  type Verdict,
} from '@words/core';
import { useMeQuery, useStatsQuery } from '../api/queries';
import { ErrorState } from '../components/states/ErrorState';
import { Skeleton, SkeletonGroup } from '../components/states/Skeleton';
import { StageBar } from '../components/stats/StageBar';
import { StatRow } from '../components/stats/StatRow';
import { WeekBars } from '../components/stats/WeekBars';
import { cx } from '../lib/cx';
import { S } from '../strings';
import styles from './StatsScreen.module.css';

const VERDICTS: readonly Verdict[] = ['correct', 'almost', 'wrong'];
const SKELETON_ROWS = [96, 132, 40, 48, 220, 148];

/** The mark and the name of a verdict, from the shared copy — the marks the bot's /stats shows. */
const markOf = (verdict: Verdict) =>
  verdictCopy({ verdict, revealed: false, reason: null, transliterated: false, articleMismatch: false, umlautMissing: false });

/** Right · almost · wrong of one day. */
function VerdictCounts({ day }: { day: DayStat }) {
  return (
    <ul className={styles.verdicts}>
      {VERDICTS.map((verdict) => {
        const mark = markOf(verdict);
        return (
          <li key={verdict} className={styles.verdict}>
            <span aria-hidden="true">{mark.emoji}</span>
            <span className="vh">{mark.title}</span>
            <span className={cx('word', styles.figure)}>{day[verdict]}</span>
          </li>
        );
      })}
    </ul>
  );
}

function StatsSkeleton() {
  return (
    <SkeletonGroup className={styles.ledger}>
      {SKELETON_ROWS.map((width) => (
        <div key={width} className={styles.skeletonRow}>
          <Skeleton width={72} height={12} />
          <Skeleton width={width} height={18} />
        </div>
      ))}
    </SkeletonGroup>
  );
}

function Ledger({ stats, me }: { stats: Stats; me: MeResponse | undefined }) {
  const weekAnswers = stats.week.reduce((sum, day) => sum + day.answers, 0);

  return (
    <>
      <dl className={styles.ledger}>
        <StatRow label={S.stats.today} value={S.stats.todayAnswers(stats.today.answers)}>
          <VerdictCounts day={stats.today} />
        </StatRow>
        <StatRow label={S.stats.streak} value={S.stats.streakValue(stats.streakDays)} />
        <StatRow label={S.stats.week} value={weekAnswers}>
          <WeekBars week={stats.week} />
        </StatRow>
        <StatRow label={S.stats.cards} value={stats.totalCards}>
          <StageBar stages={stats.stages} />
        </StatRow>
        <StatRow label={S.stats.queue} value={queueLine(stats)} stacked />
        <StatRow
          label={S.stats.allTime}
          value={S.stats.allTimeValue(stats.allTime.answers)}
          note={stats.accuracy === null ? null : S.stats.accuracy(stats.accuracy)}
        />
      </dl>
      {me !== undefined && <p className={styles.footer}>{S.stats.mode(modeLabel(me.settings.mode, me.user.foreignLang, me.user.nativeLang))}</p>}
    </>
  );
}

export function StatsScreen() {
  const stats = useStatsQuery();
  const me = useMeQuery().data;

  return (
    <div className="screen">
      <h1 className="title">{S.stats.title}</h1>
      {stats.data !== undefined ? (
        <Ledger stats={stats.data} me={me} />
      ) : stats.isError ? (
        <ErrorState error={stats.error} busy={stats.isFetching} onAction={() => void stats.refetch()} />
      ) : (
        <StatsSkeleton />
      )}
    </div>
  );
}
