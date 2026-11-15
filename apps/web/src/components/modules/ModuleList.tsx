// The module cards: one per learning module, each a link to its page. Used by the hub's block and the modules list.
import { GRAMMAR_COPY, type GrammarModuleCard } from '@words/core';
import { Link } from 'wouter';
import { cx } from '../../lib/cx';
import { S } from '../../strings';
import styles from './ModuleList.module.css';

export interface ModuleListProps {
  topics: readonly GrammarModuleCard[];
}

export function ModuleList({ topics }: ModuleListProps) {
  return (
    <ul className={styles.list}>
      {topics.map((topic) => (
        <li key={topic.id}>
          <ModuleCard topic={topic} />
        </li>
      ))}
    </ul>
  );
}

function ModuleCard({ topic }: { topic: GrammarModuleCard }) {
  const { answered, total } = topic.progress;
  const share = total === 0 ? 0 : Math.min(100, Math.round((answered / total) * 100));
  const weakest = topic.weak[0];
  return (
    <Link href={`/modules/${topic.id}`} className={styles.card}>
      <span className="caps">{GRAMMAR_COPY.moduleLabel(topic.number)}</span>
      <span className={cx('word', styles.title)}>{topic.title}</span>
      <span className={styles.subtitle}>{topic.subtitle}</span>
      <span className={styles.progress}>
        <span className={styles.bar} aria-hidden="true">
          <span className={styles.fill} style={{ width: `${share}%` }} />
        </span>
        <span className={styles.figure}>{GRAMMAR_COPY.progressLine(answered, total)}</span>
      </span>
      <span className={styles.words}>{S.modules.wordsCardLine(topic.words.added, topic.words.total)}</span>
      {weakest !== undefined && <span className={styles.weak}>{GRAMMAR_COPY.weakLine(weakest.verb, weakest.pronoun)}</span>}
      <span className={styles.chevron} aria-hidden="true">
        ›
      </span>
    </Link>
  );
}
