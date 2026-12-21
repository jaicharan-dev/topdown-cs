/**
 * A rank's mark, drawn as cut metal.
 *
 * The vocabulary is military: chevrons, then pips under a fixed three
 * chevrons, then bars, diamonds and stars. See RANKS in lib/ranks.js for
 * which rank carries which.
 *
 * ---- Why every shape is drawn three times ----
 *
 * A flat shape filled with a gradient reads as a coloured sticker. What
 * makes it read as metal is facets: the surface broken along ridges, one
 * side catching the light and the other falling away. So each mark is the
 * silhouette in the rank's own metal, then a white overlay on the faces
 * turned toward the light and a black one on the faces turned away.
 *
 * The overlays are plain white and black at fixed opacity rather than
 * lighter and darker versions of each metal. That is the whole reason one
 * set of shapes works in graphite, bronze, copper, silver, gold, sapphire
 * and amethyst without being redrawn, and why adding a metal later costs
 * nothing.
 *
 * One light source, upper left, throughout. If the diamonds were lit from
 * the left and the chevrons from the right the set would feel subtly wrong
 * in a way nobody could point at.
 */

import React, { useId } from 'react';
import { METALS } from '@site/src/lib/ranks';
import styles from './styles.module.css';

/* Shared geometry, in a 56 unit box. Shapes are drawn around their own
   origin and placed with a transform, so the same path serves one, two or
   three of a thing. */
const CHEVRON = {
  base: 'M-13 4.5 L0 -4.5 L13 4.5 L13 8.5 L0 -0.5 L-13 8.5 Z',
  /* The band has a ridge along its middle: top half toward the light. */
  light: 'M-13 4.5 L0 -4.5 L13 4.5 L13 6.5 L0 -2.5 L-13 6.5 Z',
  dark: 'M-13 6.5 L0 -2.5 L13 6.5 L13 8.5 L0 -0.5 L-13 8.5 Z',
  /* The right arm points away from an upper left light, so it loses a
     little more than the left one. */
  away: 'M0 -4.5 L13 4.5 L13 8.5 L0 -0.5 Z',
};

const PIP = {
  base: 'M0 -4 L4 0 L0 4 L-4 0 Z',
  light: 'M0 0 L-4 0 L0 -4 Z',
  dark: 'M0 0 L0 4 L4 0 Z',
};

const DIAMOND = {
  base: 'M0 -10 L7.5 0 L0 10 L-7.5 0 Z',
  light: 'M0 0 L-7.5 0 L0 -10 Z',
  mild: 'M0 0 L-7.5 0 L0 10 Z',
  dark: 'M0 0 L0 10 L7.5 0 Z',
};

/* A five pointed star with a ridge running from the centre out to each tip,
   so every point is two faces rather than one. Ten in all. */
const STAR = {
  base:
    'M0 -10 L2.24 -3.09 L9.51 -3.09 L3.63 1.18 L5.88 8.09 L0 3.82 ' +
    'L-5.88 8.09 L-3.63 1.18 L-9.51 -3.09 L-2.24 -3.09 Z',
  light: [
    'M0 0 L0 -10 L2.24 -3.09 Z',
    'M0 0 L9.51 -3.09 L3.63 1.18 Z',
    'M0 0 L5.88 8.09 L0 3.82 Z',
    'M0 0 L-5.88 8.09 L-3.63 1.18 Z',
    'M0 0 L-9.51 -3.09 L-2.24 -3.09 Z',
  ],
  dark: [
    'M0 0 L-2.24 -3.09 L0 -10 Z',
    'M0 0 L2.24 -3.09 L9.51 -3.09 Z',
    'M0 0 L3.63 1.18 L5.88 8.09 Z',
    'M0 0 L0 3.82 L-5.88 8.09 Z',
    'M0 0 L-3.63 1.18 L-9.51 -3.09 Z',
  ],
};

/** Opacities tuned once, against gold, which is the least forgiving metal. */
const LIT = 0.3;
const SHADE = 0.34;

function Chevron({ x, y, scale, fill }) {
  return (
    <g transform={`translate(${x},${y}) scale(${scale})`}>
      <path d={CHEVRON.base} fill={fill} />
      <path d={CHEVRON.light} fill="#fff" opacity={LIT} />
      <path d={CHEVRON.dark} fill="#000" opacity={SHADE} />
      <path d={CHEVRON.away} fill="#000" opacity="0.16" />
    </g>
  );
}

function Pip({ x, y, scale, fill }) {
  return (
    <g transform={`translate(${x},${y}) scale(${scale})`}>
      <path d={PIP.base} fill={fill} />
      <path d={PIP.light} fill="#fff" opacity="0.34" />
      <path d={PIP.dark} fill="#000" opacity="0.36" />
    </g>
  );
}

function Bar({ y, scale, fill }) {
  return (
    <g transform={`translate(28,${y}) scale(${scale})`}>
      <rect x="-15" y="-3" width="30" height="6" rx="1.7" fill={fill} />
      <rect x="-14.4" y="-3" width="28.8" height="2.4" rx="1.2" fill="#fff" opacity="0.4" />
      <rect x="-14.4" y="0.7" width="28.8" height="2.3" rx="1.1" fill="#000" opacity="0.3" />
    </g>
  );
}

function Diamond({ x, y, scale, fill }) {
  return (
    <g transform={`translate(${x},${y}) scale(${scale})`}>
      <path d={DIAMOND.base} fill={fill} />
      <path d={DIAMOND.light} fill="#fff" opacity="0.36" />
      <path d={DIAMOND.mild} fill="#000" opacity="0.14" />
      <path d={DIAMOND.dark} fill="#000" opacity="0.38" />
    </g>
  );
}

function Star({ x, y, scale, fill }) {
  return (
    <g transform={`translate(${x},${y}) scale(${scale})`}>
      <path d={STAR.base} fill={fill} />
      {STAR.light.map((d, i) => (
        <path key={`l${i}`} d={d} fill="#fff" opacity="0.32" />
      ))}
      {STAR.dark.map((d, i) => (
        <path key={`d${i}`} d={d} fill="#000" opacity="0.36" />
      ))}
    </g>
  );
}

/* One baton of the Master mark: a shaft with a band near each end and a
   capped ferrule, bevelled along its length like the bars. */
function Baton({ rotate, fill }) {
  return (
    <g transform={`rotate(${rotate} 28 35)`}>
      <rect x="8" y="32.7" width="40" height="4.6" rx="2.3" fill={fill} />
      <rect x="8" y="32.7" width="40" height="1.9" rx="0.95" fill="#fff" opacity="0.34" />
      <rect x="8" y="35.5" width="40" height="1.8" rx="0.9" fill="#000" opacity="0.32" />
      <rect x="12.8" y="31" width="2.5" height="8" rx="1.1" fill={fill} />
      <rect x="40.7" y="31" width="2.5" height="8" rx="1.1" fill={fill} />
      <circle cx="9.3" cy="35" r="3" fill={fill} />
      <circle cx="46.7" cy="35" r="3" fill={fill} />
      <circle cx="9.3" cy="34.2" r="1.3" fill="#fff" opacity="0.5" />
      <circle cx="46.7" cy="34.2" r="1.3" fill="#fff" opacity="0.5" />
    </g>
  );
}

/** The marks, keyed by the `insignia` field on a rank. */
const MARKS = {
  'chevron-1': (f) => [<Chevron key="a" x={28} y={30} scale={1.55} fill={f} />],
  'chevron-2': (f) => [
    <Chevron key="a" x={28} y={20} scale={1.45} fill={f} />,
    <Chevron key="b" x={28} y={36} scale={1.45} fill={f} />,
  ],
  'chevron-3': (f) => [
    <Chevron key="a" x={28} y={15} scale={1.4} fill={f} />,
    <Chevron key="b" x={28} y={28} scale={1.4} fill={f} />,
    <Chevron key="c" x={28} y={41} scale={1.4} fill={f} />,
  ],
  'pip-1': (f) => [...stack(f), <Pip key="p" x={28} y={47} scale={1.15} fill={f} />],
  'pip-2': (f) => [
    ...stack(f),
    <Pip key="p1" x={20} y={47} scale={1.1} fill={f} />,
    <Pip key="p2" x={36} y={47} scale={1.1} fill={f} />,
  ],
  'pip-3': (f) => [
    ...stack(f),
    <Pip key="p1" x={14} y={47} scale={1} fill={f} />,
    <Pip key="p2" x={28} y={47} scale={1} fill={f} />,
    <Pip key="p3" x={42} y={47} scale={1} fill={f} />,
  ],
  'bar-1': (f) => [<Bar key="a" y={28} scale={1.5} fill={f} />],
  'bar-2': (f) => [
    <Bar key="a" y={19} scale={1.45} fill={f} />,
    <Bar key="b" y={37} scale={1.45} fill={f} />,
  ],
  'diamond-1': (f) => [<Diamond key="a" x={28} y={28} scale={2.1} fill={f} />],
  'diamond-2': (f) => [
    <Diamond key="a" x={15} y={28} scale={1.45} fill={f} />,
    <Diamond key="b" x={41} y={28} scale={1.45} fill={f} />,
  ],
  'diamond-3': (f) => [
    <Diamond key="a" x={28} y={15} scale={1.3} fill={f} />,
    <Diamond key="b" x={15} y={40} scale={1.3} fill={f} />,
    <Diamond key="c" x={41} y={40} scale={1.3} fill={f} />,
  ],
  'star-1': (f) => [<Star key="a" x={28} y={28} scale={2.45} fill={f} />],
  'star-2': (f) => [
    <Star key="a" x={15} y={28} scale={1.5} fill={f} />,
    <Star key="b" x={41} y={28} scale={1.5} fill={f} />,
  ],
  'star-3': (f) => [
    <Star key="a" x={28} y={15} scale={1.32} fill={f} />,
    <Star key="b" x={14} y={40} scale={1.32} fill={f} />,
    <Star key="c" x={42} y={40} scale={1.32} fill={f} />,
  ],
  master: (f) => [
    <Baton key="b1" rotate={-37} fill={f} />,
    <Baton key="b2" rotate={37} fill={f} />,
    <Star key="s" x={28} y={18} scale={1.55} fill={f} />,
  ],
};

/* Three chevrons squeezed up the box, so the pips below them have room.
   The pip ranks share this, which is why it is a function rather than
   three more entries in the table. */
function stack(fill) {
  return [
    <Chevron key="c1" x={28} y={12} scale={1.25} fill={fill} />,
    <Chevron key="c2" x={28} y={23} scale={1.25} fill={fill} />,
    <Chevron key="c3" x={28} y={34} scale={1.25} fill={fill} />,
  ];
}

/**
 * @param rank   a member of RANKS
 * @param size   drawn width in px
 * @param lit    run the flash. Reserve it for the rank somebody actually
 *               holds: fifteen marks all flashing at once, which is what
 *               the progress page would show, is a slot machine.
 */
export default function RankInsignia({ rank, size = 40, lit = false, className }) {
  if (!rank) return null;
  const metal = METALS[rank.metal] || METALS.graphite;
  const draw = MARKS[rank.insignia] || MARKS['chevron-1'];
  /* Ids are global to the document and several marks can share a page, so
     every instance gets its own. useId is stable across server and client,
     which matters because this renders in the prerendered HTML. */
  const uid = useId().replace(/:/g, '');
  const gid = `m${uid}`;
  const mid = `k${uid}`;

  return (
    <svg
      className={`${styles.mark} ${lit ? styles.lit : ''} ${className || ''}`}
      width={size}
      height={size}
      viewBox="0 0 56 56"
      role="img"
      aria-label={`${rank.name} insignia`}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={metal.stops[0]} />
          <stop offset="0.5" stopColor={metal.stops[1]} />
          <stop offset="1" stopColor={metal.stops[2]} />
        </linearGradient>
        {lit && (
          <linearGradient id={`${gid}s`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.9" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        )}
        {lit && (
          <mask id={mid} maskUnits="userSpaceOnUse" x="0" y="0" width="56" height="56">
            <rect width="56" height="56" fill="#000" />
            <g fill="#fff">{draw('#fff')}</g>
          </mask>
        )}
      </defs>

      {draw(`url(#${gid})`)}

      {lit && (
        /* Masked to the metal itself, so the light crosses the surface
           rather than passing behind a stencil and showing in the gaps
           between chevrons. It travels right to left, against the one on
           the rank's name, and starts later: two sweeps in opposite
           directions read as two events where one would read as a wave. */
        <g mask={`url(#${mid})`}>
          <rect
            className={styles.sweep}
            x="0"
            y="0"
            width="20"
            height="56"
            fill={`url(#${gid}s)`}
          />
        </g>
      )}
    </svg>
  );
}
