import { eventMatchesAccel } from '../utils/shortcuts.ts';

/** Returning false to xterm preserves WebView clipboard events and lets
 * application tab navigation bubble. Plain Ctrl+C must still interrupt a job. */
export function terminalKeyAction(
  event: KeyboardEvent,
  mac: boolean,
  hasSelection: boolean,
  shortcuts: Record<string, string>,
): 'terminal' | 'native' | 'copy' | 'find' {
  if (event.isComposing || event.keyCode === 229) return 'terminal';
  if (eventMatchesAccel(event, shortcuts['next-tab']) || eventMatchesAccel(event, shortcuts['prev-tab'])) {
    return 'native';
  }
  const key = event.key.toLowerCase();
  if (eventMatchesAccel(event, shortcuts['terminal-find']) ||
      (mac && event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey && key === 'f')) return 'find';
  if (!event.altKey && !event.metaKey && event.ctrlKey && !mac) {
    if (key === 'v') return 'native';
    if (key === 'c' && event.shiftKey) return 'copy';
    if (key === 'c' && hasSelection) return 'native';
  }
  if (mac && event.metaKey && !event.altKey && !event.ctrlKey && (key === 'c' || key === 'v')) {
    return 'native';
  }
  return 'terminal';
}
