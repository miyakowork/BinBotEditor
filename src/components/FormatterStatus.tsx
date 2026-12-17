export type FormatFeedback = {
  tone: 'progress' | 'success' | 'info' | 'error';
  message: string;
} | null;

interface FormatterStatusProps {
  status: FormatFeedback;
}

const toneClass = {
  progress: 'text-muted-foreground',
  success: 'text-foreground',
  info: 'text-muted-foreground',
  error: 'text-destructive',
};

function FormatterStatus({ status }: FormatterStatusProps) {
  if (!status) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`shrink-0 border-b border-border bg-card px-3 py-1.5 font-mono text-[10.5px] ${toneClass[status.tone]}`}
    >
      {status.message}
    </div>
  );
}

export default FormatterStatus;
