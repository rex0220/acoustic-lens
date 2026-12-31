import type { Kind } from '../engine';
import type { Beat, Bounce, Head, Overtones, Scene, Story, Voiced } from '../explain';
import * as f from './format';
import type { Text } from './index';
import { writeNumber } from './settings';

// 解説の場面と値（src/explain/）を、文にする（UI-10、docs/architecture.md 5.9）。言い回しは、言語ごとの辞書が持つ。

export interface ToldStory {
  readonly title: string;
  /** 段落。2 つまで */
  readonly paragraphs: readonly string[];
}
type SceneOf<Name extends Scene['kind']> = Extract<Scene, { kind: Name }>;

/** 1/8 の `Step` で、1 往復する回数 */
const STEPS_PER_TRIP = 16;
/** 弦か、開管か、閉管か */
const FORMS = { string: 'string', strings: 'string', open: 'open', closed: 'closed', 'blown-open': 'open', 'blown-closed': 'closed' } as const satisfies Record<Kind, Kind>;
const formOf = (kind: Kind): (typeof FORMS)[Kind] => FORMS[kind];
const isString = (kind: Kind): boolean => formOf(kind) === 'string';
const isClosed = (kind: Kind): boolean => formOf(kind) === 'closed';
const count = (value: number): string => f.fixed(value, 0);
/** 同じ形に戻るまでの時間。閉管では 2 往復 */
const periodOf = (kind: Kind, tripTime: number): number => (isClosed(kind) ? 2 : 1) * tripTime;
/** 端数も入る、往復の数 */
const trips1 = (value: number): string => f.fixed(value, 1);
/** 文の頭を大文字にする。日本語では、何も変わらない */
const capital = (sentence: string): string => sentence.charAt(0).toUpperCase() + sentence.slice(1);
/** 弦が 2 本のとき、何本目のことかを、前の文と変わったときだけ付ける */
const onBodies = <Item extends { readonly index: number }>(kind: Kind, items: readonly Item[], write: (item: Item) => string, { story: t }: Text): readonly string[] =>
  items.map((item, i) => (kind === 'strings' && items[i - 1]?.index !== item.index ? t.on(count(item.index + 1), write(item)) : write(item)));
const waveText = (kind: Kind): ((value: number) => string) => (isString(kind) ? f.waveHeight : f.wavePressure);

function voicedText({ sounding, strongest, weak, at }: Voiced, course: Overtones['course'], isOver: boolean, { story: { overtones: t, numbers, gap } }: Text): string {
  const isFaded = weak.some(({ reason }) => reason === 'faded');
  return [
    weak.length === 0 ? (isOver ? t.allLeft : t.all) : (isOver ? t.left : t.sounding)(f.numbersText(sounding, numbers)),
    ...(strongest === null ? [] : [t.strongest(count(strongest.number), f.decibels(strongest.above))]),
    ...weak.map(({ reason, numbers: list }) => t.weak[reason](f.numbersText(list, numbers), at === null ? '' : `${at}%`)),
    // 「高い倍音ほど早く減る」を、2 回は書かない
    ...(course === null || (course === 'fading' && isFaded) ? [] : [t[course]]),
  ].join(gap);
}
function overtonesText({ voices, course }: Overtones, text: Text): string {
  const { story: { of, gap } } = text;
  return voices
    .map((voice, i) => {
      const told = voicedText(voice, i === voices.length - 1 ? course : null, course === null, text);
      return voice.index === null ? told : of(count(voice.index + 1), told);
    })
    .join(gap);
}

function playingStory(kind: Kind, { fundamentals, note, gap: apart, tripTime, hasCorrection, overtones }: SceneOf<'playing'>, text: Text): ToldStory {
  const { story: { playing: t, tinyGap, gap } } = text;
  const [one = '', other = ''] = fundamentals.map((value) => f.hertz(value));
  const title = (): string => {
    if (apart?.kind === 'same') return t.sameTitle(one);
    if (apart?.kind === 'near') return t.almostTitle(one);
    if (apart?.kind === 'beat') return t.beatTitle(f.fixed(apart.hertz, 1));
    if (apart?.kind === 'apart') return t.apartTitle(one, other);
    return Math.round(note.cents) === 0 ? t.title(one, f.letterOf(note)) : t.nearTitle(one, f.letterOf(note));
  };
  const why = (): string => t.why[formOf(kind)](f.moment(periodOf(kind, tripTime), text.time), f.fixed(fundamentals[0]!, 1));
  const pitch = (): readonly string[] => {
    if (apart?.kind === 'beat') return [t.beat(one, other, f.fixed(apart.hertz, 1)), t.each];
    if (apart?.kind === 'apart') return [t.apart(f.hertz(apart.hertz))];
    if (apart?.kind === 'same') return [why(), t.same];
    if (apart?.kind === 'near') return [why(), t.almost(f.smallGap(apart.hertz, tinyGap))];
    return isClosed(kind) && !hasCorrection ? [why(), t.octave] : [why()];
  };
  const ideal = isString(kind) ? t.idealString : hasCorrection ? t.corrected : t.idealPipe;
  return { title: title(), paragraphs: [[...pitch(), ideal].join(gap), overtonesText(overtones, text)] };
}

function slowStory(kind: Kind, { trip, tripTime, speed }: SceneOf<'slow'>, text: Text): ToldStory {
  const { story: { slow: t, byFirst, gap }, controls: { speeds } } = text;
  const pace = t.pace(f.moment(tripTime, text.time), speeds[speed as keyof typeof speeds], f.secondsText(tripTime * speed, text.time));
  return { title: t.title(count(trip)), paragraphs: [[pace, ...(kind === 'strings' ? [byFirst] : [])].join(gap), t.ends[formOf(kind)]] };
}

function endStory(kind: Kind, { time, trips, isFading, overtones }: SceneOf<'end'>, text: Text): ToldStory {
  const { story: { end: t, byFirst, gap } } = text;
  const told = [isFading ? t.faded : t.stopped, t.trips(f.secondsText(time, text.time), trips1(trips)), ...(kind === 'strings' ? [byFirst] : [])];
  return { title: t.title, paragraphs: [told.join(gap), overtonesText(overtones, text)] };
}

/** 鳴り始めの場面と、押すボタンの字 */
const BEGINS = { pulled: 'string', tap: 'pipe', blow: 'blown' } as const;
function startStory(kind: Kind, scene: SceneOf<keyof typeof BEGINS>, text: Text): ToldStory {
  const { story: { start: t, playing, of, gap }, controls, time } = text;
  const millimetres = (value: number): string => `${f.times(value * 1000)} mm`;
  const pressure = (value: number): string => `${writeNumber(value)} Pa`;
  const told = (): readonly string[] => {
    if (scene.kind !== 'pulled') {
      const sent = scene.kind === 'tap' ? t.tap[isClosed(kind) ? 'closed' : 'open'](pressure(scene.pressure), f.moment(scene.duration, time)) : t.blow(pressure(scene.pressure), `${f.times(scene.duration)} ${time.second}`);
      return [sent, scene.hasCorrection ? t.corrected : t.idealPipe];
    }
    const pulls = scene.plucks.flatMap(({ at, height }, i) => {
      const values = [`${at}%`, millimetres(height)] as const;
      return [scene.plucks.length > 1 ? of(count(i + 1), t.pulled(...values)) : (kind === 'strings' ? t.bothPulled : t.pulled)(...values), t.split(millimetres(height / 2))];
    });
    return [...pulls, playing.idealString];
  };
  const title = t.titles[scene.kind !== 'pulled' ? scene.kind : kind === 'strings' ? 'strings' : 'string'];
  return { title, paragraphs: [told().join(gap), t.guide(controls.step, controls.begin[BEGINS[scene.kind]])] };
}

function tenthStory(kind: Kind, { time, trips, isFading, level, energy, beat }: SceneOf<'tenth'>, text: Text): ToldStory {
  const { story: { tenth: t, byFirst, tiny, tinyGap, gap } } = text;
  const [how, form] = [kind === 'strings' ? kind : isString(kind) ? 'string' : 'pipe', isString(kind) ? 'string' : 'pipe'] as const;
  const quieter = level === null ? null : Math.round(-level);
  const told = [
    t.passed(f.moment(time, text.time), trips1(trips)),
    ...(kind === 'strings' ? [byFirst] : []),
    ...(quieter === null || (!isFading && beat === null) ? [] : [quieter <= 0 ? t.same : t.quieter[how](`${count(quieter)} dB`)]),
    isFading ? t.energy[form](f.share(energy, tiny)) : t.steady,
  ];
  const beating = ({ kind: phase, offset, gap: { kind: how, hertz } }: Beat): string =>
    [t.beats[phase](`${count(offset * 100)}%`), how === 'near' ? t.slowBeat(f.smallGap(hertz, tinyGap)) : t.beatRate(f.fixed(hertz, 1))].join(gap);
  return {
    title: beat !== null ? t.beatTitles[beat.kind] : trips < 0.95 ? t.earlyTitle : t.title(trips1(trips)),
    paragraphs: [told.join(gap), ...(beat === null ? [] : [beating(beat)])],
  };
}

/** 端に着いて返った波を、着いた順に書く */
function bounceText(kind: Kind, { from, to, arrivals }: Bounce, text: Text): string {
  const { story: { bounced: t } } = text;
  const write = waveText(kind);
  const tell = ({ end, incoming, outgoing }: Bounce['arrivals'][number]): string => {
    const head = headText(kind, { way: end, value: incoming }, text);
    if (isString(kind)) return t.string(head, t.ends[end], (outgoing > 0 ? t.crest : t.trough)(write(outgoing)));
    return isClosed(kind) && end === 'left' ? t.keeps(head, t.closedEnd, write(outgoing)) : t.flips(head, t.openEnds[end], write(outgoing));
  };
  const told = onBodies(kind, arrivals, tell, text);
  return t.between(f.moment(from, text.time), f.moment(to, text.time), told.join(t.joint));
}
const headText = (kind: Kind, { way, value }: Pick<Head, 'way' | 'value'>, { story: { travelling: { heads } } }: Text): string =>
  heads[isString(kind) ? 'string' : 'pipe'][way][value > 0 ? 'crest' : 'trough'](waveText(kind)(value));
const bounceParagraphs = (kind: Kind, bounce: Bounce | null, text: Text): readonly string[] => (bounce === null ? [] : [bounceText(kind, bounce, text)]);

function countedStory(kind: Kind, { trips, isFlipped, returned: { kind: how, share }, bounce }: SceneOf<'counted'>, text: Text): ToldStory {
  const { story: { returned: t, tiny, gap } } = text;
  const isChanged = how === 'changed';
  // 閉管では、2 往復で 1 回と数える
  const title = isFlipped ? (isChanged ? t.flippedPlaceTitle : t.flippedTitle) : (isChanged ? t.placeTitle : t.title)(count(isClosed(kind) ? trips / 2 : trips));
  const told = [(isFlipped ? t.flipped : t.pressure)[how](count(trips), f.share(share, tiny)), ...(isFlipped ? [t.again] : [])];
  return { title, paragraphs: [told.join(gap), ...bounceParagraphs(kind, bounce, text)] };
}

function triangleStory(kind: Kind, { trips, returned: { kind: how, share }, tripTime, fundamental, other, bounce }: SceneOf<'triangle'>, text: Text): ToldStory {
  const { story: { returned: t, on, tiny, gap } } = text;
  const again = t.triangle[how](count(trips), f.share(share, tiny));
  const told = [
    capital(other === null ? again : on(count(1), again)),
    t.pitch.string(f.moment(tripTime, text.time), f.fixed(fundamental, 1)),
    ...(other === null ? [] : [other.gap.kind === 'same' ? t.together : other.gap.kind === 'near' ? t.almostTogether : t.drifting(f.moment(other.tripTime, text.time))]),
  ];
  const isChanged = how === 'changed';
  const title = other === null ? (isChanged ? t.placeTitle : t.title) : isChanged ? t.firstPlaceTitle : t.firstTitle;
  return { title: title(count(trips)), paragraphs: [told.join(gap), ...bounceParagraphs(kind, bounce, text)] };
}

function frontStory(kind: Kind, { trips, time, tripTime, fundamental, bounce }: SceneOf<'front'>, text: Text): ToldStory {
  const { story: { returned: t, tenth, gap } } = text;
  const now = f.moment(time, text.time);
  const told = [trips === 1 ? t.front(now) : t.trips(count(trips), now), t.pitch[formOf(kind)](f.moment(periodOf(kind, tripTime), text.time), f.fixed(fundamental, 1))];
  return { title: trips === 1 ? t.frontTitle : tenth.title(count(trips)), paragraphs: [told.join(gap), ...bounceParagraphs(kind, bounce, text)] };
}

function bouncedStory(kind: Kind, { bounce }: SceneOf<'bounced'>, text: Text): ToldStory {
  const { story: { bounced: t } } = text;
  const ends = new Set(bounce.arrivals.map(({ end }) => end));
  return { title: t.titles[ends.size === 2 ? 'both' : ends.has('left') ? 'left' : 'right'], paragraphs: [bounceText(kind, bounce, text), whyText(kind, ends.has('left') ? 'left' : 'right', text)] };
}
/** 端での返り方のわけ。弦と開管は、両端が同じ種類。閉管の両端に、1/8 の間に続けて着くことは無い */
const whyText = (kind: Kind, end: 'left' | 'right', { story: { bounced: { why } } }: Text): string => (isString(kind) ? why.string : isClosed(kind) && end === 'left' ? why.closed : why.open);

function travellingStory(kind: Kind, { heads, next }: SceneOf<'travelling'>, text: Text): ToldStory {
  const { story: { travelling: t, bounced: { ends }, endOf, gap } } = text;
  const told = onBodies(kind, heads, (head) => t.moving[head.way](headText(kind, head, text), f.metres(head.place)), text).map(capital);
  const end = next.end === 'both' ? t.bothEnds : ends[next.end];
  const following = t.next(f.moment(next.time, text.time), kind === 'strings' ? endOf(count(next.index + 1), end) : end);
  return { title: t.title, paragraphs: [told.join(gap), following] };
}

export function tellStory({ kind, scene }: Story, text: Text): ToldStory {
  const { story: t } = text;
  switch (scene.kind) {
    case 'playing':
      return playingStory(kind, scene, text);
    case 'slow':
      return slowStory(kind, scene, text);
    case 'end':
      return endStory(kind, scene, text);
    case 'pulled':
    case 'tap':
    case 'blow':
      return startStory(kind, scene, text);
    case 'tenth':
      return tenthStory(kind, scene, text);
    case 'counting': {
      const { returned: r, gap } = t;
      const told = [r.counting, r.count[isClosed(kind) ? 'closed' : 'open'](count(STEPS_PER_TRIP), count(2 * STEPS_PER_TRIP)), ...(scene.isFading ? [r.shrinking] : [])];
      return { title: r.countingTitle, paragraphs: [told.join(gap), ...bounceParagraphs(kind, scene.bounce, text)] };
    }
    case 'counted':
      return countedStory(kind, scene, text);
    case 'triangle':
      return triangleStory(kind, scene, text);
    case 'front':
      return frontStory(kind, scene, text);
    case 'bounced':
      return bouncedStory(kind, scene, text);
    case 'travelling':
      return travellingStory(kind, scene, text);
    case 'turning':
      return { title: t.bounced.turningTitles[scene.end], paragraphs: [whyText(kind, scene.end, text)] };
    case 'unwritten':
      return { title: t.unwritten.title, paragraphs: [t.unwritten.note] };
    case 'tapping':
      return { title: t.travelling.tappingTitle, paragraphs: [t.travelling.tapping(f.metres(scene.front), f.moment(scene.until, text.time))] };
  }
}
