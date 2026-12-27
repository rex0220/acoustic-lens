// 音の出口（AudioWorklet。AD-17）。queue.ts を、ブラウザーにつなぐだけのもの。
import { createQueue, type Part, type PlayOrder } from './queue';

export type SpeakerOrder =
  /** 音を作る側へつながる道 */
  | { readonly type: 'connect'; readonly port: MessagePort }
  | { readonly type: 'play'; readonly order: PlayOrder }
  | { readonly type: 'stop'; readonly id: number };

// AudioWorklet の中だけにあるもの。TypeScript の型に、まだ無い
declare const currentFrame: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void;

registerProcessor(
  'speaker',
  class extends AudioWorkletProcessor {
    #maker: MessagePort | null = null;
    readonly #queue = createQueue(
      (notice) => this.port.postMessage(notice),
      (id, next) => this.#maker?.postMessage({ id, next }),
    );

    constructor() {
      super();
      this.port.onmessage = ({ data }: MessageEvent<SpeakerOrder>) => {
        if (data.type === 'connect') {
          this.#maker = data.port;
          this.#maker.onmessage = ({ data: part }: MessageEvent<Part>) => this.#queue.receive(part);
        } else if (data.type === 'play') this.#queue.play(data.order);
        else this.#queue.stop(data.id);
      };
    }

    process(_: unknown, [[out]]: [[Float32Array]]): boolean {
      this.#queue.fill(out, currentFrame);
      return true;
    }
  },
);
