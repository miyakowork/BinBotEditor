import { evaluatePattern, type PatternInput } from './regex.ts';

self.onmessage = (event: MessageEvent<PatternInput>) => {
  self.postMessage(evaluatePattern(event.data));
};
