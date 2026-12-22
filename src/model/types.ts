/** Core data model. Framework-free; shared by the outline editor, diagram and load checks. */

export type NodeKind = 'outlet' | 'smartplug' | 'cord' | 'splitter' | 'controller' | 'enclosure' | 'load';

export const NODE_KINDS: readonly NodeKind[] = [
  'outlet',
  'smartplug',
  'cord',
  'splitter',
  'controller',
  'enclosure',
  'load',
];

export const ID_PREFIX: Record<NodeKind, string> = {
  outlet: 'O',
  smartplug: 'K',
  cord: 'C',
  splitter: 'S',
  controller: 'P',
  enclosure: 'T',
  load: 'L',
};

export type Status = 'planned' | 'installed' | 'verified';
export const STATUSES: readonly Status[] = ['planned', 'installed', 'verified'];

export type LoadCategory =
  | 'c9'
  | 'mini'
  | 'icicle'
  | 'pixel'
  | 'tree'
  | 'wreath'
  | 'pathway'
  | 'yard-art'
  | 'inflatable'
  | 'prop'
  | 'spotlight'
  | 'projector'
  | 'media'
  | 'speaker'
  | 'fan'
  | 'fog'
  | 'other';

export const LOAD_CATEGORIES: readonly LoadCategory[] = [
  'c9',
  'mini',
  'icicle',
  'pixel',
  'tree',
  'wreath',
  'pathway',
  'yard-art',
  'inflatable',
  'prop',
  'spotlight',
  'projector',
  'media',
  'speaker',
  'fan',
  'fog',
  'other',
];

export type SignalType = 'hdmi' | 'vga' | 'ble' | 'wifi' | 'aux' | 'dmx' | 'data';
export const SIGNAL_TYPES: readonly SignalType[] = ['hdmi', 'vga', 'ble', 'wifi', 'aux', 'dmx', 'data'];

/** Fields that the outline text can express. The serializer compares exactly these. */
export interface OutlineFields {
  kind: NodeKind;
  label: string;
  /** Explicit ID typed in the text, if any. */
  explicitId?: string;
  qty?: number;
  /** Line total, see PLAN.md decision D1. */
  watts?: number;
  wattsApprox?: boolean;
  amps?: number;
  ampsApprox?: boolean;
  lengthFt?: number;
  lengthApprox?: boolean;
  breakerAmps?: number;
  gfci?: boolean;
  status: Status;
  isNew?: boolean;
  retired?: boolean;
  tags: string[];
}

export interface DisplayNode {
  id: string;
  kind: NodeKind;
  label: string;
  status: Status;
  tags: string[];
  subtype?: string;
  category?: LoadCategory;
  /** Known number of power outputs (sockets/ports). Undefined = unknown. */
  outputs?: number;
  qty?: number;
  watts?: number;
  wattsApprox?: boolean;
  amps?: number;
  ampsApprox?: boolean;
  lengthFt?: number;
  lengthApprox?: boolean;
  breakerAmps?: number;
  gfci?: boolean;
  isNew?: boolean;
  retired?: boolean;
  color?: string;
  // Model-only fields (not expressible in the outline; survive text edits).
  notes?: string;
  circuit?: string;
  /** Cords, plugs, splitters: the most current it is rated to carry (printed on it). */
  ratedAmps?: number;
  /** The rating is a typical value from a preset, not read off this one (shown with ~). */
  ratedAmpsApprox?: boolean;
  location?: string;
  storage?: string;
  /**
   * Outlets: the zip-tie colour for everything plugged into it (when colours are on). Any other
   * item: its own colour, over its place's and its outlet's.
   */
  tieColor?: string;
  /** Which story it goes on (1 = ground or first floor, 2 = second story…): zip ties to put on it. */
  story?: number;
  /** Your own second line for its label (instead of the length, place or name). */
  labelText?: string;
  /** Leave it out of the labels. */
  labelSkip?: boolean;
  /** Its label has been printed ("Not printed yet" leaves it out). */
  labelPrinted?: boolean;
  /** Lengths on the photo use the house or the yard scale (default: by where it is). */
  scaleOn?: 'house' | 'yard';
  /**
   * Needs fixing or replacing (noticed at take-down, say): what is wrong, e.g. "3 bulbs out".
   * Kept by "Copy for next year", so it is on next year's shopping list.
   */
  fix?: string;
  scheduleGroup?: string;
  /** Teardown: packed away this season (model-only). */
  packed?: boolean;
  /**
   * Runs (SPT-1 zip cord, light strings) with a known socket count: the last socket is a
   * female at the end of the run (default true); the others are inline female taps.
   */
  endFemale?: boolean;
  /** Light runs: bulb colours, repeating along the run (CSS colours). */
  bulbColors?: string[];
  /** Light runs: bulb spacing in inches (default 12). */
  spacingIn?: number;
  /** Light runs on the photo: a smooth curve through the points (ground stakes, garland). */
  smooth?: boolean;
  /** Light runs: wire colour (green, white, black, brown). */
  wireColor?: string;
  /**
   * Lights: how many strands (strings) it takes, as counted at the install or planned: for a
   * bush, a column or a tree, what to pull from the tote and what to buy (each, when Qty > 1).
   * Model-only (D86).
   */
  strands?: number;
  /** Where this item sits on each photo view (model-only; survives text edits). */
  placements?: Record<string, Placement>;
  /**
   * A run drawn in parts across photos (D89): the photos (view ids) in order from the plug
   * end, as one strand going round a corner. The parts' lengths add up; the plug is on the
   * first part, the end female on the last, and inline females are numbered along the parts
   * in order. Photos it is drawn on that are not listed show the same lights again. Model-only.
   */
  parts?: string[];
  /** Raw outline line content (after indentation) that created this node. */
  src?: string;
  /** For top-level nodes: position among top-level entries. */
  seq?: number;
  /** Blank lines before this node's outline line (layout of the text only). */
  blankBefore?: number;
}

export type LinkKind = 'power' | 'signal';

export interface Link {
  id: string;
  kind: LinkKind;
  from: string;
  /** null = explicitly unused socket (power links only). */
  to: string | null;
  /** Port label as written (`left`, `2`, `tap`). Undefined = unlabelled. */
  port?: string;
  signalType?: SignalType;
  /** Order among the `from` node's outline children. */
  seq: number;
  /**
   * Signal links only: true when this outline line defines the target node (a signal-only
   * item such as a projector with no power parent). False when it references a node that
   * lives elsewhere in the outline.
   */
  owns?: boolean;
  /** Raw line content for lines that are not node definitions (unused sockets, signal references). */
  src?: string;
  blankBefore?: number;
}

export interface Comment {
  id: string;
  /** null = top level. */
  parent: string | null;
  seq: number;
  /** `# ...` text, or (raw) a line that could not be placed in the graph, kept verbatim. */
  text: string;
  raw?: boolean;
  blankBefore?: number;
}

export type Season = 'halloween' | 'christmas' | 'other';

export interface Display {
  id: string;
  title: string;
  season: Season;
  year?: number;
  nodes: Record<string, DisplayNode>;
  links: Link[];
  comments: Comment[];
  /** Blank lines at the end of the outline. */
  trailingBlank?: number;
  /** Display this one was copied from ("Copy for next year"), for the changes view. */
  copiedFrom?: string;
  /** Photos of the house that items are placed on. */
  views?: PhotoView[];
  /**
   * The light look last chosen for each kind of light (e.g. "c9", "icicle:bush"), so new
   * runs match the rest of the house (model-only).
   */
  lightLooks?: Record<string, LightLook>;
  /** How labelled items are also marked with zip ties (model-only). Both off when absent. */
  marks?: Marks;
  /**
   * Highest ID number ever used per prefix, kept only where it is above the IDs still in the
   * plan (something was deleted), so a printed label never ends up on a different item.
   */
  idHigh?: Record<string, number>;
  /** Unit prices on the shopping list, by line key (model-only; kept by Copy for next year). */
  prices?: Record<string, number>;
  /** Shopping lines ticked as bought this season (model-only; cleared by Copy for next year). */
  bought?: Record<string, boolean>;
  /** Quantity actually ticked off, independent of later design changes. */
  purchased?: Record<string, { n: number; unit: string }>;
  /** Roof edges and beds measured on an aerial photo ("Measure from above"; model-only, kept by Copy for next year). */
  aerial?: AerialMeasures;
  /**
   * Lengths measured elsewhere and typed in (Google Maps' Measure distance, a tape), offered in a
   * photo's Measure (model-only, kept by Copy for next year).
   */
  lengths?: MeasuredLength[];
  /** The install sheet's own words and picture (model-only, kept by Copy for next year; D91). */
  sheet?: SheetInfo;
}

/** What the install sheet says beyond the plan: who it is for, notes, and a photo of it lit up. */
export interface SheetInfo {
  /** Who and where, one line: "Smith house · 12 Example St". */
  who?: string;
  /** Notes printed on the sheet: the gate code, which outlet is GFCI, where the timer is. */
  notes?: string;
  /** Your own photo of it lit up, to show on the sheet (stored with the plan's other photos). */
  photo?: { photoId: string; width: number; height: number };
}

/** A length measured somewhere else: "Front eave", 42 ft. */
export interface MeasuredLength {
  name: string;
  ft: number;
  /** Where it was measured, for the photo measurement's name: "Google Maps" (the default), "measured". */
  via?: string;
}

/** What was measured from above, and where the map was. */
export interface AerialMeasures {
  /** The map's middle ([lat, lng]) and zoom when last used, so it opens on the house. */
  center?: [number, number];
  zoom?: number;
  /** The photo set chosen (Indiana's, Indiana counties' 2024, Esri's or USGS); the newest one there unless chosen. */
  source?: 'in' | 'in24' | 'esri' | 'us';
  runs: AerialRun[];
}

/**
 * One measured run: the points tapped ([lat, lng]). Lengths are worked out from the points every
 * time, never stored, so a fix to the maths fixes every run.
 */
export interface AerialRun {
  id: string;
  name: string;
  /** level: eaves, ridges, gutters. sloped: a gable's edge (with its pitch). outline: a garden bed, closed. */
  kind: 'level' | 'sloped' | 'outline';
  /** Rise per 12 of run, for a sloped edge. */
  pitch?: number;
  points: [number, number][];
}

/** Zip-tie marks on labelled items. */
export interface Marks {
  /** One colour per outlet: the ties on everything it powers. */
  colors?: boolean;
  /** As many ties as the story it goes on (1 = first floor, 2 = second story). */
  stories?: boolean;
  /**
   * With colours on: ground stakes (stake lights, yard stakes) get this colour instead of their
   * outlet's. `false` = off (their outlet's colour); unset = off, and turned on as brown the first
   * time colours are turned on.
   */
  ground?: string | false;
  /** The same for trees and bushes (green when first turned on). */
  greenery?: string | false;
}

/** Bulb colours, spacing, wire colour and smoothing chosen for a kind of light. */
export interface LightLook {
  bulbColors?: string[];
  spacingIn?: number;
  wireColor?: string;
  smooth?: boolean;
}

/** One "Measure": a line on the photo over something of known length. */
export interface Measure {
  a: [number, number];
  b: [number, number];
  ft: number;
  /** What was measured, e.g. "Double garage door". */
  name?: string;
  /** Something lying in the yard (a sidewalk square, the front walk) rather than on the house. */
  on?: 'yard';
}

/**
 * Scale on the ground in front of the house, from yard measurements (photo pixels). Things
 * nearer the camera look bigger, so with two measurements at different depths feet per pixel
 * follows k / (y − h) (h: the horizon row); with one it is a constant c. `ground` is the row
 * from which things count as being in the yard (just above the farthest yard measurement).
 */
export interface YardScale {
  ground: number;
  k?: number;
  h?: number;
  c?: number;
}

/**
 * A photo of the house. Coordinates of placements are fractions (0..1) of the photo's width
 * and height, so they survive any resize of the stored image.
 */
export interface PhotoView {
  id: string;
  name: string;
  /** Key of the image in local storage (photos table). */
  photoId: string;
  width: number;
  height: number;
  /** Real-world feet per photo pixel, from "Measure" (undefined until set). */
  feetPerPx?: number;
  /** The measurements behind feetPerPx; several are combined for a steadier scale. */
  measures?: Measure[];
  /** Scale in the yard, from measurements of things on the ground (see YardScale). */
  yard?: YardScale;
}

export type Placement =
  | { kind: 'point'; x: number; y: number }
  /**
   * A run drawn along the house: at least two points. `taps` places its inline females
   * (tap1, tap2…) as fractions 0..1 along the drawn run, in order.
   */
  | {
      kind: 'path';
      points: [number, number][];
      taps?: number[];
      /**
       * Drawn with 🌀 Wrap up a post or column: the points are where it crosses from side to
       * side. Drawn as a tidy spiral; its length counts the lights round the post (`wrapLengthFt`,
       * D85, D88).
       */
      wrap?: boolean;
    }
  /** Lights covering an area (a bush or tree): a closed outline of at least three points. */
  | { kind: 'area'; points: [number, number][] };

export type Severity = 'error' | 'warning' | 'info';

export interface Diagnostic {
  /** 1-based line number in the outline. */
  line: number;
  severity: Severity;
  message: string;
}
