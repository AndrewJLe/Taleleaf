/** The size of the open book, in pixels. */
export const WIDTH = 1080;
export const HEIGHT = 628;
const HALF = WIDTH / 2;

/** The outline of a page, or of one of the sheets under it. The left page unless `right`. */
function sheet(under: number, right = false) {
  const edge = 3 - under * 1.9;
  const foot = HEIGHT + under * 1.7;
  const x = (across: number) => (right ? WIDTH - across : across).toFixed(1);
  const y = (down: number) => down.toFixed(1);
  return (
    `M${x(edge)} ${y(15 + under * 0.5)}C${x(120)} ${y(-3 + under * 0.3)} ${x(390)} ${y(-9 + under * 0.3)} ${x(HALF)} 24` +
    `V${y(foot + 8)}C${x(390)} ${y(foot - 24)} ${x(120)} ${y(foot - 17)} ${x(edge)} ${y(foot)}z`
  );
}
const LEFT = sheet(0);
export const RIGHT = sheet(0, true);
const SHEETS = Array.from({ length: 8 }, (_, i) => 8 - i);

/** An open book: a cloth cover, the edges of its pages, and the two that are showing. */
export function Book() {
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="tour-book" aria-hidden>
      <defs>
        <linearGradient id="tour-left">
          <stop offset="0" className="tour-paper2" />
          <stop offset=".55" className="tour-paper" />
          <stop offset=".8" className="tour-paper2" />
          <stop offset=".93" className="tour-fold1" />
          <stop offset=".985" className="tour-fold2" />
          <stop offset="1" className="tour-fold3" />
        </linearGradient>
        <linearGradient id="tour-right">
          <stop offset="0" className="tour-fold3" />
          <stop offset=".02" className="tour-fold1" />
          <stop offset=".09" className="tour-paper2" />
          <stop offset=".24" className="tour-paper" />
          <stop offset="1" className="tour-paper2" />
        </linearGradient>
        <linearGradient id="tour-cloth" x2="0" y2="1">
          <stop offset="0" className="tour-cloth1" />
          <stop offset="1" className="tour-cloth2" />
        </linearGradient>
        <filter id="tour-far" x="-10%" y="-10%" width="120%" height="130%">
          <feGaussianBlur stdDeviation="30" />
        </filter>
        <filter id="tour-near" x="-5%" y="-5%" width="110%" height="115%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>
      <path filter="url(#tour-far)" className="tour-shadow" d={`M30 90H1050V${HEIGHT + 44}H30z`} />
      <path filter="url(#tour-near)" className="tour-shadow" d={`M-6 60H1086V${HEIGHT + 24}H-6z`} />
      <path
        fill="url(#tour-cloth)"
        d={`M-22 26q0-12 12-12H1090q12 0 12 12V${HEIGHT + 13}q0 11-11 11H562q-6 0-9 4h-26q-3-4-9-4H-11q-11 0-11-11z`}
      />
      <path className="tour-hem" d={`M-19 ${HEIGHT + 10}V27q0-10 10-10H1089q10 0 10 10V${HEIGHT + 10}`} />
      <path className="tour-ribbon" d={`M590 ${HEIGHT - 20}h22v72l-11-10-11 10z`} />
      <path className="tour-shade-under" d={`M590 ${HEIGHT + 10}h22v18h-22z`} />
      {SHEETS.flatMap((under) =>
        [false, true].map((right) => (
          <path
            key={`${under}${right}`}
            className={under % 2 ? "tour-edge" : "tour-edge tour-edge2"}
            d={sheet(under, right)}
          />
        )),
      )}
      <path fill="url(#tour-left)" className="tour-outline" d={LEFT} />
      <path fill="url(#tour-right)" className="tour-outline" d={RIGHT} />
    </svg>
  );
}

/** One page by itself, for while it's being turned. */
export function Page({ right = false }: { right?: boolean }) {
  return (
    <svg viewBox={`${right ? HALF : 0} 0 ${HALF} ${HEIGHT}`} className="tour-book" aria-hidden>
      <path fill={`url(#tour-${right ? "right" : "left"})`} className="tour-outline" d={right ? RIGHT : LEFT} />
    </svg>
  );
}
