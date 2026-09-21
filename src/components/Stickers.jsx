/* پس‌زمینهٔ فروشگاه: یک پترن تکرارشونده + چند استیکر گربهٔ کارتونی.
   همه‌چیز با currentColor/توکن رنگ کشیده می‌شود تا با تم ادمین عوض شود.
   لایه position:fixed و pointer-events:none است — روی هیچ کلیکی نمی‌افتد. */

const PATTERN_TILE = {
  // رد پنجه
  paws: {
    size: 64,
    node: (
      <g fill="currentColor">
        <ellipse cx="22" cy="28" rx="7" ry="5.6" />
        <circle cx="12" cy="18" r="3.1" />
        <circle cx="19" cy="14" r="3.1" />
        <circle cx="26" cy="15" r="3.1" />
        <circle cx="32" cy="20" r="3.1" />
        <ellipse cx="48" cy="56" rx="5" ry="4" transform="rotate(20 48 56)" />
        <circle cx="42" cy="49" r="2.2" />
        <circle cx="47" cy="46" r="2.2" />
        <circle cx="52" cy="47" r="2.2" />
      </g>
    ),
  },
  // ماهی
  fish: {
    size: 68,
    node: (
      <g fill="currentColor">
        <path d="M8 22c8-9 22-9 28 0-6 9-20 9-28 0Z" />
        <path d="M36 22l8-6v12l-8-6Z" />
        <circle cx="15" cy="21" r="1.6" fill="#fff" />
        <path d="M40 54c6-7 17-7 22 0-5 7-16 7-22 0Z" opacity=".75" />
        <path d="M62 54l6-4.5v9L62 54Z" opacity=".75" />
      </g>
    ),
  },
  // خال و ستاره
  dots: {
    size: 56,
    node: (
      <g fill="currentColor">
        <circle cx="14" cy="14" r="3.4" />
        <circle cx="42" cy="38" r="2.2" />
        <path d="M40 10l1.8 4.2L46 16l-4.2 1.8L40 22l-1.8-4.2L34 16l4.2-1.8L40 10Z" />
        <path d="M14 40l1.3 3L18 44l-2.7 1.3L14 48l-1.3-2.7L10 44l2.7-1L14 40Z" />
      </g>
    ),
  },
  // استخوان
  bones: {
    size: 72,
    node: (
      <g fill="currentColor">
        <path d="M12 24a5 5 0 0 1 8-4 5 5 0 0 1 4 4h14a5 5 0 0 1 4-4 5 5 0 1 1 3 9 5 5 0 0 1-7 3H24a5 5 0 0 1-7-3 5 5 0 0 1-5-5Z" />
        <g opacity=".7" transform="translate(30 38) rotate(28)">
          <path d="M0 8a3.6 3.6 0 0 1 5.8-2.9A3.6 3.6 0 0 1 8.7 8h10a3.6 3.6 0 0 1 2.9-2.9A3.6 3.6 0 1 1 23.8 12a3.6 3.6 0 0 1-5.1 2.2H8.7A3.6 3.6 0 0 1 3.6 12 3.6 3.6 0 0 1 0 8Z" />
        </g>
      </g>
    ),
  },
}

/* --- گربه‌ها؛ هرکدام viewBox 0 0 100 100 --- */
const Face = ({ sleep }) =>
  sleep ? (
    <g stroke="#fff" strokeWidth="3.4" strokeLinecap="round" fill="none">
      <path d="M38 44c2.5 2.6 6.5 2.6 9 0" />
      <path d="M53 44c2.5 2.6 6.5 2.6 9 0" />
    </g>
  ) : (
    <g fill="#fff">
      <circle cx="42" cy="42" r="3.4" />
      <circle cx="58" cy="42" r="3.4" />
      <path d="M46 50h8l-4 4-4-4Z" />
    </g>
  )

const CATS = {
  sit: (
    <g fill="currentColor">
      <path d="M29 40 24 17l21 12z" />
      <path d="M71 40 76 17 55 29z" />
      <circle cx="50" cy="43" r="23" />
      <path d="M32 60h36c6 13 8 23 8 31H24c0-8 2-18 8-31Z" />
      <path
        d="M76 90c15 1 20-9 15-20"
        fill="none"
        stroke="currentColor"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <Face />
    </g>
  ),
  loaf: (
    <g fill="currentColor">
      <path d="M26 44 21 24l18 11z" />
      <path d="M74 44 79 24 61 35z" />
      <path d="M16 82c0-22 15-36 34-36s34 14 34 36z" />
      <path d="M12 82h76c2 0 2 6 0 6H12c-2 0-2-6 0-6Z" />
      <Face sleep />
    </g>
  ),
  peek: (
    <g fill="currentColor">
      <path d="M29 44 24 21l21 12z" />
      <path d="M71 44 76 21 55 33z" />
      <circle cx="50" cy="47" r="24" />
      <rect x="20" y="68" width="18" height="14" rx="7" />
      <rect x="62" y="68" width="18" height="14" rx="7" />
      <Face />
    </g>
  ),
  head: (
    <g fill="currentColor">
      <path d="M27 42 22 18l22 13z" />
      <path d="M73 42 78 18 56 31z" />
      <circle cx="50" cy="48" r="26" />
      <g stroke="#fff" strokeWidth="2.6" strokeLinecap="round">
        <path d="M18 46h12M18 54h12M82 46H70M82 54H70" />
      </g>
      <Face />
    </g>
  ),
}

/* چیدمان ثابت است تا با هر رندر جای گربه‌ها نپرد */
const PLACEMENT = [
  { k: 'sit', top: '8%', left: '4%', size: 108, rot: -8, o: 0.1, d: '0s' },
  { k: 'peek', top: '26%', left: '78%', size: 92, rot: 10, o: 0.09, d: '-1.6s' },
  { k: 'loaf', top: '52%', left: '6%', size: 96, rot: 6, o: 0.085, d: '-3.2s' },
  { k: 'head', top: '68%', left: '72%', size: 86, rot: -12, o: 0.1, d: '-2.4s' },
  { k: 'sit', top: '88%', left: '40%', size: 78, rot: 14, o: 0.07, d: '-4s' },
]

export default function Stickers({ pattern = 'paws', cats = true }) {
  const tile = PATTERN_TILE[pattern]

  return (
    <div className="stickers" aria-hidden="true">
      {tile && (
        <svg className="stickers__pattern" width="100%" height="100%">
          <defs>
            <pattern id="pt" width={tile.size} height={tile.size} patternUnits="userSpaceOnUse">
              {tile.node}
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#pt)" />
        </svg>
      )}

      {cats &&
        PLACEMENT.map((c, i) => (
          <svg
            key={i}
            className="stickers__cat"
            viewBox="0 0 100 100"
            style={{
              top: c.top,
              insetInlineStart: c.left,
              width: c.size,
              height: c.size,
              opacity: c.o,
              '--rot': `${c.rot}deg`,
              animationDelay: c.d,
            }}
          >
            {CATS[c.k]}
          </svg>
        ))}
    </div>
  )
}
