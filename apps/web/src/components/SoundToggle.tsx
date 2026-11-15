// The sound switch of the learning hub: one emoji button, 🔊 on / 🔇 off.
import { haptic } from '../env/telegram';
import { setSoundEnabled, useSoundEnabled } from '../lib/sound';
import { S } from '../strings';
import styles from './SoundToggle.module.css';

export function SoundToggle({ className }: { className?: string }) {
  const on = useSoundEnabled();
  return (
    <button
      type="button"
      className={className === undefined ? styles.toggle : `${styles.toggle} ${className}`}
      aria-pressed={on}
      aria-label={on ? S.sound.turnOff : S.sound.turnOn}
      onClick={() => {
        haptic('selection');
        setSoundEnabled(!on);
      }}
    >
      <span aria-hidden="true">{on ? '🔊' : '🔇'}</span>
      <span className={styles.label}>{on ? S.sound.on : S.sound.off}</span>
    </button>
  );
}
