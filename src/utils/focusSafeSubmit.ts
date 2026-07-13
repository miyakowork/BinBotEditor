interface PrimaryPointerSubmitEvent {
  button: number;
  defaultPrevented: boolean;
  preventDefault: () => void;
  currentTarget: HTMLButtonElement;
}

export function submitOnPrimaryPointer(event: PrimaryPointerSubmitEvent): boolean {
  if (event.button !== 0 || event.defaultPrevented) return false;
  event.preventDefault();
  event.currentTarget.form?.requestSubmit(event.currentTarget);
  return true;
}

export function preservesNativeSubmitClick(detail: number): boolean {
  return detail === 0;
}
