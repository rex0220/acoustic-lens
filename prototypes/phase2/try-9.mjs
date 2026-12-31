// 短い管(0.2 m)と弱い息: 上の倍音が先に鳴るのは、どんなときか
import { blow, describe, line } from './blow.mjs';
for (const [left, decay] of [['open', .5], ['open', 2], ['open', 10], ['closed', 10]]) for (const P of [80, 120, 150, 200]) console.log(left, decay + ' 秒', P + ' Pa', line(describe(blow({ left, length: .2, decay }, P, {}, 2.03))).slice(0, 90));
