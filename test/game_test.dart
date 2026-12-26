import 'package:dasgar_io/game.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('cell stays still without the stick and moves with it', () {
    final g = Game();
    g.cells.removeWhere((c) => c.owner != 0);
    final start = g.center();
    g.step();
    expect((g.center() - start).distance, lessThan(.01));
    g.stick = const Offset(1, 0);
    g.step();
    expect(g.center().dx, greaterThan(start.dx + 5));
  });
  test('split and eject', () {
    final g = Game();
    g.owned(0).single.size = 200;
    g.split();
    expect(g.owned(0).length, 2);
    g.eject();
    expect(g.cells.where((c) => c.kind == Kind.pellet).length, 2);
  });
  test('simulation is fast enough', () {
    final g = Game();
    final w = Stopwatch()..start();
    for (var i = 0; i < 1000; i++) { g.stick = const Offset(.7, .7); g.step(); }
    final ms = w.elapsedMilliseconds / 1000;
    // ignore: avoid_print
    print('ms per tick: $ms');
    expect(ms, lessThan(8));
  });
  test('idle player survives the first 20 seconds', () {
    final g = Game();
    for (var i = 0; i < 500; i++) { g.step(); }
    expect(g.dead, false);
  });
  test('viruses respawn', () {
    final g = Game();
    g.cells.removeWhere((c) => c.kind == Kind.virus);
    for (var i = 0; i < 25 * Game.virusCount; i++) { g.step(); }
    expect(g.cells.where((c) => c.kind == Kind.virus).length, Game.virusCount);
  });
  test('centred stick gathers split cells', () {
    final g = Game();
    g.cells.removeWhere((c) => c.owner != 0);
    g.owned(0).single.size = 200;
    g.stick = const Offset(1, 0);
    g.split();
    for (var i = 0; i < 20; i++) { g.step(); }
    double gap() => (g.owned(0).first.pos - g.owned(0).last.pos).distance;
    final before = gap();
    g.stick = Offset.zero;
    for (var i = 0; i < 100; i++) { g.step(); }
    expect(gap(), lessThan(before));
  });
  test('a huge cell still moves and is capped', () {
    final g = Game();
    g.cells.removeWhere((c) => c.owner != 0);
    final me = g.owned(0).single..size = Game.maxSize;
    g.stick = const Offset(1, 0);
    g.step();
    expect(me.pos.dx, greaterThan(3));
    expect(me.size, lessThanOrEqualTo(Game.maxSize));
  });
}
