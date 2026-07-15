const padTwoDigits = (value: number): string => String(value).padStart(2, '0');

export function createUntitledName(now: Date = new Date()): string {
  const timestamp = [
    now.getFullYear(),
    padTwoDigits(now.getMonth() + 1),
    padTwoDigits(now.getDate()),
    padTwoDigits(now.getHours()),
    padTwoDigits(now.getMinutes()),
    padTwoDigits(now.getSeconds()),
  ].join('');

  return `未命名${timestamp}`;
}
