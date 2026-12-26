import 'dart:math';
import 'dart:ui';

enum Kind { food, virus, pellet, cell }

class Cell {
  Cell(this.kind, this.pos, this.size, this.color, [this.owner = -1]) : prev = pos;
  final Kind kind;
  Offset pos, prev, dir = Offset.zero;
  double size, boost = 0;
  late double shown = size;
  final Color color;
  final int owner;
  int age = 0;
  bool dead = false;
  double get mass => size * size / 100;
  Offset at(double a) => Offset.lerp(prev, pos, a)!;
}

/// Vanilla-style physics at 25 ticks per second (ported from MultiOgar).
class Game {
  static const half = 3000.0, tickSec = .04, bots = 20, foodCount = 900, virusCount = 16;
  static const maxSize = 1414.2136; // 20,000 mass
  Offset lastDir = const Offset(1, 0);
  final rng = Random(7);
  final cells = <Cell>[];
  final _grid = <int, List<Cell>>{};
  Offset stick = Offset.zero;
  int tick = 0, _lastEject = -9;
  bool dead = false;
  static const names = ['Neo','Blob','Zed','Mika','Orbit','Pixel','Rex','Luna','Fizz','Kai','Nova','Dot','Echo','Jin','Sol','Vex','Yuki','Ace','Bo','Cleo'];
  final _aim = <int, Offset>{};

  Game() { reset(); }

  Offset _rand() => Offset(rng.nextDouble() * 2 - 1, rng.nextDouble() * 2 - 1) * (half - 150);
  Color _color() => Color(const [0xffff1744,0xffff9100,0xffffd600,0xff76ff03,0xff00e5ff,0xff2979ff,0xff651fff,0xfff500ff,0xffff4081][rng.nextInt(9)]);
  void _food() => cells.add(Cell(Kind.food, _rand(), 10 + rng.nextDouble() * 5, _color()));
  void _spawn(int o) {
    var p = _rand();
    if (o == 0) p = Offset.zero;
    while (o > 0 && (p - center()).distance < 900) { p = _rand(); }
    cells.add(Cell(Kind.cell, p, o == 0 ? 64 : 40 + rng.nextDouble() * 35, o == 0 ? const Color(0xff1fd69a) : _color(), o));
  }

  void _virus() {
    var p = _rand();
    while ((p - center()).distance < 500) { p = _rand(); }
    cells.add(Cell(Kind.virus, p, 100, const Color(0xff33ff33)));
  }

  void reset() {
    stick = Offset.zero;
    cells.clear(); _aim.clear(); tick = 0; _lastEject = -9; dead = false;
    for (var i = 0; i < foodCount; i++) { _food(); }
    for (var i = 0; i < virusCount; i++) { _virus(); }
    for (var i = 0; i <= bots; i++) { _spawn(i); }
  }

  Iterable<Cell> owned(int o) => cells.where((c) => c.owner == o);

  Offset center([double a = 1]) {
    var sum = Offset.zero; var w = 0.0;
    for (final c in owned(0)) { sum += c.at(a) * c.size; w += c.size; }
    return w == 0 ? Offset.zero : sum / w;
  }

  Offset _heading() => stick.distance > .05 ? stick / stick.distance : lastDir;

  void split() {
    final mine = owned(0).toList();
    var n = mine.length;
    for (final c in mine) {
      if (n >= 16 || c.size < 60) continue;
      c.size *= sqrt1_2; c.age = 0; n++;
      cells.add(Cell(Kind.cell, c.pos, c.size, c.color, 0)..dir = _heading()..boost = 780);
    }
  }

  void eject() {
    if (tick - _lastEject < 2) return;
    _lastEject = tick;
    for (final c in owned(0).toList()) {
      if (c.size < 60) continue;
      c.size = sqrt(c.size * c.size - 43 * 43);
      final d = Offset.fromDirection(_heading().direction + rng.nextDouble() * .3 - .15);
      cells.add(Cell(Kind.pellet, c.pos + d * (c.size + 40), 38, c.color)..dir = d..boost = 780);
    }
  }

  void _move(Cell c, Offset target) {
    final d = target - c.pos;
    if (d.distance < 1) return;
    // 80% of vanilla speed, with a floor so huge cells never feel frozen.
    final speed = max(4.0, 2.1106 / pow(c.size, .449) * 32);
    c.pos += d / d.distance * speed * min(d.distance, 32) / 32;
  }

  int _key(int x, int y) => (x + 64) * 256 + y + 64;
  void _index() {
    _grid.clear();
    for (final c in cells) {
      (_grid[_key((c.pos.dx / 250).floor(), (c.pos.dy / 250).floor())] ??= []).add(c);
    }
  }

  Iterable<Cell> near(Offset p, double r) sync* {
    for (var x = ((p.dx - r) / 250).floor(); x <= ((p.dx + r) / 250).floor(); x++) {
      for (var y = ((p.dy - r) / 250).floor(); y <= ((p.dy + r) / 250).floor(); y++) {
        yield* _grid[_key(x, y)] ?? const <Cell>[];
      }
    }
  }

  void step() {
    tick++;
    final com = center();
    if (stick.distance > .05) lastDir = stick / stick.distance;
    var spread = 0.0;
    for (final c in owned(0)) { spread = max(spread, (c.pos - com).distance); }
    _index();
    for (final c in cells) {
      c.prev = c.pos; c.age++;
      if (c.owner == 0 && c.kind == Kind.cell) {
        // Every cell chases one point. Bring the stick near its middle and they gather.
        _move(c, com + stick * (spread + 250));
      } else if (c.owner > 0) {
        if (tick % 10 == c.owner % 10 || !_aim.containsKey(c.owner)) _think(c);
        _move(c, _aim[c.owner]!);
      }
      if (c.boost > 0) {
        final s = min(c.boost / 10, 78.0);
        c.pos += c.dir * s;
        c.boost = c.boost - s < 1 ? 0 : c.boost - s;
      }
      final m = half - c.size / 2;
      c.pos = Offset(c.pos.dx.clamp(-m, m), c.pos.dy.clamp(-m, m));
    }
    _separate();
    _index();
    _eat();
    if (tick % 25 == 0) {
      for (final c in cells) {
        if (c.kind == Kind.cell && c.size > 32) c.size = max(32, c.size * sqrt(.998));
      }
      for (var n = cells.where((c) => c.kind == Kind.food).length; n < foodCount; n++) { _food(); }
      if (cells.where((c) => c.kind == Kind.virus).length < virusCount) _virus();
      for (var i = 1; i <= bots; i++) { if (owned(i).isEmpty) _spawn(i); }
    }
    dead = owned(0).isEmpty;
  }

  bool _merged(Cell c) => c.age >= max(30.0, (c.size * .2).floorToDouble()) * 25;

  void _separate() {
    final mine = owned(0).toList();
    for (var i = 0; i < mine.length; i++) {
      for (var j = i + 1; j < mine.length; j++) {
        final a = mine[i], b = mine[j];
        if (a.age < 15 || b.age < 15 || (_merged(a) && _merged(b))) continue;
        final d = b.pos - a.pos;
        final gap = a.size + b.size - d.distance;
        if (gap <= 0 || d.distance < .001) continue;
        final n = d / d.distance, wa = b.mass / (a.mass + b.mass);
        a.pos -= n * gap * wa; b.pos += n * gap * (1 - wa);
      }
    }
  }

  void _eat() {
    final born = <Cell>[];
    for (final e in cells.where((c) => c.kind == Kind.cell || c.kind == Kind.virus).toList()) {
      if (e.dead) continue;
      for (final t in near(e.pos, e.size)) {
        if (t == e || t.dead) continue;
        final d2 = (t.pos - e.pos).distanceSquared;
        if (e.kind == Kind.virus) {
          if (t.kind == Kind.pellet && d2 < e.size * e.size) {
            t.dead = true; e.size += 6;
            if (e.size > 140) { e.size = 100; born.add(Cell(Kind.virus, e.pos, 100, e.color)..dir = t.dir..boost = 780); }
          }
          continue;
        }
        final reach = e.size - t.size / 3;
        if (reach <= 0 || d2 >= reach * reach) continue;
        final same = t.owner == e.owner && t.kind == Kind.cell;
        if (same) {
          if (e.size < t.size || !_merged(e) || !_merged(t)) continue;
        } else if ((t.kind == Kind.cell || t.kind == Kind.virus) && e.size <= t.size * 1.15) {
          continue;
        }
        // Ten second spawn shield for the player.
        if (t.owner == 0 && e.owner != 0 && t.kind == Kind.cell && tick < 250) continue;
        t.dead = true;
        e.size = min(maxSize, sqrt(e.size * e.size + t.size * t.size));
        if (t.kind == Kind.virus) _pop(e, born);
      }
    }
    cells..removeWhere((c) => c.dead)..addAll(born);
  }

  void _pop(Cell c, List<Cell> born) {
    final n = min(16 - owned(c.owner).length, 8);
    for (var i = 0; i < n && c.size > 55; i++) {
      final s = c.size * .28;
      c.size = sqrt(c.size * c.size - s * s); c.age = 0;
      born.add(Cell(Kind.cell, c.pos, s, c.color, c.owner)..dir = Offset.fromDirection(i * 2 * pi / n)..boost = 600);
    }
  }

  void _think(Cell b) {
    var best = b.pos + _rand() / 6, bd = 1e18, flee = Offset.zero;
    for (final t in near(b.pos, 600)) {
      if (t == b || t.owner == b.owner && t.kind == Kind.cell) continue;
      final d = (t.pos - b.pos).distanceSquared;
      if (t.kind == Kind.cell && t.size > b.size * 1.15) {
        flee += b.pos - t.pos;
      } else if (t.kind != Kind.virus && b.size > t.size * 1.2 && d < bd) {
        bd = d; best = t.pos;
      }
    }
    _aim[b.owner] = flee == Offset.zero ? best : b.pos + flee / flee.distance * 600;
  }
}
