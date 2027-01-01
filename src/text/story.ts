import type { Kind } from '../engine';
import type { Beat, Bounce, Head, Note, Overtones, Reach, Remedy, Scene, Story, Voiced } from '../explain';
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
/** 文を選ぶのに使う、楽器のこと */
type Played = Pick<Story, 'kind' | 'isStiff'>;

/** 1/8 の `Step` で、1 往復する回数 */
const STEPS_PER_TRIP = 16;
/** 弦か、開管か、閉管か */
const FORMS = { string: 'string', strings: 'string', open: 'open', closed: 'closed', 'blown-open': 'open', 'blown-closed': 'closed' } as const satisfies Record<Kind, Kind>;
const formOf = (kind: Kind): (typeof FORMS)[Kind] => FORMS[kind];
const isString = (kind: Kind): boolean => formOf(kind) === 'string';
const isClosed = (kind: Kind): boolean => formOf(kind) === 'closed';
const pipeOf = (kind: Kind): 'open' | 'closed' => (isClosed(kind) ? 'closed' : 'open');
const isBlown = (kind: Kind): boolean => kind === 'blown-open' || kind === 'blown-closed';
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

function voicedText({ sounding, driven, strongest, weak, at, blown }: Voiced, course: Overtones['course'], isOver: boolean, { story: { overtones: t, numbers, gap } }: Text): string {
  const isFaded = weak.some(({ reason }) => reason === 'faded');
  const told = blown !== null ? count(blown) : at === null ? '' : `${at}%`;
  return [
    weak.length === 0 ? (isOver ? t.allLeft : t.all) : (isOver ? t.left : t.sounding)(f.numbersText(sounding, numbers)),
    ...(driven.length === 0 ? [] : [t.driven(f.numbersText(driven, numbers))]),
    ...(strongest === null ? [] : [t.strongest(count(strongest.number), f.decibels(strongest.above))]),
    ...weak.map(({ reason, numbers: list }) => t.weak[reason](f.numbersText(list, numbers), told)),
    // 「高い倍音ほど早く減る」を、2 回は書かない。吹いて続いている間は、見えているとおりなので、書き足さない
    ...(course === null || course === 'lasting' || (course === 'fading' && isFaded) ? [] : [t[course]]),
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

const pitchTitle = (frequency: string, note: Note, { story: { playing: t } }: Text): string => (Math.round(note.cents) === 0 ? t.title : t.nearTitle)(frequency, f.letterOf(note));

function playingStory({ kind, isStiff }: Played, { fundamentals, note, gap: apart, tripTime, hasCorrection, overtones, isLow, example }: SceneOf<'playing'>, text: Text): ToldStory {
  const { story: { playing: t, tinyGap, gap } } = text;
  const [one = '', other = ''] = fundamentals.map((value) => f.hertz(value));
  const title = (): string => {
    if (apart?.kind === 'same') return t.sameTitle(one);
    if (apart?.kind === 'near') return t.almostTitle(one);
    if (apart?.kind === 'beat') return t.beatTitle(f.fixed(apart.hertz, 1));
    if (apart?.kind === 'apart') return t.apartTitle(one, other);
    return pitchTitle(one, note, text);
  };
  const why = (): string => t.why[formOf(kind)](f.moment(periodOf(kind, tripTime), text.time), f.fixed(fundamentals[0]!, 1));
  const pitch = (): readonly string[] => {
    if (isStiff) return [t.stiff.why(f.fixed(fundamentals[0]!, 1)), ...(isLow ? [] : [t.stiff.pitch]), ...(example === null ? [] : [t.stiff.example(count(example.number), f.centsText(example.cents))])];
    if (apart?.kind === 'beat') return [t.beat(one, other, f.fixed(apart.hertz, 1)), t.each];
    if (apart?.kind === 'apart') return [t.apart(f.hertz(apart.hertz))];
    if (apart?.kind === 'same') return [why(), t.same];
    if (apart?.kind === 'near') return [why(), t.almost(f.smallGap(apart.hertz, tinyGap))];
    return isClosed(kind) && !hasCorrection ? [why(), t.octave] : [why()];
  };
  const ideal = isStiff ? t.stiffString : isString(kind) ? t.idealString : hasCorrection ? t.corrected : t.idealPipe;
  return { title: title(), paragraphs: [[...pitch(), ...(isLow ? [t.low] : []), ideal].join(gap), overtonesText(overtones, text)] };
}

/** 往復を何で数えたか。弦が 1 本で、硬くなければ、書かない */
const countedBy = ({ kind, isStiff }: Played, { story: t }: Text): readonly string[] => (isStiff ? [t.byFundamental] : kind === 'strings' ? [t.byFirst] : []);

function slowStory(played: Played, { trip, tripTime, speed, isBlown: blowing }: SceneOf<'slow'>, text: Text): ToldStory {
  const { story: { slow: t, gap }, controls: { speeds } } = text;
  const pace = t.pace(f.moment(tripTime, text.time), speeds[speed as keyof typeof speeds], f.secondsText(tripTime * speed, text.time));
  return { title: t.title(count(trip)), paragraphs: [[pace, ...countedBy(played, text)].join(gap), [t.ends[formOf(played.kind)], ...(blowing ? [t.breath] : [])].join(gap)] };
}

function endStory(played: Played, { time, trips, isFading, overtones, after }: SceneOf<'end'>, text: Text): ToldStory {
  const { story: { end: t, blown: { end: blown }, gap } } = text;
  const faded = (): string => {
    if (after === null) return t.faded;
    const since = f.secondsText(after.time, text.time);
    return after.number === 1 ? blown.faded(since) : blown.higher(since, count(after.number));
  };
  const told = [isFading ? faded() : t.stopped, t.trips(f.secondsText(time, text.time), trips1(trips)), ...countedBy(played, text)];
  return { title: t.title, paragraphs: [told.join(gap), overtonesText(overtones, text)] };
}

/** 鳴り始めの場面と、押すボタンの字 */
const BEGINS = { pulled: 'string', tap: 'pipe', blow: 'blown' } as const;
function startStory({ kind, isStiff }: Played, scene: SceneOf<keyof typeof BEGINS>, text: Text): ToldStory {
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
      const split = isStiff ? [t.rounded, t.splitStiff] : [t.split(millimetres(height / 2))];
      return [scene.plucks.length > 1 ? of(count(i + 1), t.pulled(...values)) : (kind === 'strings' ? t.bothPulled : t.pulled)(...values), ...split];
    });
    return [...pulls, isStiff ? playing.stiffString : playing.idealString];
  };
  const title = t.titles[scene.kind !== 'pulled' ? scene.kind : isStiff ? 'stiff' : kind === 'strings' ? 'strings' : 'string'];
  return { title, paragraphs: [told().join(gap), t.guide(controls.step, controls.begin[BEGINS[scene.kind]])] };
}

function tenthStory(played: Played, { time, trips, isFading, level, energy, beat }: SceneOf<'tenth'>, text: Text): ToldStory {
  const { kind, isStiff } = played;
  const { story: { tenth: t, blown: { after }, tiny, tinyGap, gap } } = text;
  const [how, form] = [kind === 'strings' ? kind : isString(kind) ? 'string' : 'pipe', isString(kind) ? 'string' : 'pipe'] as const;
  const quieter = level === null ? null : Math.round(-level);
  const told = [
    (isBlown(kind) ? after : t).passed(f.moment(time, text.time), trips1(trips)),
    ...countedBy(played, text),
    ...(quieter === null || (!isFading && beat === null) ? [] : [quieter <= 0 ? t.same : (isBlown(kind) ? after.quieter : t.quieter[how])(`${count(quieter)} dB`)]),
    isFading ? (isBlown(kind) ? after.energy : t.energy[form])(f.share(energy, tiny)) : isStiff ? t.steadyStiff : t.steady,
  ];
  const beating = ({ kind: phase, offset, gap: { kind: how, hertz } }: Beat): string =>
    [t.beats[phase](`${count(offset * 100)}%`), how === 'near' ? t.slowBeat(f.smallGap(hertz, tinyGap)) : t.beatRate(f.fixed(hertz, 1))].join(gap);
  return {
    title: beat !== null ? t.beatTitles[beat.kind] : trips < 0.95 ? t.earlyTitle : t.title(trips1(trips)),
    paragraphs: [told.join(gap), ...(beat === null ? [] : [beating(beat)])],
  };
}

/** 端に着いて返った波を、着いた順に書く */
function bounceText(kind: Kind, { from, to, arrivals, isBlown: blowing }: Bounce, text: Text): string {
  const { story: { bounced: t, blown } } = text;
  const write = waveText(kind);
  const tell = ({ end, incoming, outgoing }: Bounce['arrivals'][number]): string => {
    const head = headText(kind, { way: end, value: incoming }, text);
    if (isString(kind)) return t.string(head, t.ends[end], (outgoing > 0 ? t.crest : t.trough)(write(outgoing)));
    if (blowing && end === 'right') return blown.fed(head, t.openEnds.right, write(-incoming), write(outgoing + incoming), write(outgoing));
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

/** 硬い弦の、往復の節目。1 倍音の波だけが戻り、形は、初めと同じにならない（8.8） */
function roundStory(kind: Kind, { trips, returned: { kind: how, share }, tripTime, fundamental, isFading, example, bounce }: SceneOf<'triangle'>, text: Text): ToldStory {
  const { story: { returned: { stiff: t }, tiny, gap } } = text;
  const told = [
    how === 'changed' ? t.changed : t.near, isFading ? t.fading : t.steady,
    ...(example === null ? [] : [t.example(count(example.number), f.ratioText(example.ratio))]),
    t.share(f.share(share, tiny)), t.pitch(f.moment(tripTime, text.time), f.fixed(fundamental, 1)),
  ];
  return { title: t.title(count(trips)), paragraphs: [told.join(gap), ...bounceParagraphs(kind, bounce, text)] };
}

function frontStory(kind: Kind, { trips, time, tripTime, fundamental, number, bounce }: SceneOf<'front'>, text: Text): ToldStory {
  const { story: { returned: t, tenth, blown: { after }, gap } } = text;
  const now = f.moment(time, text.time);
  if (isBlown(kind)) {
    const [period, rate] = [f.moment(periodOf(kind, tripTime), text.time), f.fixed(number * fundamental, 1)];
    const pitch = number === 1 ? t.pitch[formOf(kind)](period, rate) : after.pitch[pipeOf(kind)](period, count(number), rate);
    return { title: tenth.title(count(trips)), paragraphs: [[after.trips(count(trips), now), pitch].join(gap), ...bounceParagraphs(kind, bounce, text)] };
  }
  const told = [trips === 1 ? t.front(now) : t.trips(count(trips), now), t.pitch[formOf(kind)](f.moment(periodOf(kind, tripTime), text.time), f.fixed(fundamental, 1))];
  return { title: trips === 1 ? t.frontTitle : tenth.title(count(trips)), paragraphs: [told.join(gap), ...bounceParagraphs(kind, bounce, text)] };
}

function bouncedStory(kind: Kind, { bounce }: SceneOf<'bounced'>, text: Text): ToldStory {
  const { story: { bounced: t, gap } } = text;
  const ends = new Set(bounce.arrivals.map(({ end }) => end));
  const why = new Set((['left', 'right'] as const).filter((end) => ends.has(end)).map((end) => whyText(kind, end, text)));
  return { title: t.titles[ends.size === 2 ? 'both' : ends.has('left') ? 'left' : 'right'], paragraphs: [bounceText(kind, bounce, text), [...why].join(gap)] };
}
/** 端での返り方のわけ。弦と開管は、両端が同じ種類なので、両方の端に着いても、わけは 1 つ */
const whyText = (kind: Kind, end: 'left' | 'right', { story: { bounced: { why } } }: Text): string => (isString(kind) ? why.string : isClosed(kind) && end === 'left' ? why.closed : why.open);

function travellingStory(kind: Kind, { heads, next }: SceneOf<'travelling'>, text: Text): ToldStory {
  const { story: { travelling: t, bounced: { ends }, endOf, gap } } = text;
  const told = onBodies(kind, heads, (head) => t.moving[head.way](headText(kind, head, text), f.metres(head.place)), text).map(capital);
  const following = (): string => {
    if (next === null) return t.changing;
    const end = next.end === 'both' ? t.bothEnds : ends[next.end];
    return t.next(f.moment(next.time, text.time), kind === 'strings' ? endOf(count(next.index + 1), end) : end);
  };
  return { title: t.title, paragraphs: [told.join(gap), following()] };
}

/** 息が届く時間と、周期の比。跳んでいれば、そのわけも（2B-07） */
function reachText(kind: Kind, { delay, number, share, first }: Reach, text: Text): string {
  const { story: { blown: t, gap } } = text;
  const [time, ratio, overtone] = [f.moment(delay, text.time), f.fixed(share, 2), count(number)];
  if (number === 1) return [t.reach(time, ratio), t.best].join(gap);
  const leapt = pipeOf(kind) === 'open' ? t.leapt.open(overtone) : number === 3 ? t.leapt.closed : t.leapt.higher(overtone);
  return [t.leap(time, f.fixed(first, 2), overtone, ratio), t.best, leapt].join(gap);
}

function blownStory(kind: Kind, { pitch, note, number, natural, course, reach, hasCorrection, overtones }: SceneOf<'blown'>, text: Text): ToldStory {
  const { story: { blown: t, start, gap } } = text;
  const told = [
    t.courses[course],
    ...(reach === null ? [t.back(count(number))] : [t.near(count(number), f.hertz(natural)), reachText(kind, reach, text)]),
    hasCorrection ? start.corrected : start.idealPipe,
  ];
  return { title: pitchTitle(f.hertz(pitch), note, text), paragraphs: [told.join(gap), overtonesText(overtones, text)] };
}

/** 2 つめの段落は、何を変えると鳴るか。計算ができてから、画面の側が足す（`tellRemedy`） */
function silentStory({ why, duration }: SceneOf<'silent'>, { story: { blown: { silent: t }, gap }, time }: Text): ToldStory {
  return { title: t.titles[why], paragraphs: [(why === 'late' ? [t.late(`${f.times(duration)} ${time.second}`), t.faint] : [t.losing, t.none]).join(gap)] };
}
/** 何を変えると鳴るか（UI-20、2B-08） */
export function tellRemedy(remedy: Remedy, { story: { blown: { remedies: t } }, time }: Text): string {
  if (remedy.change === null) return t.none;
  const { change: { key, value }, number } = remedy;
  const written = { blow: `${writeNumber(value)} Pa`, length: `${writeNumber(value)} m`, decay: `${writeNumber(value)} ${time.second}` }[key];
  return t[key](written, count(number));
}

function releasedStory({ isUnfinished, decay, number, pitch, natural }: SceneOf<'released'>, { story: { blown: { released: t }, gap }, time }: Text): ToldStory {
  const [before, after] = [f.hertz(pitch), f.hertz(natural)];
  const told = [isUnfinished ? t.unfinished : t.stopped, decay === null ? t.ringing : t.fading(f.secondsText(decay, time))];
  return { title: t.title, paragraphs: [told.join(gap), before === after ? t.same(count(number), after) : t.back(before, count(number), after)] };
}

/** 続いているときの大きさと、ほぼ同じと書く幅 */
const SAME = 0.03;
function growingStory({ time, trips, growth, fade, share, fed, vortex, pipe }: SceneOf<'growing'>, { story: { blown: { growing: t }, tiny, gap }, time: units }: Text): ToldStory {
  const size = share < 0.1 ? f.share(share, tiny) : `${count(share * 100)}%`;
  const isSame = Math.abs(share - 1) < SAME;
  const now = growth === 'easing' ? (isSame ? t.easedSame : t.eased(size)) : growth === 'unfinished' ? t.last(size) : isSame ? t.same : t.share(size);
  const balance = pipe === null ? t.alone(f.joulesPerSecond(fed)) : t.balance(f.joulesPerSecond(fed), f.joulesPerSecond(vortex), f.joulesPerSecond(pipe));
  return { title: t.titles[growth], paragraphs: [[t.passed(f.moment(time, units), trips1(trips)), now].join(gap), growth === 'easing' ? t.easing(`${f.fixed(fade * 1000, 0)} ${units.millisecond}`) : growth === 'lasting' ? balance : t.why] };
}

function lapStory(kind: Kind, { trips, time, reach, bounce }: SceneOf<'lap'>, text: Text): ToldStory {
  const { story: { blown, tenth, gap } } = text;
  return { title: tenth.title(count(trips)), paragraphs: [[blown.lap(f.moment(time, text.time)), reachText(kind, reach, text)].join(gap), ...bounceParagraphs(kind, bounce, text)] };
}

function mouthStory({ flow, inward, reach: { delay, share } }: SceneOf<'mouth'>, { story: { blown: { mouth: t }, gap }, time }: Text): ToldStory {
  const way = flow === 0 ? 'still' : flow > 0 ? 'inward' : 'outward';
  // `Step` のたびに変わるものを、1 つめの段落に置く
  const now = [way === 'still' ? t.still : t[way](f.airSpeed(flow)), t.share(`${count(inward * 100)}%`)];
  return { title: t.titles[way], paragraphs: [now.join(gap), t.late(f.moment(delay, time), f.fixed(share, 2))] };
}

export function tellStory(story: Story, text: Text): ToldStory {
  const { kind, isStiff, scene } = story;
  const { story: t } = text;
  switch (scene.kind) {
    case 'playing':
      return playingStory(story, scene, text);
    case 'slow':
      return slowStory(story, scene, text);
    case 'end':
      return endStory(story, scene, text);
    case 'pulled':
    case 'tap':
    case 'blow':
      return startStory(story, scene, text);
    case 'tenth':
      return tenthStory(story, scene, text);
    case 'counting': {
      const { returned: r, blown: { after }, gap } = t;
      const told = [isBlown(kind) ? after.counting : r.counting, r.count[isClosed(kind) ? 'closed' : 'open'](count(STEPS_PER_TRIP), count(2 * STEPS_PER_TRIP)), ...(scene.isFading ? [r.shrinking] : [])];
      return { title: r.countingTitle, paragraphs: [told.join(gap), ...bounceParagraphs(kind, scene.bounce, text)] };
    }
    case 'counted':
      return countedStory(kind, scene, text);
    case 'triangle':
      return (isStiff ? roundStory : triangleStory)(kind, scene, text);
    case 'front':
      return frontStory(kind, scene, text);
    case 'bounced':
      return bouncedStory(kind, scene, text);
    case 'travelling':
      return travellingStory(kind, scene, text);
    case 'turning':
      return { title: t.bounced.turningTitles[scene.end], paragraphs: [whyText(kind, scene.end, text)] };
    case 'blown':
      return blownStory(kind, scene, text);
    case 'silent':
      return silentStory(scene, text);
    case 'released':
      return releasedStory(scene, text);
    case 'growing':
      return growingStory(scene, text);
    case 'lap':
      return lapStory(kind, scene, text);
    case 'mouth':
      return mouthStory(scene, text);
    case 'tapping':
      return { title: t.travelling.tappingTitle, paragraphs: [t.travelling.tapping(f.metres(scene.front), f.moment(scene.until, text.time))] };
  }
}
