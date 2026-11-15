// The modules block of the learning hub: the module cards under the word training.
import { useModuleTopicsQuery } from '../../api/queries';
import { S } from '../../strings';
import { Skeleton } from '../states/Skeleton';
import { ModuleList } from './ModuleList';
import styles from './ModulesBlock.module.css';

export function ModulesBlock() {
  const topics = useModuleTopicsQuery();
  return (
    <section className={styles.block}>
      <h2 className="caps">{S.modules.title}</h2>
      {topics.data !== undefined ? (
        <ModuleList topics={topics.data.topics} />
      ) : topics.isError ? (
        // a quiet line, not an ErrorState: the word training above is the thing to use while this does not load
        <p className={styles.note}>{S.modules.loadFailed}</p>
      ) : (
        <div className={styles.skeleton} aria-hidden="true">
          <Skeleton height={112} className={styles.skeletonCard} />
        </div>
      )}
    </section>
  );
}
