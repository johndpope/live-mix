// Places a sound can be heard in, by the words people have for them. Each is a
// room for the engine's generator of impulses (`spaceImpulseChannel`), so a
// sound effect that was made "in a small room" and a game whose hero stands in
// one ring the same way.
//
// The lengths are those such places are measured at, rounded. How far the top
// end falls and how loud a place answers are choices, made by measurement and
// not by ear.

import { type SpaceOptions } from '../core/tracks/space'

type Measures = Pick<SpaceOptions, 'grain' | 'levelDb'> &
  Required<
    Pick<
      SpaceOptions,
      'decaySec' | 'predelaySec' | 'attackSec' | 'brightHz' | 'darkHz' | 'lowCutHz'
    >
  >

const place = (
  decaySec: number,
  predelaySec: number,
  attackSec: number,
  brightHz: number,
  darkHz: number,
  lowCutHz: number,
  more: Pick<SpaceOptions, 'grain' | 'levelDb'> = {},
): Measures => ({ decaySec, predelaySec, attackSec, brightHz, darkHz, lowCutHz, ...more })

export const SPACES = {
  box: place(0.12, 0, 0.001, 6000, 1800, 150),
  car: place(0.15, 0.001, 0.002, 5000, 1500, 80),
  closet: place(0.2, 0.001, 0.002, 4000, 1200, 120),
  'small room': place(0.35, 0.003, 0.004, 7000, 2500, 120),
  'living room': place(0.5, 0.005, 0.008, 6000, 1800, 100),
  'tiled room': place(1.1, 0.003, 0.004, 12000, 5000, 250),
  corridor: place(1.3, 0.006, 0.01, 8000, 2500, 180),
  workshop: place(0.8, 0.007, 0.01, 7000, 2200, 120),
  'wooden barn': place(1.1, 0.009, 0.012, 5200, 1200, 100),
  garage: place(1.5, 0.006, 0.008, 7000, 1800, 120),
  'stone cellar': place(1.8, 0.004, 0.006, 9500, 1800, 220),
  hall: place(2.2, 0.02, 0.03, 7000, 1500, 140),
  church: place(4.5, 0.03, 0.05, 6000, 1200, 150),
  cathedral: place(7.5, 0.04, 0.08, 6000, 900, 150),
  tunnel: place(3.2, 0.01, 0.02, 5000, 900, 120),
  cave: place(4.5, 0.02, 0.05, 5000, 800, 120, { grain: 0.25 }),
  sewer: place(2.6, 0.006, 0.012, 6000, 1400, 200, { grain: 0.1 }),
  street: place(1.6, 0.04, 0.06, 5000, 1000, 180, { grain: 0.35, levelDb: -8 }),
  forest: place(1.2, 0.03, 0.1, 5000, 1300, 200, { grain: 0.4, levelDb: -10 }),
  outdoors: place(1.4, 0.05, 0.12, 4000, 900, 200, { levelDb: -12 }),
  canyon: place(4, 0.35, 0.05, 4000, 700, 150, { grain: 0.5, levelDb: -8 }),
} as const satisfies Record<string, Measures>

export type SpaceName = keyof typeof SPACES
