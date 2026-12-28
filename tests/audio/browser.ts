// まねたブラウザーの、音の出口と Worker。音の側のテストと、画面のテストで使う。
import { vi } from 'vitest';
import type { MakerOrder } from '../../src/audio/maker';
import type { Devices } from '../../src/audio/output';
import type { Notice } from '../../src/audio/queue';
import type { SpeakerOrder } from '../../src/audio/speaker';

/** まねたブラウザー。`plan` で、断り方を決める */
export function createBrowser(plan: { sampleRate?: number; throws?: boolean; stuck?: boolean; unloadable?: boolean; loading?: () => Promise<void> } = {}) {
  const contexts: FakeContext[] = [];
  const makers: FakeMaker[] = [];
  class FakeContext {
    readonly sampleRate = plan.sampleRate ?? 48_000;
    state = 'suspended';
    currentTime = 0;
    baseLatency = 0.005;
    outputLatency = 0.015;
    stamp = { contextTime: 0, performanceTime: 0 };
    onstatechange: (() => void) | null = null;
    readonly destination = {};
    readonly orders: SpeakerOrder[] = [];
    readonly node = { port: { postMessage: (order: SpeakerOrder) => this.orders.push(order), onmessage: null as ((event: { data: Notice }) => void) | null }, connect: (next: unknown) => next, onprocessorerror: null as (() => void) | null };
    readonly audioWorklet = { addModule: async () => (plan.unloadable ? Promise.reject(new Error('404')) : plan.loading?.()) };
    getOutputTimestamp = () => this.stamp;
    resume(): Promise<void> {
      if (plan.stuck) return new Promise(() => {});
      this.state = 'running';
      return Promise.resolve();
    }
    close(): Promise<void> {
      this.state = 'closed';
      return Promise.resolve();
    }
    tell(notice: Notice): void {
      this.node.port.onmessage!({ data: notice });
    }
  }
  class FakeMaker {
    readonly orders: MakerOrder[] = [];
    isRunning = true;
    onerror: (() => void) | null = null;
    postMessage(order: MakerOrder): void {
      this.orders.push(order);
    }
    terminate(): void {
      this.isRunning = false;
    }
  }
  const devices = {
    context: () => {
      if (plan.throws) throw new Error('音の出口が無い');
      const context = new FakeContext();
      contexts.push(context);
      return context;
    },
    speaker: (context: FakeContext) => context.node,
    maker: () => {
      const maker = new FakeMaker();
      makers.push(maker);
      return maker;
    },
  } as unknown as Devices;
  return { contexts, makers, devices, plan };
}

/** 音量の部品（GainNode）を、まねたものに替える。作ったものは、返した配列に並ぶ */
export function stubGains(): { gain: { value: number; setTargetAtTime: ReturnType<typeof vi.fn> } }[] {
  const gains: ReturnType<typeof stubGains> = [];
  vi.stubGlobal('GainNode', class {
    readonly gain: { value: number; setTargetAtTime: ReturnType<typeof vi.fn> };
    constructor(_: unknown, { gain }: { gain: number }) {
      this.gain = { value: gain, setTargetAtTime: vi.fn() };
      gains.push(this);
    }
    connect(next: unknown): unknown {
      return next;
    }
  });
  return gains;
}
