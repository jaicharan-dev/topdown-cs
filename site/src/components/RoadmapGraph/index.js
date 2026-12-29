/**
 * A dependency graph drawn as an SVG flowchart, on a canvas that spans the page.
 *
 * Extracted from the DSA roadmap so the CS fundamentals can be shown the same
 * way. Everything here is geometry and interaction. What the nodes mean, where
 * they sit and how far through them the reader is all arrive as props, so
 * adding another graph later is a data file rather than another copy of this.
 *
 * `idPrefix` is not optional in practice: every edge defines an SVG gradient
 * by id, both graphs are in the DOM at the same time (panels are hidden, not
 * unmounted), and duplicate ids would make one graph's wires pick up the
 * other's colours.
 *
 * ---- The view ----
 *
 * Three numbers describe it: how big the graph is drawn (`scale`), how much
 * of it the window shows, and how far along it has been pushed (`view.x`).
 *
 * `scale` comes from the panel, not from the page: the panel is what the
 * graphs were laid out against, so the graph stays the same size whatever
 * else is on screen. The box is then as wide as the page, which is the whole
 * point. Panning used to run into an invisible wall at the panel's edge well
 * short of anything a reader could see, and now the canvas reaches both
 * edges of the window.
 *
 * Both axes pan freely. The box is a window the graph moves behind, not a
 * frame that resizes itself around whatever the graph currently needs.
 *
 * The zoom buttons anchor on the top edge of that window, so whatever is at
 * the top stays at the top and the blocks grow downwards from it rather than
 * the whole graph swelling out of the page in both directions. The wheel and
 * a pinch zoom about the pointer or the fingers instead, which is what a
 * pointer and a pinch are for.
 *
 * The viewBox is computed to match the box, rather than being a fixed
 * `0 0 width height` with preserveAspectRatio making up the difference. That
 * keeps one scale for both axes and leaves no letterboxing to reason about.
 *
 * ---- Why nothing here is clipped ----
 *
 * The svg overflows visibly. The graph is drawn on the page's own dot grid,
 * and clipping it to the band it happens to occupy meant dragging it down
 * sliced it off along an invisible line with canvas on both sides of the
 * cut. The surface is still the size it was, so it is still the part that
 * takes gestures and the page still scrolls above and below it; only the
 * painting escapes. `.csf-tabpanels` sits a layer below the rail and the
 * standing panel, so what escapes passes behind them.
 *
 * ---- Why the view is not React state while you are dragging ----
 *
 * It was, and a phone could not keep up. Every pointermove re-rendered every
 * node, every wire and every gradient, which is a few hundred elements for
 * one attribute's worth of change, and the graph stuttered behind the finger.
 *
 * The whole view is one transform on one `<g>`, so a drag writes that
 * attribute directly, once per animation frame, and commits to React state
 * when the gesture ends. React still owns the view between gestures, which
 * is what the buttons and the reset read.
 *
 * This works because neither the viewBox nor the surface's height depends on
 * the zoom any more. They did, for coarse pointers, which had the side
 * effect that the zoom buttons on a phone grew the window and the graph by
 * the same factor and therefore appeared to do nothing at all.
 *
 * ---- What the gestures take ----
 *
 *  - A plain wheel belongs to the page. Zooming on it would mean a reader
 *    scrolling past the homepage gets caught by the graph, so zoom needs ctrl
 *    or cmd held, which is also what a trackpad pinch sends.
 *  - Touch gets `touch-action: none`, so one finger pans the graph in both
 *    directions and two fingers zoom it. Without that the browser keeps the
 *    vertical axis and the pinch, and pinching the graph zooms the page.
 *    The page is still scrollable from anywhere outside the surface, which
 *    on a phone is the canvas above and below it.
 *  - The buttons work everywhere and need no gesture at all.
 */

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useHistory } from '@docusaurus/router';

const MIN_ZOOM = 0.55;
const MAX_ZOOM = 2.6;

/** What one press of either zoom button is worth. */
const ZOOM_STEP = 1.25;

/**
 * How far out the graph sits when you arrive, on a screen with room.
 *
 * Not 1. Fitted exactly to the width, the blocks are as large as they can
 * be and the whole thing reads as pressed up against the edges of the page
 * with no air around it. A notch out and it sits on the canvas instead,
 * which is what the dot grid is there for.
 *
 * 0.8 is one press of the minus button, and that is the whole reasoning:
 * it is the size people were already reaching for.
 */
const HOME_ZOOM = 1 / ZOOM_STEP;

/**
 * Below this panel width the graph arrives four presses of plus larger.
 *
 * The notch of air that 0.8 buys costs almost nothing when the panel is
 * wide: at 756px the graph still draws at 605. On a 375px phone the panel
 * is 353 and the graph draws at 282, so the same notch throws away 70px of
 * the only 353 there are, and the labels were already at the edge of
 * readable. A phone has no air to spare, so there the graph fits exactly.
 *
 * Fitting exactly turned out not to be enough. Measured on a 375px screen,
 * a fitted graph draws its block cards at 75 by 15 pixels, and the smallest
 * at 44 by 14. That is not small, it is unreadable: the labels are set at
 * 16.5px and then scaled down with everything else. Fitting the whole
 * roadmap on one phone screen was a decision worth reversing, because a
 * roadmap you cannot read is not showing you anything.
 *
 * So on a phone it arrives at roughly twice the width of the screen and is
 * panned with a finger, the way a map is. Three presses past the fitted
 * view, which is the point at which the blocks stop being a squint.
 *
 * The panel, not the page. The panel runs about 25px narrower than the
 * page until the column's own maximum caps it around 756, so by 768 it is
 * already at 735, within 21px of what a 1018px window gives. A rule set at
 * any of the usual page breakpoints therefore handed a laptop-sized panel
 * the phone treatment and drew it larger than the desktop beside it.
 *
 * At 500 the bump reaches a page of roughly 525, which is above every
 * phone held upright, the 430px of the largest among them included, and
 * below any tablet: an iPad mini is 744 and keeps the desktop zoom. A
 * phone turned on its side has the width to spare and keeps it too.
 */
const MOBILE_MAX_PANEL = 500;

/**
 * Three presses past a width fit on a phone, one press out elsewhere.
 *
 * HOME_ZOOM is 1 / 1.25, so one step up from it is exactly 1, the width
 * fit, and three more is 1.25 cubed: 1.953125, comfortably under the 2.6
 * ceiling, so plus still has somewhere to go for anyone who wants more.
 *
 * Written as steps from the fitted view rather than as the number itself,
 * because the number only means anything as a count of button presses.
 *
 * Null panel width means not yet measured.
 */
const homeZoomFor = (panelWidth) =>
  panelWidth && panelWidth <= MOBILE_MAX_PANEL
    ? HOME_ZOOM * ZOOM_STEP ** 4
    : HOME_ZOOM;

/**
 * Where that leaves the view.
 *
 * The same arithmetic the minus button does, so arriving and pressing
 * minus once are the same view rather than two that happen to be close.
 * The button anchors on the middle of the window's top edge, and holding
 * the point `a` still while scaling by k means x becomes a - (a - x) * k;
 * from x = 0 and a = width / 2 that is width * (1 - k) / 2.
 *
 * y stays at 0 because the anchor's own y is 0, so the graph keeps its top
 * where it was and the space the zoom frees up falls below it.
 */
const homeView = (width, panelWidth) => {
  const k = homeZoomFor(panelWidth);
  return { k, x: (width * (1 - k)) / 2, y: 0 };
};

/** Past this many pixels a press is a drag, and must not open a node. */
const DRAG_SLOP = 4;

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

/**
 * Keep the graph within reach.
 *
 * The window runs origin..origin+vis and the content runs value..value+span*k
 * on each axis. Whichever is bigger, the two values below are the positions
 * where their edges line up, so anything between them overlaps. The slack
 * lets the graph be pushed past the edge rather than stopping dead against
 * it: enough to feel loose, not enough to lose it.
 */
function limitWith(frame, next, width, height) {
  if (!frame) return next;
  const axis = (origin, vis, span, value) => {
    const a = origin;
    const b = origin + vis - span * next.k;
    const slack = vis * 0.35;
    return clamp(value, Math.min(a, b) - slack, Math.max(a, b) + slack);
  };
  return {
    k: next.k,
    x: axis(frame.originX, frame.visW, width, next.x),
    // The window's top is graph y = 0, so extra height always falls below the
    // graph and never opens a band above it.
    y: axis(0, height, height, next.y),
  };
}

const isHome = (view, width, panelWidth) => {
  const home = homeView(width, panelWidth);
  return view.k === home.k && view.x === home.x && view.y === home.y;
};

export default function RoadmapGraph({
  nodes,
  edges,
  width,
  height,
  progressFor,
  idPrefix,
  label,
  title,
  meta,
  segmented = false,
}) {
  const [hoveredNode, setHoveredNode] = useState(null);
  // Which block the last press lit, on a phone. Null everywhere else.
  const [focused, setFocused] = useState(null);
  // A function, so the arithmetic runs once rather than on every render.
  // Deterministic from a prop, so the server and the browser agree.
  const [view, setView] = useState(() => homeView(width, null));
  // Measured, so null until the first layout. The server and the first client
  // render both see null and draw the plain fitted graph, which is why they
  // agree.
  const [frame, setFrame] = useState(null);

  const wrapperRef = useRef(null);
  const surfaceRef = useRef(null);
  /** The one <g> that carries the whole view. Written to during a gesture. */
  const layerRef = useRef(null);
  const glideRef = useRef(0);
  const gestureRef = useRef(null);
  /** Every pointer currently down on the surface, by id. Two means a pinch. */
  const pointersRef = useRef(new Map());
  /** The view a gesture has reached but not yet handed back to React. */
  const liveRef = useRef(null);
  const rafRef = useRef(0);
  const movedRef = useRef(false);
  const viewRef = useRef(view);
  viewRef.current = view;
  const frameRef = useRef(frame);
  frameRef.current = frame;

  const history = useHistory();

  const nodeMap = nodes.reduce((acc, node) => {
    acc[node.id] = node;
    return acc;
  }, {});

  // The wrapper keeps the panel's width whatever the surface inside it does,
  // so it is the stable thing to measure. Both it and the page matter: the
  // panel can stay at its maximum while the window around it grows.
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      const rect = wrapper.getBoundingClientRect();
      const pageWidth = document.documentElement.clientWidth;
      if (!rect.width || !pageWidth) return;
      // Whatever the panel gives it, however small. Forcing a readable
      // size instead meant a phone got a graph wider than its screen and had
      // to be panned to see any of it, and a flowchart nobody can see the
      // shape of is not a flowchart. Small and whole beats large and
      // cropped; the zoom is there for reading the labels.
      const scale = rect.width / width;
      const visW = pageWidth / scale;
      const next = {
        boxW: pageWidth,
        // The panel's own width, which is what decides the home zoom.
        panelW: rect.width,
        // Pull the box back to the page's left edge. The wrapper's own
        // position does not depend on this, so measuring it is not circular.
        offsetX: -rect.left,
        scale,
        visW,
        originX: (width - visW) / 2,
      };
      const prev = frameRef.current;
      if (
        prev &&
        prev.boxW === next.boxW &&
        prev.panelW === next.panelW &&
        prev.offsetX === next.offsetX &&
        prev.scale === next.scale
      ) {
        return;
      }
      frameRef.current = next;
      setFrame(next);
      // A graph that has not been moved stays at home when the window
      // changes, but home itself depends on the page width, so crossing the
      // phone line has to move it. Judged against the width it was last
      // measured at, since that is the home it would have been sitting on.
      if (isHome(viewRef.current, width, prev ? prev.panelW : null)) {
        const home = homeView(width, next.panelW);
        if (home.k !== viewRef.current.k) setView(home);
        return;
      }
      setView((current) => limitWith(next, current, width, height));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(wrapper);
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, [width]);

  const limit = useCallback(
    (next) => limitWith(frameRef.current, next, width, height),
    [width, height]
  );

  const transformOf = (v) => `translate(${v.x} ${v.y}) scale(${v.k})`;

  /**
   * Show a view without telling React about it.
   *
   * One attribute on one element, at most once per frame. The alternative,
   * which this replaces, was a setState per pointermove, and a few hundred
   * nodes and wires being diffed sixty times a second is what the stutter
   * on a phone actually was.
   */
  const paint = useCallback((next) => {
    liveRef.current = next;
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const layer = layerRef.current;
      const v = liveRef.current;
      if (layer && v) layer.setAttribute('transform', transformOf(v));
    });
  }, []);

  /** Hand the gesture's result back to React, which owns it from here. */
  const commit = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    const v = liveRef.current;
    liveRef.current = null;
    if (v) setView(v);
  }, []);

  // A render in the middle of a gesture, most often a hover starting as the
  // finger passes over a node, would otherwise put React's older transform
  // back and the graph would jump backwards under the hand.
  useLayoutEffect(() => {
    const layer = layerRef.current;
    const v = liveRef.current;
    if (layer && v) layer.setAttribute('transform', transformOf(v));
  });

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      window.clearTimeout(glideRef.current);
    },
    []
  );

  /** Screen point to graph point, before the view transform. */
  const toLocal = useCallback(
    (clientX, clientY) => {
      const el = surfaceRef.current;
      const f = frameRef.current;
      if (!el || !f) return { x: width / 2, y: 0 };
      const rect = el.getBoundingClientRect();
      return {
        x: (clientX - rect.left) / f.scale + f.originX,
        y: (clientY - rect.top) / f.scale,
      };
    },
    [width]
  );

  /** Zoom while holding one graph point still under the anchor. */
  const zoomAround = useCallback(
    (factor, anchorX, anchorY) => {
      setView((current) => {
        const k = clamp(current.k * factor, MIN_ZOOM, MAX_ZOOM);
        if (k === current.k) return current;
        const ratio = k / current.k;
        return limit({
          k,
          x: anchorX - (anchorX - current.x) * ratio,
          y: anchorY - (anchorY - current.y) * ratio,
        });
      });
    },
    [limit]
  );

  // The buttons anchor on the middle of the top edge: sideways so repeated
  // presses do not walk the graph off to one side, and on the top so whatever
  // is up there stays put and the blocks grow downwards from it.
  const zoomFromButton = (factor) => zoomAround(factor, width / 2, 0);

  // The wheel listener is attached by hand because it has to be able to call
  // preventDefault, and React's own wheel handler is passive.
  useEffect(() => {
    const el = surfaceRef.current;
    if (!el) return undefined;
    const onWheel = (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      // About the pointer, not the top: the reader has said where they mean.
      const point = toLocal(event.clientX, event.clientY);
      zoomAround(Math.pow(0.9985, event.deltaY), point.x, point.y);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [toLocal, zoomAround]);

  /** Begin a one-finger drag from whichever pointer is down. */
  const startPan = useCallback((pointer) => {
    gestureRef.current = {
      mode: 'pan',
      id: pointer.id,
      startX: pointer.x,
      startY: pointer.y,
      view: liveRef.current || viewRef.current,
    };
  }, []);

  /** Begin a pinch from the two pointers that are down. */
  const startPinch = useCallback(() => {
    const [a, b] = [...pointersRef.current.values()];
    if (!a || !b) return;
    const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    gestureRef.current = {
      mode: 'pinch',
      startDist: dist,
      startMidX: (a.x + b.x) / 2,
      startMidY: (a.y + b.y) / 2,
      view: liveRef.current || viewRef.current,
    };
  }, []);

  // Dragging is tracked on the window rather than through setPointerCapture:
  // capturing would redirect the click that follows to the surface, and the
  // nodes would stop opening.
  useEffect(() => {
    const onMove = (event) => {
      const pointers = pointersRef.current;
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      });

      const gesture = gestureRef.current;
      const f = frameRef.current;
      if (!gesture || !f) return;

      if (gesture.mode === 'pinch') {
        const [a, b] = [...pointers.values()];
        if (!a || !b) return;
        const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;

        const k = clamp(
          gesture.view.k * (dist / gesture.startDist),
          MIN_ZOOM,
          MAX_ZOOM
        );
        const ratio = k / gesture.view.k;
        // The anchor is where the fingers first were, held still in graph
        // space, and the midpoint's own travel is added on top so a pinch
        // that also slides moves the graph with it.
        const anchor = toLocal(gesture.startMidX, gesture.startMidY);
        movedRef.current = true;
        paint(
          limit({
            k,
            x:
              anchor.x -
              (anchor.x - gesture.view.x) * ratio +
              (midX - gesture.startMidX) / f.scale,
            y:
              anchor.y -
              (anchor.y - gesture.view.y) * ratio +
              (midY - gesture.startMidY) / f.scale,
          })
        );
        return;
      }

      if (event.pointerId !== gesture.id) return;
      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      if (Math.abs(dx) + Math.abs(dy) > DRAG_SLOP) movedRef.current = true;
      paint(
        limit({
          k: gesture.view.k,
          x: gesture.view.x + dx / f.scale,
          y: gesture.view.y + dy / f.scale,
        })
      );
    };

    const onEnd = (event) => {
      const pointers = pointersRef.current;
      if (!pointers.delete(event.pointerId)) return;

      // Lifting one finger out of a pinch hands the gesture to the finger
      // still down rather than ending it. Ending it meant the graph froze
      // until you let go completely and started again.
      if (pointers.size === 1 && gestureRef.current?.mode === 'pinch') {
        commit();
        startPan([...pointers.values()][0]);
        return;
      }
      if (pointers.size > 0) return;

      gestureRef.current = null;
      commit();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, [limit, paint, commit, startPan, startPinch, toLocal]);

  const onPointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    movedRef.current = false;
    // A hand on the map ends any glide still running, so a finger is never
    // dragging something that is also moving by itself.
    window.clearTimeout(glideRef.current);
    if (layerRef.current) layerRef.current.removeAttribute('data-gliding');
    pointersRef.current.set(event.pointerId, {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    });
    if (pointersRef.current.size >= 2) startPinch();
    else startPan({ id: event.pointerId, x: event.clientX, y: event.clientY });
  };

  /**
   * The band of screen a reader can actually see the map in.
   *
   * Not the surface: the surface is the box the graph was fitted into and
   * the graph is painted well outside it. Not the window either, because
   * the top of it is behind the navbar and the status card and the bottom
   * of it is behind the tab bar. What is left between those is where a
   * block has to land for somebody to be looking at it.
   *
   * Measured rather than read from the stylesheet, because the navbar
   * tucks itself away on the way down the page and when it has, that
   * strip of screen is the reader's again.
   */
  const bandCentre = () => {
    const vh = window.innerHeight;
    let top = 0;
    let bottom = vh;
    const nav = document.querySelector('.navbar');
    const status = document.querySelector('.csf-top-status');
    const bar = document.querySelector('.csf-bottom-bar');
    if (nav) top = Math.max(top, nav.getBoundingClientRect().bottom);
    if (status) top = Math.max(top, status.getBoundingClientRect().bottom);
    if (bar) bottom = Math.min(bottom, bar.getBoundingClientRect().top);
    // Something is wrong with the measurement rather than with the screen.
    if (bottom - top < 120) {
      top = 0;
      bottom = vh;
    }
    return { x: window.innerWidth / 2, y: (top + bottom) / 2 };
  };

  /** Let the next transform animate rather than jump to its new place. */
  const glide = () => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.setAttribute('data-gliding', 'true');
    window.clearTimeout(glideRef.current);
    glideRef.current = window.setTimeout(() => {
      const el = layerRef.current;
      if (el) el.removeAttribute('data-gliding');
    }, 480);
  };

  /**
   * Slide the map until this block sits in the middle of that band.
   *
   * toLocal turns the screen point into the coordinates the layer's own
   * transform is written in, and from there it is one subtraction: the
   * offset that puts the block's centre on that point. The pan limit still
   * applies, so a block near a corner of the map stops where the map runs
   * out of travel rather than being dragged off its own edge.
   */
  const centreOn = (node) => {
    const point = bandCentre();
    const target = toLocal(point.x, point.y);
    glide();
    setView((current) =>
      limit({
        k: current.k,
        x: target.x - node.x * current.k,
        y: target.y - node.y * current.k,
      })
    );
  };

  const openNode = (node) => {
    // A drag that ends on a node is a drag, not a click on that node.
    if (movedRef.current) {
      movedRef.current = false;
      return;
    }
    if (!node.href) return;

    /*
     * Two presses on a phone, one everywhere else.
     *
     * A map wider and taller than the screen is a map most of which is
     * somewhere off the side of it, and the block a thumb lands on is as
     * likely to be half under the tab bar as anywhere. So the first press
     * brings it to the middle and lights it, and the second one opens it.
     *
     * The first press is not a wasted one. It answers where this block
     * sits among the others, which is the whole reason the roadmap is a
     * map, and it leaves what you want to press next in the easiest place
     * on the screen to hit.
     *
     * The light stays on until another block takes it, so a reader who
     * pans away and comes back still opens the block on one press. A
     * laptop keeps the single click: the map fits there, and the sidebar
     * is already on the page.
     */
    const f = frameRef.current;
    const phone = Boolean(f && f.panelW && f.panelW <= MOBILE_MAX_PANEL);

    if (phone && focused !== node.id) {
      setFocused(node.id);
      centreOn(node);
      return;
    }

    history.push(node.href);
  };

  // Endpoints of a connector: bottom of the source, top of the target.
  // `toOffset` nudges the arrival point so two parents landing on one child do
  // not stack on the same pixel; `fromOffset` does the same for the departure
  // point, which matters for a hub with several children. Without it every
  // wire out of the hub shares one vertical stem and they draw on top of each
  // other.
  const getPorts = (edge) => {
    const source = nodeMap[edge.from];
    const target = nodeMap[edge.to];
    if (!source || !target) return null;
    return {
      x1: source.x + (edge.fromOffset || 0),
      y1: source.y + source.h / 2,
      x2: target.x + (edge.toOffset || 0),
      y2: target.y - target.h / 2,
      source,
      target,
    };
  };

  // Orthogonal connector: drop, round the corner, traverse, round, drop in.
  //
  // `viaX` adds one more pair of turns in front of that: drop, step across
  // to viaX, drop again, and only then make the usual run. It is for a wire
  // that has to get past a row it would otherwise pass straight through.
  //
  // Without it such a wire needs its own departure point, far enough along
  // its parent's edge to line up with a clear column, and then two lines
  // leave one box side by side where a reader expects one. With it the wire
  // starts on the same stem as its siblings and steps aside on the way
  // down, which is what a reader reads as one line branching.
  //
  // `viaY` is where that step happens, defaulting to halfway to the lane.
  // Siblings that share x1, viaX and viaY draw the same first three
  // segments, so they overlap exactly and render as one trunk.
  const getConnectorPath = (edge) => {
    const p = getPorts(edge);
    if (!p) return '';
    const { x1, y1, x2, y2, source, target } = p;

    // `side` leaves and arrives on the vertical edges instead of the
    // horizontal ones, for a node that sits beside its neighbour rather
    // than above it.
    //
    // The default geometry assumes downward flow: it leaves the bottom and
    // arrives at the top, and lays its horizontal run halfway between the
    // two. Put two nodes on one row and that halfway point has nowhere to
    // go, so the wire becomes a flat staple with corner radii crushed to
    // nothing, which is what a sideways edge looked like before this
    // existed. Worse, a node slightly below its neighbour draws its wire
    // backwards, up and over itself.
    //
    // On one row the two y values match and this is a single straight
    // line, which is the whole point: the reader sees the two boxes are
    // joined without a wire drawing attention to itself.
    if (edge.side) {
      const goRight = target.x > source.x;
      const sx = source.x + (goRight ? source.w / 2 : -source.w / 2);
      const tx = target.x + (goRight ? -target.w / 2 : target.w / 2);
      const sy = source.y + (edge.fromOffset || 0);
      const ty = target.y + (edge.toOffset || 0);

      if (Math.abs(sy - ty) < 1) return `M ${sx} ${sy} L ${tx} ${ty}`;

      // Not level: out, turn, run vertically in a lane of its own, turn in.
      const laneX = sx + (tx - sx) / 2 + (edge.laneOffset || 0);
      const dx = laneX > sx ? 1 : -1;
      const dy = ty > sy ? 1 : -1;
      const r = Math.min(
        18,
        Math.abs(laneX - sx),
        Math.abs(tx - laneX),
        Math.abs(ty - sy) / 2
      );
      return [
        `M ${sx} ${sy}`,
        `L ${laneX - dx * r} ${sy}`,
        `Q ${laneX} ${sy} ${laneX} ${sy + dy * r}`,
        `L ${laneX} ${ty - dy * r}`,
        `Q ${laneX} ${ty} ${laneX + dx * r} ${ty}`,
        `L ${tx} ${ty}`,
      ].join(' ');
    }

    // Halfway down by default. `laneOffset` moves the horizontal run to its
    // own lane, so two wires heading the same way out of one node do not lay
    // their long segments on top of each other.
    const laneY = y1 + (y2 - y1) / 2 + (edge.laneOffset || 0);

    if (edge.viaX != null) {
      const viaX = edge.viaX;
      const viaY = edge.viaY != null ? edge.viaY : y1 + (laneY - y1) / 2;
      const d1 = viaX > x1 ? 1 : -1;
      const d2 = x2 > viaX ? 1 : -1;
      const r1 = Math.min(
        18,
        Math.abs(viaX - x1) / 2,
        Math.abs(viaY - y1),
        Math.abs(laneY - viaY) / 2
      );
      const r2 = Math.min(
        18,
        Math.abs(x2 - viaX) / 2,
        Math.abs(laneY - viaY) / 2,
        Math.abs(y2 - laneY)
      );
      return [
        `M ${x1} ${y1}`,
        `L ${x1} ${viaY - r1}`,
        `Q ${x1} ${viaY} ${x1 + d1 * r1} ${viaY}`,
        `L ${viaX - d1 * r1} ${viaY}`,
        `Q ${viaX} ${viaY} ${viaX} ${viaY + r1}`,
        `L ${viaX} ${laneY - r2}`,
        `Q ${viaX} ${laneY} ${viaX + d2 * r2} ${laneY}`,
        `L ${x2 - d2 * r2} ${laneY}`,
        `Q ${x2} ${laneY} ${x2} ${laneY + r2}`,
        `L ${x2} ${y2}`,
      ].join(' ');
    }

    if (Math.abs(x1 - x2) < 1) return `M ${x1} ${y1} L ${x2} ${y2}`;
    const dir = x2 > x1 ? 1 : -1;
    const r = Math.min(
      18,
      Math.abs(x2 - x1) / 2,
      Math.abs(laneY - y1),
      Math.abs(y2 - laneY)
    );

    return [
      `M ${x1} ${y1}`,
      `L ${x1} ${laneY - r}`,
      `Q ${x1} ${laneY} ${x1 + dir * r} ${laneY}`,
      `L ${x2 - dir * r} ${laneY}`,
      `Q ${x2} ${laneY} ${x2} ${laneY + r}`,
      `L ${x2} ${y2}`,
    ].join(' ');
  };

  const isEdgeHighlighted = (edge) =>
    Boolean(hoveredNode) && (edge.from === hoveredNode || edge.to === hoveredNode);

  const clearHover = () => setHoveredNode(null);

  // Before the first measurement this is the plain fitted graph, which is what
  // the server renders too.
  const scale = frame ? frame.scale : null;
  const visW = frame ? frame.visW : width;
  const visH = height;
  const originX = frame ? frame.originX : 0;
  const surfaceStyle = frame
    ? {
        width: `${frame.boxW}px`,
        marginLeft: `${frame.offsetX}px`,
        height: `${visH * scale}px`,
      }
    : { aspectRatio: `${width} / ${height}` };

  return (
    <div className="csf-graph-wrapper" ref={wrapperRef}>
      <div className="csf-graph-bar">
        <p className="csf-graph-title">
          {title}
          {/* How long has gone into this section specifically. Quiet, beside
              the heading, because it is a fact about the reader rather than
              a thing to act on. */}
          {meta && <span className="csf-graph-meta">{meta}</span>}
        </p>
        {/* Zoom out and zoom in are one control in two halves. Reset is a
            different kind of action, so it sits apart with an icon that says
            what it does: between a plus and a minus it was just the button in
            the middle, and nothing about it said reset. */}
        <div className="csf-graph-controls">
          <div className="csf-graph-zoom">
            <button
              type="button"
              onClick={() => zoomFromButton(1 / ZOOM_STEP)}
              disabled={view.k <= MIN_ZOOM + 0.001}
              aria-label={`Zoom out of the ${title}`}>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4 8h8" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => zoomFromButton(ZOOM_STEP)}
              disabled={view.k >= MAX_ZOOM - 0.001}
              aria-label={`Zoom into the ${title}`}>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4 8h8M8 4v8" />
              </svg>
            </button>
          </div>
          <button
            type="button"
            className="csf-graph-reset"
            onClick={() => {
              setFocused(null);
              glide();
              setView(homeView(width, frame ? frame.panelW : null));
            }}
            disabled={isHome(view, width, frame ? frame.panelW : null)}
            aria-label={`Reset the ${title}`}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 3.2A4.8 4.8 0 1 1 3.9 5.6" />
              <path d="M8 3.2L5.9 1.9M8 3.2L5.9 4.5" />
            </svg>
          </button>
        </div>
      </div>

      {/* The grabbing cursor is CSS :active rather than a class from the
          gesture ref, because writing a ref does not re-render and the class
          would lag a frame behind the hand. */}
      <div
        className="csf-graph-surface"
        ref={surfaceRef}
        style={surfaceStyle}
        onPointerDown={onPointerDown}>
        <svg
          viewBox={`${originX} 0 ${visW} ${visH}`}
          className="csf-graph-svg"
          preserveAspectRatio="xMidYMid meet"
          role="group"
          aria-label={label}
          onTouchEnd={clearHover}>
          <defs>
            {/* The band every rail flash sweeps. One per map rather than
                one per node: a gradient is referable by id from anywhere in
                the document, and there can be a hundred nodes. */}
            <linearGradient id={`${idPrefix}-rail-sheen`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.5" stopColor="#fff" stopOpacity="0.85" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            {edges.map((edge, index) => {
              const p = getPorts(edge);
              if (!p) return null;
              return (
                <linearGradient
                  key={`grad-${index}`}
                  id={`${idPrefix}-wire-${index}`}
                  gradientUnits="userSpaceOnUse"
                  x1={p.x1}
                  y1={p.y1}
                  x2={p.x2}
                  y2={p.y2}>
                  <stop offset="0%" stopColor={p.source.accent} />
                  <stop offset="100%" stopColor={p.target.accent} />
                </linearGradient>
              );
            })}
          </defs>

          {/* Everything that moves lives in here. */}
          <g
            className="csf-graph-viewport"
            ref={layerRef}
            transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            <g className="csf-graph-edges">
              {edges.map((edge, index) => {
                if (!nodeMap[edge.from] || !nodeMap[edge.to]) return null;

                const highlighted = isEdgeHighlighted(edge);
                const dimmed = hoveredNode && !highlighted;
                const d = getConnectorPath(edge);

                return (
                  <g key={`${edge.from}-${edge.to}-${index}`}>
                    <path
                      d={d}
                      stroke={`url(#${idPrefix}-wire-${index})`}
                      className={`csf-graph-edge ${
                        highlighted ? 'csf-graph-edge--highlighted' : ''
                      } ${dimmed ? 'csf-graph-edge--dimmed' : ''}`}
                    />
                    {highlighted && (
                      <path
                        d={d}
                        stroke={`url(#${idPrefix}-wire-${index})`}
                        className="csf-graph-edge csf-graph-edge__pulse"
                      />
                    )}
                  </g>
                );
              })}
            </g>

            <g className="csf-graph-nodes">
              {nodes.map((node) => {
                // `unit` lets a map say what its bars count. Most count
                // pages; the ones whose nodes are a single long question
                // count that question's checkpoints, and calling those
                // "5 pages" to a screen reader is simply false.
                const {
                  done,
                  total,
                  unit = 'page',
                  points = 0,
                } = progressFor(node.id);
                const hasProgress = done > 0 && total > 0;
                const railWidth = node.w - 36;
                /* A stable number per node, so each box's flash is offset
                   from its neighbours' and the offsets do not shuffle on
                   every render. The id is the only thing to hand that is
                   both stable and different per node. */
                const railSeed = node.id.charCodeAt(0) + node.id.length;
                const doneState =
                  total > 0 && done >= total
                    ? 'complete'
                    : done > 0
                      ? 'partial'
                      : 'none';
                const isHovered = hoveredNode === node.id;
                const isConnected =
                  hoveredNode &&
                  edges.some(
                    (e) =>
                      (e.from === hoveredNode && e.to === node.id) ||
                      (e.to === hoveredNode && e.from === node.id)
                  );
                const isDimmed = hoveredNode && !isHovered && !isConnected;

                return (
                  <g
                    key={node.id}
                    /* `kind` lets a map mark a node as something other
                       than one of its own. The system design map uses it
                       for the CN and DBMS lanes it sends people into:
                       they belong to another tab, and a box that looks
                       identical to the ones around it would not say so. */
                    className={`csf-graph-node-group is-done-${doneState} ${
                      node.kind ? `is-${node.kind}` : ''
                    } ${isHovered ? 'is-hovered' : ''} ${
                      isConnected ? 'is-connected' : ''
                    } ${isDimmed ? 'is-dimmed' : ''} ${
                      focused === node.id ? 'is-focused' : ''
                    }`}
                    transform={`translate(${node.x}, ${node.y})`}
                    style={{
                      '--node-accent': node.accent,
                      // drives the saturation ramp in CSS
                      '--progress': total > 0 ? done / total : 0,
                      cursor: node.href ? 'pointer' : 'inherit',
                    }}
                    onClick={() => openNode(node)}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && node.href) {
                        e.preventDefault();
                        history.push(node.href);
                      }
                    }}
                    onMouseEnter={() => setHoveredNode(node.id)}
                    onMouseLeave={clearHover}
                    onTouchStart={(e) => {
                      e.stopPropagation();
                      setHoveredNode(node.id);
                    }}
                    /* A node with nowhere to go is not a button and does not
                       take focus: a hub node that summarises the graph would
                       otherwise be a tab stop that does nothing when pressed. */
                    {...(node.href ? { tabIndex: '0', role: 'button' } : {})}
                    aria-label={
                      hasProgress
                        ? `${node.label}, ${done} of ${total} done` +
                          (points ? `, worth ${points} points` : '')
                        : total > 0
                          ? `${node.label}, ${total} ${unit}${
                              total === 1 ? '' : 's'
                            }` + (points ? `, worth ${points} points` : '')
                          : node.label
                    }>
                    <rect
                      x={-node.w / 2 - 12}
                      y={-node.h / 2 - 12}
                      width={node.w + 24}
                      height={node.h + 24}
                      fill="transparent"
                      pointerEvents="all"
                      className="csf-graph-hit-box"
                    />

                    <rect
                      x={-node.w / 2}
                      y={-node.h / 2}
                      width={node.w}
                      height={node.h}
                      rx="12"
                      ry="12"
                      pointerEvents="none"
                      className="csf-graph-node-card"
                    />

                    {/* The accent rail along the top edge doubles as the
                        progress bar. Every incoming wire lands on it.

                        A `segmented` map draws one piece per unit instead
                        of a continuous bar, which only makes sense where
                        the total is a small fixed number the reader can
                        count: five checkpoints is five pieces, and a
                        reader can see at a glance which one they are on.
                        A lane of twenty pages would be twenty slivers,
                        which is why this is per map rather than
                        everywhere. */}
                    {segmented && total > 1 && total <= 12 ? (
                      Array.from({ length: total }, (_, piece) => {
                        const gap = 3;
                        const seg = (railWidth - gap * (total - 1)) / total;
                        const lit = piece < done;
                        return (
                          <rect
                            key={piece}
                            x={-node.w / 2 + 18 + piece * (seg + gap)}
                            y={-node.h / 2 - 2}
                            width={seg}
                            height={4}
                            rx="2"
                            pointerEvents="none"
                            className={
                              lit
                                ? 'csf-graph-node-tab-fill'
                                : 'csf-graph-node-tab'
                            }
                            fill={node.accent}
                            {...(lit
                              ? {}
                              : {
                                  style: {
                                    fill: `color-mix(in srgb, ${node.accent} 30%, transparent)`,
                                  },
                                })}
                          />
                        );
                      })
                    ) : (
                      <>
                        <rect
                          x={-node.w / 2 + 18}
                          y={-node.h / 2 - 2}
                          width={railWidth}
                          height={4}
                          rx="2"
                          pointerEvents="none"
                          className="csf-graph-node-tab"
                          fill={node.accent}
                          {...(hasProgress
                            ? {
                                // Inline, because an inline style beats both
                                // the base rule and the theme scoped ones.
                                // Alpha rather than opacity so it reads
                                // correctly on a dark card and on a white one.
                                style: {
                                  fill: `color-mix(in srgb, ${node.accent} 30%, transparent)`,
                                },
                              }
                            : {})}
                        />

                        {hasProgress && (
                          <>
                            <rect
                              x={-node.w / 2 + 18}
                              y={-node.h / 2 - 2}
                              width={Math.max(4, (railWidth * done) / total)}
                              height={4}
                              rx="2"
                              pointerEvents="none"
                              className="csf-graph-node-tab-fill"
                              fill={node.accent}
                            />
                            {/* The flash, clipped to the filled part of the
                                rail. Clipped rather than drawn over it,
                                because at 20% done an unclipped band would
                                light up the empty track as well.

                                Nothing else about the box changes: same
                                accent, same card, same hover. */}
                            <clipPath id={`${idPrefix}-rail-${node.id}`}>
                              <rect
                                x={-node.w / 2 + 18}
                                y={-node.h / 2 - 2}
                                width={Math.max(4, (railWidth * done) / total)}
                                height={4}
                                rx="2"
                              />
                            </clipPath>
                            <g clipPath={`url(#${idPrefix}-rail-${node.id})`}>
                              <rect
                                className="csf-graph-rail-sheen"
                                x={-node.w / 2 + 18}
                                y={-node.h / 2 - 2}
                                width={Math.max(14, railWidth * 0.4)}
                                height={4}
                                pointerEvents="none"
                                fill={`url(#${idPrefix}-rail-sheen)`}
                                /* Offset per node so a row of boxes does
                                   not flash in unison. */
                                style={{ animationDelay: `${(railSeed % 5) * 1.1}s` }}
                              />
                            </g>
                          </>
                        )}
                      </>
                    )}

                    <text
                      x="0"
                      y="0"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      pointerEvents="none"
                      className="csf-graph-node-label">
                      {node.label}
                    </text>

                    {/* Just under the card, right aligned: the label fills the
                        card and a connector leaves from the bottom centre, so
                        this corner is the only space reliably free.

                        How much there is to read: pages, or checkpoints on
                        the maps whose nodes are one long question. That is
                        what somebody looking at a map wants off a box, and
                        it is the number the bar above it is divided into,
                        so the two agree.

                        It showed points for a while instead. Points are
                        the better measure of effort, since a hard page is
                        worth three times an easy one, but on a box they
                        answer a question nobody is asking while standing
                        in front of a map. They stay on the topic pages and
                        in the label below, where there is room to say what
                        they are.

                        No unit and no fraction. The bar directly above is
                        what shows progress, and the node's done state
                        styles the whole card, so a second progress readout
                        here was repeating what the picture already said. */}
                    {total > 0 && (
                      <text
                        x={node.w / 2}
                        y={node.h / 2 + 14}
                        textAnchor="end"
                        pointerEvents="none"
                        aria-hidden="true"
                        className="csf-graph-node-count">
                        {total}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}
