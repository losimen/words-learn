// Settings (`/settings`): the training mode, how the product works, the way to the bot, the account.
import { DEFAULT_FOREIGN_LANG, DEFAULT_NATIVE_LANG, MODE_ORDER, helpSections, modeHint, modeLabel, type Mode } from '@words/core';
import { useId, useState } from 'react';
import { reportMutationError, useConfigQuery, useMeQuery, useSetMode } from '../api/queries';
import { useAuth } from '../auth/AuthProvider';
import { Button, ButtonLink } from '../components/Button';
import { toast } from '../components/Toast';
import { IconPlus } from '../components/icons';
import { haptic, openTelegramLink } from '../env/telegram';
import { keepDashes } from '../lib/dashes';
import { S } from '../strings';
import styles from './SettingsScreen.module.css';

/** The way to the chat. Inside Telegram the client opens it itself; anywhere else this is an ordinary link. */
function BotSection({ username }: { username: string }) {
  const id = useId();
  const url = `https://t.me/${username}`;
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className="caps">
        {S.settings.botTitle}
      </h2>
      <p className={styles.text}>{S.settings.botBody}</p>
      <ButtonLink
        className={styles.action}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => {
          if (openTelegramLink(url)) event.preventDefault();
        }}
      >
        {S.settings.openBot(username)}
      </ButtonLink>
    </section>
  );
}

export function SettingsScreen() {
  const auth = useAuth();
  const me = useMeQuery().data;
  const config = useConfigQuery();
  const setMode = useSetMode();
  const id = useId();
  /** which of the two sign-out requests is in flight */
  const [leaving, setLeaving] = useState<'here' | 'everywhere' | null>(null);

  const foreignLang = me?.user.foreignLang ?? DEFAULT_FOREIGN_LANG;
  const nativeLang = me?.user.nativeLang ?? DEFAULT_NATIVE_LANG;
  // While the change is on its way the choice already shows; if it fails, the mark returns to the saved mode.
  const mode = setMode.isPending ? setMode.variables : me?.settings.mode;
  const botUsername = config.data?.botUsername ?? null;

  const chooseMode = (next: Mode): void => {
    if (setMode.isPending || next === me?.settings.mode) return;
    haptic('selection');
    setMode.mutate(next, { onSuccess: () => toast.show(S.settings.modeChanged), onError: reportMutationError });
  };

  const logout = (): void => {
    setLeaving('here');
    void auth.logout().finally(() => setLeaving(null));
  };

  const logoutEverywhere = (): void => {
    setLeaving('everywhere');
    auth
      .logoutEverywhere()
      .then(() => toast.show(S.settings.logoutAllDone), reportMutationError)
      .finally(() => setLeaving(null));
  };

  return (
    <div className="screen">
      <h1 className="title">{S.settings.title}</h1>

      <section className={styles.section} aria-labelledby={`${id}-mode`}>
        <h2 id={`${id}-mode`} className="caps">
          {S.settings.modeTitle}
        </h2>
        <div className={styles.rows} role="radiogroup" aria-labelledby={`${id}-mode`} aria-busy={setMode.isPending || undefined}>
          {MODE_ORDER.map((option) => (
            <label key={option} className={styles.option}>
              <input
                type="radio"
                name={`${id}-mode`}
                className={styles.radio}
                value={option}
                checked={mode === option}
                aria-labelledby={`${id}-${option}`}
                aria-describedby={`${id}-${option}-hint`}
                onChange={() => chooseMode(option)}
              />
              <span className={styles.optionText}>
                <span id={`${id}-${option}`} className={styles.optionLabel}>
                  {modeLabel(option, foreignLang, nativeLang)}
                </span>
                <span id={`${id}-${option}-hint`} className={styles.optionHint}>
                  {modeHint(option, foreignLang, nativeLang)}
                </span>
              </span>
            </label>
          ))}
        </div>
        <p className={styles.note}>{S.settings.modeNote}</p>
      </section>

      <section className={styles.section} aria-labelledby={`${id}-help`}>
        <h2 id={`${id}-help`} className="caps">
          {S.settings.helpTitle}
        </h2>
        <div className={styles.rows}>
          {helpSections(foreignLang).map((section) => (
            <details key={section.title} className={styles.help}>
              <summary className={styles.summary}>
                {section.title}
                <span className={styles.toggle}>
                  <IconPlus />
                </span>
              </summary>
              <p className={styles.helpBody}>{keepDashes(section.body)}</p>
            </details>
          ))}
        </div>
        {/* the helper keys are German only (see UmlautKeys) */}
        {foreignLang === 'de' && <p className={styles.note}>{S.settings.helpKeysTip}</p>}
      </section>

      {botUsername !== null && <BotSection username={botUsername} />}

      <section className={styles.section} aria-labelledby={`${id}-account`}>
        <h2 id={`${id}-account`} className="caps">
          {S.settings.accountTitle}
        </h2>
        {me !== undefined && <p className={styles.text}>{S.settings.account(me.user.firstName, me.user.username)}</p>}
        <div className={styles.actions}>
          {/* A Mini App would be signed in again by its next launch: there is nothing to leave. */}
          {!auth.inTelegram && (
            <Button className={styles.action} busy={leaving === 'here'} disabled={leaving !== null} onClick={logout}>
              {S.settings.logout}
            </Button>
          )}
          <Button variant="destructive" className={styles.action} busy={leaving === 'everywhere'} disabled={leaving !== null} onClick={logoutEverywhere}>
            {S.settings.logoutAll}
          </Button>
        </div>
        <p className={styles.note}>{S.settings.logoutAllHint}</p>
      </section>
    </div>
  );
}
