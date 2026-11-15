// The list of learning modules (`/modules`). The same cards are the modules block of the learning hub.
import { useModuleTopicsQuery } from '../api/queries';
import { ErrorState } from '../components/states/ErrorState';
import { Skeleton } from '../components/states/Skeleton';
import { ModuleList } from '../components/modules/ModuleList';
import { S } from '../strings';
import styles from './ModulesScreen.module.css';

export function ModulesScreen() {
  const topics = useModuleTopicsQuery();
  return (
    <div className="screen">
      <h1 className="title">{S.modules.title}</h1>
      <div className={styles.list}>
        {topics.data !== undefined ? (
          <ModuleList topics={topics.data.topics} />
        ) : topics.isError ? (
          <ErrorState error={topics.error} busy={topics.isFetching} onAction={() => void topics.refetch()} />
        ) : (
          <div aria-hidden="true">
            <Skeleton height={112} className={styles.skeleton} />
          </div>
        )}
      </div>
    </div>
  );
}
