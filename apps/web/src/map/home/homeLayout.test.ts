import { describe, expect, it } from 'vitest';
import { teamLayout } from '../model/layout.ts';
import {
  homeLayout,
  type Footprint,
  type Island,
  type JezisekHomeLayout,
  type SantaHomeLayout,
  type Triple,
  undersideRadius,
} from './homeLayout.ts';

const santa = homeLayout('santa') as SantaHomeLayout;
const jezisek = homeLayout('jezisek') as JezisekHomeLayout;
const team = teamLayout();

/** Horizontal distance from the island's centre. */
const reach = (island: Island, x: number, z: number) =>
  Math.hypot(x - island.centre[0], z - island.centre[2]);
const onTop = (island: Island, p: Triple) =>
  reach(island, p[0], p[2]) <= island.radius && Math.abs(p[1] - island.top) < 1e-9;
const corners = ({ centre, size }: Footprint): [number, number][] =>
  [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz): [number, number] => [
      centre[0] + (sx * size[0]) / 2,
      centre[2] + (sz * size[2]) / 2,
    ]),
  );
const footprintOnIsland = (island: Island, f: Footprint) =>
  corners(f).every(([x, z]) => reach(island, x, z) <= island.radius) &&
  Math.abs(f.centre[1] - island.top) < 1e-9;
const overlap = (a: Footprint, b: Footprint) =>
  Math.abs(a.centre[0] - b.centre[0]) < (a.size[0] + b.size[0]) / 2 &&
  Math.abs(a.centre[2] - b.centre[2]) < (a.size[2] + b.size[2]) / 2;

describe.each([
  ['santa', santa.island],
  ['jezisek', jezisek.island],
] as const)('%s island (specs/014 data-model "HomeLayout")', (_, island) => {
  it('floats above the flight pose, with room for the underside below', () => {
    expect(island.top).toBeGreaterThan(0.3);
    expect(island.bottom).toBeLessThan(island.top);
    // The flight pose hovers 0.15 team lengths above the ground: the rock stays clear of it.
    expect(island.bottom).toBeGreaterThan(-0.15);
  });

  it('has the home point (origin) at its front edge, behind it along the first flight', () => {
    expect(island.centre[0]).toBe(0);
    expect(island.centre[2]).toBeLessThan(0);
    // Slightly behind: the team runs off the edge, then glides down onto its flight path.
    expect(reach(island, 0, 0) - island.radius).toBeGreaterThan(0.3);
    expect(reach(island, 0, 0) - island.radius).toBeLessThan(1.6);
  });
});

describe('undersideRadius', () => {
  it('is the full radius at the rim and narrows to nothing at the bottom', () => {
    const { island } = santa;
    expect(undersideRadius(island, island.top)).toBe(island.radius);
    expect(undersideRadius(island, island.top + 0.01)).toBe(0);
    expect(undersideRadius(island, island.bottom)).toBe(0);
    let last = 0;
    for (let y = island.bottom; y <= island.top; y += 0.01) {
      const r = undersideRadius(island, y);
      expect(r).toBeGreaterThanOrEqual(last);
      last = r;
    }
  });
});

describe("Santa's home", () => {
  it('stands every building on the island, without overlaps', () => {
    const buildings = [santa.garage, santa.house, santa.stables];
    for (const b of buildings) expect(footprintOnIsland(santa.island, b)).toBe(true);
    for (let i = 0; i < buildings.length; i++)
      for (let j = i + 1; j < buildings.length; j++)
        expect(overlap(buildings[i] as Footprint, buildings[j] as Footprint)).toBe(false);
    expect(footprintOnIsland(santa.island, santa.tree)).toBe(true);
  });

  it('parks the sleigh inside the garage, which holds its length', () => {
    expect(santa.garage.size[2]).toBeGreaterThan(team.sleigh.scale);
    expect(santa.garage.size[0]).toBeGreaterThan(0.15);
    const p = santa.sleighParked.position;
    expect(Math.abs(p[0] - santa.garage.centre[0])).toBeLessThan(santa.garage.size[0] / 2);
    expect(Math.abs(p[2] - santa.garage.centre[2]) + team.sleigh.scale / 2).toBeLessThan(
      santa.garage.size[2] / 2,
    );
    expect(onTop(santa.island, p)).toBe(true);
  });

  it('has nine stalls inside the stables that do not overlap', () => {
    expect(santa.stalls).toHaveLength(team.reindeer.length);
    const width = santa.stables.size[0] / santa.stalls.length;
    expect(width).toBeGreaterThan(team.reindeerScale * 2.56); // a reindeer's width fits
    const xs = santa.stalls.map((s) => s.position[0]).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++)
      expect((xs[i] as number) - (xs[i - 1] as number)).toBeGreaterThanOrEqual(width - 1e-9);
    for (const stall of santa.stalls) {
      expect(onTop(santa.island, stall.position)).toBe(true);
      expect(Math.abs(stall.position[0] - santa.stables.centre[0])).toBeLessThan(
        santa.stables.size[0] / 2,
      );
      expect(Math.abs(stall.position[2] - santa.stables.centre[2])).toBeLessThan(
        santa.stables.size[2] / 2,
      );
    }
  });

  it('lines the whole team up on the island in front of the buildings', () => {
    const { position } = santa.yard;
    expect(position[1]).toBe(santa.island.top);
    for (const z of [position[2] - 0.5, position[2] + 0.5]) {
      expect(reach(santa.island, position[0], z)).toBeLessThan(santa.island.radius);
    }
    for (const b of [santa.garage, santa.house, santa.stables])
      expect(position[2] - 0.5).toBeGreaterThan(b.centre[2] + b.size[2] / 2);
    expect(santa.exitZ).toBeGreaterThan(santa.garage.centre[2] + santa.garage.size[2] / 2);
    expect(santa.exitZ).toBeLessThan(position[2] - 0.5);
  });

  it('has three elf loops on the island, clear of the team', () => {
    expect(santa.elfLoops).toHaveLength(3);
    for (const loop of santa.elfLoops) {
      expect(reach(santa.island, loop.centre[0], loop.centre[2]) + loop.radius).toBeLessThan(
        santa.island.radius,
      );
      expect(Math.abs(loop.centre[0]) - loop.radius).toBeGreaterThan(0.1);
    }
  });

  it('puts the chimney on the house roof', () => {
    expect(santa.chimneyTop[1]).toBeGreaterThan(santa.house.centre[1] + santa.house.size[1]);
    expect(Math.abs(santa.chimneyTop[0] - santa.house.centre[0])).toBeLessThan(
      santa.house.size[0] / 2,
    );
  });
});

describe("Ježíšek's home", () => {
  it('stands the stable on the island and rests him inside it', () => {
    expect(footprintOnIsland(jezisek.island, jezisek.stable)).toBe(true);
    const p = jezisek.figureRest.position;
    expect(Math.abs(p[0] - jezisek.stable.centre[0])).toBeLessThan(jezisek.stable.size[0] / 2);
    expect(Math.abs(p[2] - jezisek.stable.centre[2])).toBeLessThan(jezisek.stable.size[2] / 2);
    expect(p[1]).toBe(jezisek.island.top);
  });

  it('steps out through the open front before gliding off', () => {
    const front = jezisek.stable.centre[2] + jezisek.stable.size[2] / 2;
    expect(jezisek.doorway.position[2]).toBeGreaterThan(front);
    expect(reach(jezisek.island, 0, jezisek.doorway.position[2])).toBeLessThan(
      jezisek.island.radius,
    );
  });

  it('rests the angels on the roof and in the yard', () => {
    const [roof, yard] = jezisek.angelRest;
    expect(roof[1]).toBeGreaterThan(jezisek.stable.centre[1] + jezisek.stable.size[1]);
    expect(onTop(jezisek.island, yard)).toBe(true);
  });

  it('hangs the star above the roof', () => {
    expect(jezisek.star[1]).toBeGreaterThan(
      jezisek.stable.centre[1] + jezisek.stable.size[1] + 0.2,
    );
  });
});
