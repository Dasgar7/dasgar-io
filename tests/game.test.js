'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { CONFIG, massToRadius, cellSpeed } = require('../js/config');
const { SpatialHashGrid, Cell, Virus, canCellEat } = require('../js/entities');
const { DasgarGame } = require('../js/game');

test('massToRadius scales with square root of mass and cellSpeed decreases with mass', () => {
  const rSmall = massToRadius(25);
  const rQuad = massToRadius(100);
  assert.ok(Math.abs(rQuad - rSmall * 2) < 1e-6, '4x mass should yield 2x radius');
  assert.ok(cellSpeed(25) > cellSpeed(200), 'smaller cells must move faster than large cells');
});

test('SpatialHashGrid returns inserted entities within query radius', () => {
  const grid = new SpatialHashGrid(100);
  const a = new Cell({ ownerId: 1, x: 150, y: 150, mass: 30 });
  const b = new Cell({ ownerId: 2, x: 950, y: 950, mass: 30 });
  grid.insert(a);
  grid.insert(b);

  const nearA = grid.query(160, 160, 80);
  assert.equal(nearA.length, 1);
  assert.equal(nearA[0].id, a.id);
});

test('canCellEat enforces mass ratio, overlap, owner, and team checks', () => {
  const big = new Cell({ ownerId: 1, x: 500, y: 500, mass: 120, team: 0 });
  const small = new Cell({ ownerId: 2, x: 505, y: 505, mass: 50, team: 1 });
  const teammate = new Cell({ ownerId: 3, x: 505, y: 505, mass: 50, team: 0 });
  const almostSame = new Cell({ ownerId: 4, x: 505, y: 505, mass: 112, team: 1 });

  assert.equal(canCellEat(big, small), true);
  assert.equal(canCellEat(big, teammate), false, 'teammates cannot eat each other');
  assert.equal(canCellEat(big, almostSame), false, 'mass ratio threshold must be respected');
});

test('splitting halves cell mass, launches child, and enforces max 16 cells', () => {
  const game = new DasgarGame();
  const human = game.spawnHuman({ name: 'Tester' });
  human.cells[0].setMass(200);
  human.targetX = human.cells[0].x + 300;
  human.targetY = human.cells[0].y;

  const ok = game.splitHuman();
  assert.equal(ok, true);
  assert.equal(human.cells.length, 2);
  assert.ok(Math.abs(human.cells[0].mass - 100) < 0.1);
  assert.ok(Math.abs(human.cells[1].mass - 100) < 0.1);
  assert.ok(human.cells[1].boostVx > 100, 'child cell should receive forward split boost');

  // Split repeatedly up to max cap
  for (let i = 0; i < 6; i++) {
    human.cells.forEach((c) => c.setMass(100));
    game.splitHuman();
  }
  assert.equal(human.cells.length, CONFIG.MAX_CELLS_PER_PLAYER);
});

test('ejecting mass deducts cost and feeds virus to spawn a new shot virus', () => {
  const game = new DasgarGame();
  const human = game.spawnHuman({ name: 'Feeder' });
  // Isolate from random bots and arena edges
  for (const [pid, p] of game.players.entries()) {
    if (pid !== human.id) p.cells = [];
  }
  game.cells = [...human.cells];

  const cell = human.cells[0];
  cell.x = 2000;
  cell.y = 2000;
  cell.setMass(300);

  // Place a virus directly in front of the player
  game.viruses = [];
  const virus = new Virus(cell.x + cell.radius + 95, cell.y, CONFIG.VIRUS_MASS);
  game.viruses.push(virus);

  human.targetX = virus.x + 200;
  human.targetY = virus.y;
  human.speedMul = 0;

  const startMass = cell.mass;
  // Fire 8 ejected globs into the virus
  for (let i = 0; i < 8; i++) {
    assert.equal(game.ejectHuman(), true);
    for (let step = 0; step < 12; step++) {
      game.update(0.03);
    }
  }

  assert.ok(cell.mass < startMass - CONFIG.EJECT_COST * 6, 'ejecting should deduct mass');
  assert.ok(game.viruses.length >= 2, 'feeding a virus enough times should launch a second virus');
});

test('large cell hitting virus explodes into multiple pieces', () => {
  const game = new DasgarGame();
  const human = game.spawnHuman({ name: 'BigBlob' });
  const cell = human.cells[0];
  cell.setMass(260);

  game.viruses = [new Virus(cell.x + 5, cell.y, CONFIG.VIRUS_MASS)];
  game.update(0.016);

  assert.ok(human.cells.length > 2, 'large cell should pop into multiple pieces on virus impact');
});

test('sibling cells re-merge once mergeTimer reaches zero', () => {
  const game = new DasgarGame();
  const human = game.spawnHuman({ name: 'Merger' });
  human.cells[0].setMass(120);
  game.splitHuman();
  assert.equal(human.cells.length, 2);

  // Move them together and expire merge timers
  human.cells[0].mergeTimer = 0;
  human.cells[1].mergeTimer = 0;
  human.cells[1].x = human.cells[0].x + 2;
  human.cells[1].y = human.cells[0].y + 2;
  human.cells[1].boostVx = 0;
  human.cells[1].boostVy = 0;

  game.update(0.016);
  assert.equal(human.cells.length, 1);
  assert.ok(human.cells[0].mass > 115);
});

test('joystick steering moves the blob in the stick direction and scales speed by deflection', () => {
  const run = (magnitude) => {
    const game = new DasgarGame();
    const human = game.spawnHuman({ name: 'Thumb' });
    const cell = human.cells[0];
    // Park the blob in the middle of the arena, away from walls
    cell.x = game.worldSize / 2;
    cell.y = game.worldSize / 2;
    cell.vx = 0;
    cell.vy = 0;
    const startX = cell.x;
    const startY = cell.y;
    for (let i = 0; i < 30; i++) {
      game.setHumanDirection(0, -1, magnitude); // push stick straight up
      game.update(1 / 60);
    }
    return { dx: cell.x - startX, dy: cell.y - startY, human };
  };

  const full = run(1);
  assert.ok(full.dy < -40, 'full deflection should move the blob upward');
  assert.ok(Math.abs(full.dx) < Math.abs(full.dy) * 0.25, 'movement should follow the stick axis');

  const half = run(0.5);
  assert.ok(half.dy < 0 && Math.abs(half.dy) < Math.abs(full.dy) * 0.75, 'half deflection should be slower');

  const idle = run(0);
  assert.ok(Math.abs(idle.dy) < 5 && Math.abs(idle.dx) < 5, 'zero deflection should keep the blob still');
  assert.equal(idle.human.speedMul, 0);
});

test('setHumanTarget restores full speed after joystick idle', () => {
  const game = new DasgarGame();
  const human = game.spawnHuman({ name: 'Mouse' });
  game.setHumanDirection(1, 0, 0);
  assert.equal(human.speedMul, 0);
  game.setHumanTarget(100, 100);
  assert.equal(human.speedMul, 1);
});

test('all 4 game modes initialize and simulate cleanly without errors', () => {
  for (const modeId of Object.keys(CONFIG.MODES)) {
    const game = new DasgarGame();
    game.resetWorld(modeId);
    game.spawnHuman({ name: `Player_${modeId}` });
    for (let i = 0; i < 60; i++) {
      game.update(1 / 60);
    }
    assert.ok(game.pellets.length > 0);
    assert.ok(game.leaderboard.length > 0);
    if (modeId === 'experimental') {
      assert.ok(game.motherCells.length > 0, 'experimental mode should have mother cells');
    }
  }
});
