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

function untitledBase(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

export function isUntitledName(name: string): boolean {
  const base = untitledBase(name);
  return base === 'untitled' || base === '未命名' || /^未命名\d{14}$/.test(base);
}

export function withUntitledExtension(name: string, extension: string): string {
  if (!extension) return name;
  const normalized = extension.startsWith('.') ? extension : `.${extension}`;
  return `${untitledBase(name)}${normalized}`;
}
