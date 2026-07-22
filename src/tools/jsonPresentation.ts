export type JsonTokenKind = 'plain' | 'key' | 'string' | 'number' | 'boolean' | 'null' | 'punctuation';

export interface JsonToken {
  kind: JsonTokenKind;
  value: string;
}

export interface JsonPresentation {
  isJson: boolean;
  display: string;
  tokens: JsonToken[];
}

const JSON_NUMBER_PATTERN = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;

function tokenizeFormattedJson(input: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  let index = 0;

  while (index < input.length) {
    const char = input[index];

    if (/\s/.test(char)) {
      let end = index + 1;
      while (end < input.length && /\s/.test(input[end])) end += 1;
      tokens.push({ kind: 'plain', value: input.slice(index, end) });
      index = end;
      continue;
    }

    if (char === '"') {
      let end = index + 1;
      let escaped = false;
      while (end < input.length) {
        const next = input[end];
        if (!escaped && next === '"') {
          end += 1;
          break;
        }
        if (!escaped && next === '\\') {
          escaped = true;
        } else {
          escaped = false;
        }
        end += 1;
      }
      let nextIndex = end;
      while (nextIndex < input.length && /\s/.test(input[nextIndex])) nextIndex += 1;
      tokens.push({
        kind: input[nextIndex] === ':' ? 'key' : 'string',
        value: input.slice(index, end),
      });
      index = end;
      continue;
    }

    const literal = input.slice(index).match(/^(?:true|false|null)\b/)?.[0];
    if (literal) {
      tokens.push({ kind: literal === 'null' ? 'null' : 'boolean', value: literal });
      index += literal.length;
      continue;
    }

    JSON_NUMBER_PATTERN.lastIndex = index;
    const number = JSON_NUMBER_PATTERN.exec(input)?.[0];
    if (number) {
      tokens.push({ kind: 'number', value: number });
      index += number.length;
      continue;
    }

    if ('{}[],:'.includes(char)) {
      tokens.push({ kind: 'punctuation', value: char });
      index += 1;
      continue;
    }

    tokens.push({ kind: 'plain', value: char });
    index += 1;
  }

  return tokens;
}

export function prepareJsonPresentation(input: string): JsonPresentation {
  try {
    const display = JSON.stringify(JSON.parse(input), null, 2);
    return {
      isJson: true,
      display,
      tokens: tokenizeFormattedJson(display),
    };
  } catch {
    return {
      isJson: false,
      display: input,
      tokens: [{ kind: 'plain', value: input }],
    };
  }
}
