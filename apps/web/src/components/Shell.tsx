// The frame of the signed-in app: one scrolling column, the toast, the tab bar.
import { useEffect, type ReactNode } from 'react';
import { useLocation } from 'wouter';
import { startViewport, useKeyboardOpen } from '../env/viewport';
import styles from './Shell.module.css';
import { TabBar } from './TabBar';
import { ToastHost } from './Toast';

export function Shell({ children }: { children: ReactNode }) {
  const [path] = useLocation();
  const keyboardOpen = useKeyboardOpen();

  // --app-height follows the visual viewport, so the column always fits what is actually visible.
  useEffect(() => startViewport(), []);

  return (
    <div className={styles.shell}>
      {/* keyed by the path: a tab change starts at the top and fades in */}
      <main key={path} className={styles.main}>
        {children}
      </main>
      <ToastHost />
      {/* While the keyboard is open every pixel belongs to the field; the tab bar comes back when it closes. */}
      {!keyboardOpen && <TabBar />}
    </div>
  );
}
