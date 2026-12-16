export type FormatFeedback = {
  tone: 'progress' | 'success' | 'info' | 'error';
  message: string;
} | null;

interface FormatterStatusProps {
  status: FormatFeedback;
}

const toneClass = {
  progress: 'text-accent-foreground',
  success: 'text-emerald-700 dark:text-emerald-400',
  info: 'text-muted-foreground',
  error: 'text-destructive',
};

function FormatterStatus({ status }: FormatterStatusProps) {
  if (!status) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`shrink-0 border-b border-primary/20 bg-primary/5 px-3 py-1.5 text-[11px] ${toneClass[status.tone]}`}
    >
      {status.message}
    </div>
  );
}

export default FormatterStatus;
