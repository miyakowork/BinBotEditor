export type FormatFeedback = {
  tone: 'progress' | 'success' | 'info' | 'error';
  message: string;
} | null;

interface FormatterStatusProps {
  status: FormatFeedback;
}

const toneClass = {
  progress: 'text-violet-700 dark:text-violet-300',
  success: 'text-emerald-700 dark:text-emerald-400',
  info: 'text-gray-600 dark:text-gray-300',
  error: 'text-red-700 dark:text-red-400',
};

function FormatterStatus({ status }: FormatterStatusProps) {
  if (!status) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`shrink-0 border-b border-violet-200/70 bg-violet-50/70 px-3 py-1.5 text-[11px] dark:border-violet-500/20 dark:bg-violet-950/20 ${toneClass[status.tone]}`}
    >
      {status.message}
    </div>
  );
}

export default FormatterStatus;
