// Not signed in (a browser): what the product is and how to get in. Rendered on every path.
import { useId, useState } from 'react';
import { useConfigQuery } from '../api/queries';
import { useAuth } from '../auth/AuthProvider';
import { Button, ButtonLink } from '../components/Button';
import { ToastHost } from '../components/Toast';
import { Skeleton } from '../components/states/Skeleton';
import { cx } from '../lib/cx';
import { S } from '../strings';
import styles from './LandingScreen.module.css';

/** While the bot is unknown (disabled, or still starting right after a deploy) the config is asked again for this long. */
const CONFIG_POLL_MS = 60_000;

export function LandingScreen() {
  const auth = useAuth();
  const howId = useId();
  const [pollUntil] = useState(() => Date.now() + CONFIG_POLL_MS);
  const config = useConfigQuery({ pollUntil });
  const [retrying, setRetrying] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const botUsername = config.data?.botUsername ?? null;

  const retry = (): void => {
    setRetrying(true);
    void config.refetch().finally(() => setRetrying(false));
  };

  const devLogin = (): void => {
    setSigningIn(true);
    void auth.devLogin().finally(() => setSigningIn(false));
  };

  return (
    <>
      <main className={cx('screen', styles.landing)}>
        <h1 className="word wordmark">{S.appName}</h1>
        <p className={styles.tagline}>{S.landing.tagline}</p>

        {auth.notice !== null && (
          <p className={styles.notice} role="alert">
            {auth.notice}
          </p>
        )}

        <section className={styles.how} aria-labelledby={howId}>
          <h2 id={howId} className="caps">
            {S.landing.howTitle}
          </h2>
          <ol className={styles.steps}>
            {S.landing.steps.map((step, index) => (
              <li key={step} className={styles.step}>
                <span className={cx('word', styles.number)} aria-hidden="true">
                  {index + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </section>

        <div className={styles.actions}>
          {botUsername !== null ? (
            <ButtonLink variant="primary" block href={`https://t.me/${botUsername}?start=web`} target="_blank" rel="noopener noreferrer">
              {S.landing.openBot}
            </ButtonLink>
          ) : config.isPending ? (
            <Skeleton height={48} className={styles.buttonSkeleton} />
          ) : (
            <div className={styles.unavailable}>
              <p>{S.landing.botUnavailable}</p>
              <Button className={styles.retry} busy={retrying} onClick={retry}>
                {S.common.retry}
              </Button>
            </div>
          )}
          {config.data?.devAuth === true && (
            <Button block busy={signingIn} onClick={devLogin}>
              {S.landing.devLogin}
            </Button>
          )}
        </div>
      </main>
      <ToastHost placement="fixed" />
    </>
  );
}
