import { Fragment } from 'react';

/** 値を「/」でつなぐ。2 本の値は長いので、狭ければ「/」の後で折り返す */
export const joined = (values: readonly string[], unit = '') => values.map((value, i) => (
  <Fragment key={i}>
    <span className="whitespace-nowrap">{i < values.length - 1 ? `${value}/` : `${value}${unit}`}</span>
    <wbr />
  </Fragment>
));
