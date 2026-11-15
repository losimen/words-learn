import type { ComponentType } from 'react';
import { Link, useLocation } from 'wouter';
import { haptic } from '../env/telegram';
import { cx } from '../lib/cx';
import { S } from '../strings';
import { IconSettings, IconStats, IconTrain, IconWords } from './icons';
import styles from './TabBar.module.css';

interface Tab {
  path: string;
  label: string;
  Icon: ComponentType;
  /** further paths that belong to this tab, by their first segment: the modules live under the learning hub */
  sections?: readonly string[];
}

const TABS: ReadonlyArray<Tab> = [
  { path: '/', label: S.tabs.train, Icon: IconTrain, sections: ['/modules'] },
  { path: '/words', label: S.tabs.words, Icon: IconWords },
  { path: '/stats', label: S.tabs.stats, Icon: IconStats },
  { path: '/settings', label: S.tabs.settings, Icon: IconSettings },
];

/** The tab of `current`: the path itself, or a path inside one of its sections (/modules/modal-verbs/forms). */
export function isTabActive({ path, sections = [] }: Tab, current: string): boolean {
  if (current === path) return true;
  return sections.some((section) => current === section || current.startsWith(`${section}/`));
}

export function TabBar() {
  const [current] = useLocation();
  return (
    <nav className={styles.bar}>
      <ul className={styles.tabs}>
        {TABS.map((tab) => {
          const { path, label, Icon } = tab;
          const active = isTabActive(tab, current);
          return (
            <li key={path} className={styles.item}>
              <Link
                href={path}
                className={cx(styles.tab, active && styles.active)}
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  if (!active) haptic('selection');
                }}
              >
                <Icon />
                <span className={styles.label}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
