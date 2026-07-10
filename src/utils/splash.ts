import { emit } from '@tauri-apps/api/event';

/**
 * Broadcast a startup status message to the splash window.
 *
 * The splash window (splash.html) listens for the "splash-status" event and
 * renders `payload.message` in real time, giving an IDEA-style startup
 * progress display. Failures are swallowed so status updates never break
 * the boot sequence (e.g. when running outside the Tauri runtime).
 */
export function setSplashStatus(message: string): void {
  emit('splash-status', { message }).catch(() => {
    /* ignore: status display is best-effort */
  });
}
