import type { InstrumentDefinition } from './types';

/** 定義の種類。`strings` は、弦が 2 本。`blown-` は、たたく代わりに吹く管（AD-30） */
export type Kind = 'string' | 'strings' | 'open' | 'closed' | 'blown-open' | 'blown-closed';

export function kindOf({ bodies: [body, second] }: InstrumentDefinition): Kind {
  if (body.type === 'string') return second === undefined ? 'string' : 'strings';
  return body.blow ? `blown-${body.left}` : body.left;
}
