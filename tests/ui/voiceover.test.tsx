import { fireEvent, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HELP_TEXTS } from '../../src/text/help';
import { TEXTS } from '../../src/text';
import { button, choose, dialog, openHelp, press, pressEscape, region, restarts, settle, show, slide, slider, tick, wait } from './page';

// VoiceOver の手順書（docs/voiceover.md）に書いた名前・値・順番が、画面と同じか（UI-15、REL-05、docs/architecture.md 6.10）。
// 本当に読まれるかは、人が聴いて確かめる。ここで見るのは、手順書が古くなっていないことだけ。

const SHEET = readFileSync('docs/voiceover.md', 'utf8');
/** 番号の行の、読まれるはずの欄。終わりの「読まれた言葉」は、オーナーが書き込むので、何が書いてあってもよい */
const cells = new Map([...SHEET.matchAll(/^\| (\d-\d+) \|.*\|$/gm)].map(([row, number]) => [number!, row.split('|').at(-3)!.trim()] as const));
const written = (number: string): string => {
  const cell = cells.get(number);
  if (cell === undefined) throw new Error(`${number} が、手順書に無い`);
  return cell;
};
/** `名前` と、その後ろの値や向き */
const namesIn = (cell: string): (readonly [name: string, state: string])[] => [...cell.matchAll(/`([^`]+)`([^`、。]*)/g)].map(([, name, state]) => [name!, state!.trim()]);
const clean = (text: string): string => text.replaceAll('\u00a0', ' ');
const CHOSEN = '（選んである）';

/** 広い窓で見える、操作できるもの。画面の順 */
const controls = (root: ParentNode = document.body): HTMLElement[] => [...root.querySelectorAll<HTMLElement>('button, input, select, a')].filter((each) => each.closest('[class~="md:hidden"]') === null);
/** 値か、向き */
function stateOf(control: HTMLElement): string {
  if (control instanceof HTMLSelectElement) return control.selectedOptions[0]!.textContent;
  if (control.getAttribute('aria-disabled') === 'true') return '（押せない）';
  return control.getAttribute('aria-valuetext') ?? (control.getAttribute('aria-pressed') === 'true' || control.getAttribute('aria-selected') === 'true' ? CHOSEN : '');
}
const roleOf = (control: HTMLElement): string => control.getAttribute('role') ?? (control instanceof HTMLSelectElement ? 'combobox' : control instanceof HTMLInputElement ? 'slider' : 'button');
/** 手順書の並びが、画面の並びと、数も順番も同じ */
function expectOrder(found: readonly HTMLElement[], told: readonly (readonly [name: string, state: string])[]): void {
  expect(found.map(stateOf)).toEqual(told.map(([, state]) => state));
  for (const [i, [name]] of told.entries()) expect(screen.getAllByRole(roleOf(found[i]!), { name }), name).toContain(found[i]);
}
/** 解説の、題と段落 */
const story = (): readonly string[] => [...region('解説').querySelectorAll('h2, h3, p')].map(({ textContent }) => clean(textContent));
const after = (control: HTMLElement, count: number): HTMLElement[] => controls().slice(controls().indexOf(control) + 1).slice(0, count);

describe('VoiceOver の手順書（UI-15、REL-05）', () => {
  it('番号に、抜けも重なりも無い。読まれるはずの欄は、どれも空でない', () => {
    const numbers = [...SHEET.matchAll(/^\| (\d)-(\d+) \|/gm)].map(([, section, index]) => [Number(section), Number(index)] as const);
    expect(numbers.length).toBe(cells.size);
    expect([...cells].filter(([, cell]) => cell === '')).toEqual([]);
    for (const [i, [section, index]] of numbers.entries()) expect([section, index]).toEqual(i > 0 && numbers[i - 1]![0] === section ? [section, numbers[i - 1]![1] + 1] : [section, 1]);
    expect(new Set(numbers.map(([section]) => section))).toEqual(new Set([2, 3, 4, 5, 6, 7, 8]));
  });

  it('2: 開いた画面の、操作できるもの。1 つも漏らさず、画面の順に並ぶ', () => {
    show();
    const told = Array.from({ length: 16 }, (_, i) => namesIn(written(`2-${i + 1}`))).flat();
    expect(told.length).toBeGreaterThan(35);
    expectOrder(controls(), told);
    const groups = [...written('2-17').matchAll(/([^、: ][^、:]*)（2-(\d+)）/g)].map(([, name, row]) => [name!.trim(), Number(row)] as const);
    expect(screen.getAllByRole('group').map((group) => group.getAttribute('aria-label'))).toEqual(groups.map(([name]) => name));
    for (const [name, row] of groups) expect(controls(screen.getByRole('group', { name })).length).toBe(namesIn(written(`2-${row}`)).length);
  });

  it('3〜4: 見どころ、Step の解説、スライダー', () => {
    show();
    expect(story().slice(0, 2)).toEqual([written('3-1'), written('3-2')]);
    for (let count = 0; count < 2; count += 1) {
      press('Step ▶');
      settle();
    }
    expect(story()).toEqual([written('3-4'), written('3-5'), written('3-6')]);
    const value = (name: string): string => slider(name).getAttribute('aria-valuetext')!;
    expect(value('時刻')).toBe(written('4-1'));
    slide('時刻', tick() + 1);
    expect(value('時刻')).toBe(written('4-2'));
    for (const [name, number, by] of [['長さ', '4-3', -1], ['音量', '4-4', 1]] as const) {
      const from = value(name);
      slide(name, Number(slider(name).value) + by * Number(slider(name).step));
      settle();
      expect(`${from} から ${value(name)} へ`).toBe(written(number));
    }
    // 見出しは 3 つめ。その後ろの、操作できるもの 3 つ
    const headings = within(screen.getByRole('main')).getAllByRole('heading');
    expect(headings[2]!.textContent).toContain('標準と違う値');
    expectOrder(controls(region('標準と違う値')), namesIn(written('4-5')));
    expect(after(slider('音量'), 1)[0]).toBe(slider('長さ'));
  });

  it('5: 実験を替えて、「実験を初めから」を押す。解説と、「前と後」の表', () => {
    show();
    choose('open-closed');
    expect(stateOf(screen.getByRole('combobox'))).toBe(written('5-1'));
    const [again] = restarts();
    expect(after(screen.getByRole('combobox'), 1)).toEqual([again]);
    fireEvent.click(again!);
    expect([written('5-2').split('。')[0], restarts()[0]]).toEqual([again!.textContent, again]);
    expectOrder(controls(screen.getByRole('group', { name: '左の端' })), namesIn(written('5-3')));
    expect(story().slice(0, 2).join('。')).toBe(written('5-4'));
    const rows = [...region('詳しい値').querySelectorAll('tr')].map((row) => [...row.children].map(({ textContent }) => textContent).join('、'));
    const at = rows.indexOf(written('5-5'));
    expect([at > 0, rows[at + 1]]).toEqual([true, written('5-6')]);
  });

  it('5: 吹く実験。音を出すボタン、吹く強さのつまみ、「移る」、「鳴らし方」', () => {
    show();
    choose('blow');
    expect(stateOf(screen.getByRole('combobox'))).toBe(written('5-7'));
    const told = namesIn(written('5-8'));
    expectOrder([button('▶ 吹く'), slider('吹く強さ')], told);
    const between = controls().slice(controls().indexOf(screen.getByRole('combobox')) + 1, controls().indexOf(slider('吹く強さ')));
    expect(between).toContain(button('▶ 吹く')); // 実験の欄から、つまみまでの途中にある
    const from = stateOf(slider('吹く強さ'));
    fireEvent.keyDown(slider('吹く強さ'), { key: 'ArrowRight' });
    fireEvent.keyUp(slider('吹く強さ'), { key: 'ArrowRight' });
    settle();
    expect(`${from} から ${stateOf(slider('吹く強さ'))} へ`).toBe(written('5-9'));
    expectOrder(controls(screen.getByRole('group', { name: '移る' })), namesIn(written('5-10')));
    press('組み替え');
    expectOrder(controls(screen.getByRole('group', { name: '鳴らし方' })), namesIn(written('5-11')));
  });

  it('6: 知らせ。どれも、読み上げに届く場所に出る', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.resolve() } });
    show();
    const [hash] = /#v=1[^`]*/.exec(SHEET)!;
    window.history.replaceState(null, '', `/${hash}`);
    fireEvent(window, new Event('hashchange'));
    expect(screen.getByRole('alert').textContent).toBe(written('6-1'));
    press('URL をコピー');
    await wait();
    expect(screen.getAllByRole('status').map(({ textContent }) => textContent)).toContain(written('6-2'));
    expect(written('6-3')).toBe(TEXTS.ja.troubles.unsupported);
  });

  it('7〜8: 案内と、英語', () => {
    show();
    openHelp();
    const [title, first] = [written('7-1').split('、')[0], namesIn(written('7-1'))];
    expect(within(dialog()).getByRole('heading', { level: 2 }).textContent).toBe(title);
    const tabs = within(dialog()).getAllByRole('tab');
    expectOrder(tabs.slice(0, 1), first);
    expect(document.activeElement).toBe(tabs[0]);
    fireEvent.keyDown(tabs[0]!, { key: 'ArrowRight' });
    expectOrder(tabs.slice(1, 2), namesIn(written('7-2')));
    expect([document.activeElement, within(dialog()).getAllByRole('heading')[1]!.textContent]).toEqual([tabs[1], written('7-3')]);
    pressEscape();
    expect(document.activeElement).toBe(button(HELP_TEXTS.ja.open));
    press('English');
    expectOrder(after(button('English'), 3), namesIn(written('8-1')));
    expect(document.documentElement.lang).toBe('en');
    press('日本語');
    expectOrder([button('日本語')], namesIn(written('8-2')));
  });
});
