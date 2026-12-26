import 'dart:math';
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'game.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setPreferredOrientations([DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight]);
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  runApp(const MaterialApp(debugShowCheckedModeBanner: false, home: GameScreen()));
}

class GameScreen extends StatefulWidget {
  const GameScreen({super.key});
  @override
  State<GameScreen> createState() => _GameState();
}

class _GameState extends State<GameScreen> with SingleTickerProviderStateMixin {
  final game = Game();
  final frame = ValueNotifier(0);
  late final Ticker ticker;
  Duration last = Duration.zero;
  double acc = 0, alpha = 0, zoom = 1, userZoom = 1;
  bool paused = false, board = false, chatting = false;
  String said = '';
  double saidUntil = 0, time = 0;
  int? stickId;
  Offset? stickBase;
  bool feeding = false;

  @override
  void initState() {
    super.initState();
    ticker = createTicker(_tick)..start();
  }

  void _tick(Duration now) {
    final dt = min((now - last).inMicroseconds / 1e6, .1);
    last = now; time += dt;
    if (!paused && !game.dead) {
      acc += dt;
      while (acc >= Game.tickSec) {
        if (feeding) game.eject();
        game.step(); acc -= Game.tickSec;
        if (game.dead) setState(() {});
      }
      alpha = acc / Game.tickSec;
    }
    for (final c in game.cells) { c.shown += (c.size - c.shown) * min(1, dt * 9); }
    final total = game.owned(0).fold(0.0, (s, c) => s + c.size);
    if (total > 0) {
      final target = pow(min(64 / total, 1), .4) * userZoom;
      zoom += (target - zoom) * min(1, dt * 3);
    }
    frame.value++;
  }

  @override
  void dispose() { ticker.dispose(); super.dispose(); }

  Widget _button(IconData icon, VoidCallback onTap, {double d = 46, bool round = false}) => Listener(
        onPointerDown: (_) => onTap(),
        child: Container(
          width: d, height: d,
          decoration: BoxDecoration(
            color: const Color(0x22506080),
            shape: round ? BoxShape.circle : BoxShape.rectangle,
            borderRadius: round ? null : BorderRadius.circular(12),
            border: Border.all(color: const Color(0x44506080), width: 2),
          ),
          child: Icon(icon, size: d * .55, color: const Color(0x99405070)),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.sizeOf(context);
    return Scaffold(
      resizeToAvoidBottomInset: false,
      body: Stack(children: [
        Positioned.fill(
          child: Listener(
            behavior: HitTestBehavior.opaque,
            onPointerDown: (e) {
              // The joystick appears under the newest finger, anywhere on screen.
              stickId = e.pointer; stickBase = e.localPosition;
            },
            onPointerMove: (e) {
              if (e.pointer != stickId) return;
              final v = (e.localPosition - stickBase!) / 50;
              game.stick = v.distance > 1 ? v / v.distance : v;
            },
            onPointerUp: _release,
            onPointerCancel: _release,
            child: RepaintBoundary(child: CustomPaint(painter: _Painter(this))),
          ),
        ),
        Positioned(left: 44, top: 10, child: Column(children: [
          _button(Icons.pause, () => setState(() => paused = !paused)),
          const SizedBox(height: 8),
          _button(Icons.emoji_emotions_outlined, () { said = '😄'; saidUntil = time + 3; }),
          const SizedBox(height: 8),
          _button(Icons.chat_bubble_outline, () => setState(() => chatting = !chatting)),
        ])),
        Positioned(right: 44, top: 10, child: _button(Icons.leaderboard, () => board = !board)),
        Positioned(
          left: 6, top: size.height * .34,
          child: RotatedBox(quarterTurns: 3, child: SizedBox(width: 130, child: Slider(
            min: .6, max: 1.6, value: userZoom, activeColor: const Color(0xff1fd69a),
            onChanged: (v) => setState(() => userZoom = v),
          ))),
        ),
        Positioned(right: 54, bottom: size.height * .30, child: _button(Icons.call_split, game.split, d: 72, round: true)),
        Positioned(right: 112, bottom: 18, child: Listener(
          onPointerUp: (_) => feeding = false,
          onPointerCancel: (_) => feeding = false,
          child: _button(Icons.gps_fixed, () { feeding = true; game.eject(); }, d: 72, round: true),
        )),
        if (chatting)
          Positioned(left: 100, right: 100, top: 12, child: TextField(
            autofocus: true, maxLength: 40,
            decoration: const InputDecoration(filled: true, hintText: 'Say something', counterText: ''),
            onSubmitted: (t) => setState(() { said = t.trim(); saidUntil = time + 4; chatting = false; }),
          )),
        if (game.dead)
          Center(child: FilledButton(
            onPressed: () => setState(() { game.reset(); acc = 0; }),
            child: const Padding(padding: EdgeInsets.all(18), child: Text('Play again', style: TextStyle(fontSize: 22))),
          )),
      ]),
    );
  }

  void _release(PointerEvent e) {
    if (e.pointer != stickId) return;
    stickId = null; stickBase = null; // keep moving, like the original
  }
}

final _labels = <String, TextPainter>{};
TextPainter _label(String s, double fs, bool dark) => _labels.putIfAbsent('$s|${fs.round()}|$dark', () {
      if (_labels.length > 400) _labels.clear();
      return TextPainter(
        textDirection: TextDirection.ltr,
        text: TextSpan(text: s, style: TextStyle(fontSize: fs.roundToDouble(), fontWeight: FontWeight.bold,
            color: dark ? const Color(0xff555a66) : Colors.white,
            shadows: dark ? null : const [Shadow(blurRadius: 3), Shadow(blurRadius: 3)])),
      )..layout();
    });

class _Painter extends CustomPainter {
  _Painter(this.s) : super(repaint: s.frame);
  final _GameState s;

  void _text(Canvas c, String t, Offset at, double fs, {bool dark = false}) {
    final p = _label(t, fs, dark);
    p.paint(c, at - Offset(p.width / 2, p.height / 2));
  }

  static final _spikes = () {
    final p = Path();
    for (var i = 0; i < 80; i++) {
      final o = Offset.fromDirection(i * pi / 40, i.isEven ? 1.05 : .97);
      i == 0 ? p.moveTo(o.dx, o.dy) : p.lineTo(o.dx, o.dy);
    }
    return p..close();
  }();

  @override
  void paint(Canvas canvas, Size size) {
    final g = s.game, a = s.alpha;
    // The camera is the group center itself, so your cell never drifts on screen.
    final cam = g.center(a);
    final k = s.zoom * size.height / 850;
    canvas.drawColor(const Color(0xfff2f8ff), BlendMode.src);
    canvas.save();
    canvas.translate(size.width / 2, size.height / 2);
    canvas.scale(k);
    canvas.translate(-cam.dx, -cam.dy);
    final view = Rect.fromCenter(center: cam, width: size.width / k + 300, height: size.height / k + 300);
    final line = Paint()..color = const Color(0xffdbe3ec)..strokeWidth = 1 / k;
    const m = Game.half;
    for (var x = max(-m, (view.left / 50).floor() * 50.0); x <= min(m, view.right); x += 50) {
      canvas.drawLine(Offset(x, max(-m, view.top)), Offset(x, min(m, view.bottom)), line);
    }
    for (var y = max(-m, (view.top / 50).floor() * 50.0); y <= min(m, view.bottom); y += 50) {
      canvas.drawLine(Offset(max(-m, view.left), y), Offset(min(m, view.right), y), line);
    }
    final seen = g.cells.where((c) => view.inflate(c.size).contains(c.pos)).toList()..sort((x, y) => x.size.compareTo(y.size));
    final paint = Paint()..isAntiAlias = true;
    for (final c in seen) {
      final p = c.at(a);
      paint..style = PaintingStyle.fill..color = c.color;
      if (c.kind == Kind.virus) {
        canvas.save(); canvas.translate(p.dx, p.dy); canvas.scale(c.size);
        canvas.drawPath(_spikes, paint);
        canvas.drawPath(_spikes, Paint()..style = PaintingStyle.stroke..strokeWidth = .07..color = const Color(0xff22cc22));
        canvas.restore();
        continue;
      }
      canvas.drawCircle(p, c.shown, paint);
      if (c.kind != Kind.cell) continue;
      canvas.drawCircle(p, c.shown - 2, Paint()..style = PaintingStyle.stroke..strokeWidth = 4..color = Color.lerp(c.color, Colors.black, .2)!);
      if (c.owner == 0) {
        final u = c.size / 100;
        canvas.drawPath(Path()..addPolygon([for (final q in const [Offset(14, -68), Offset(-36, 8), Offset(-4, 8), Offset(-16, 68), Offset(36, -14), Offset(4, -14)]) p + q * u], true),
            Paint()..color = const Color(0x55ffffff));
      }
      final fs = max(12.0, c.size * .32);
      _text(canvas, c.owner == 0 ? 'You' : Game.names[c.owner - 1], p - Offset(0, fs * .55), fs);
      _text(canvas, '${c.mass.round()}', p + Offset(0, fs * .65), fs * .8);
      if (c.owner == 0 && s.time < s.saidUntil) _text(canvas, s.said, p - Offset(0, c.size + 24), 26, dark: true);
    }
    canvas.restore();

    _text(canvas, 'Score: ${g.owned(0).fold(0.0, (v, c) => v + c.mass).round()}', const Offset(170, 26), 20, dark: true);
    if (s.board) {
      final top = <int, double>{};
      for (final c in g.cells.where((c) => c.kind == Kind.cell)) { top[c.owner] = (top[c.owner] ?? 0) + c.mass; }
      final order = top.keys.toList()..sort((x, y) => top[y]!.compareTo(top[x]!));
      for (var i = 0; i < min(8, order.length); i++) {
        final o = order[i];
        _text(canvas, '${i + 1}. ${o == 0 ? 'You' : Game.names[o - 1]}', Offset(size.width - 100, 76.0 + i * 22), 16, dark: true);
      }
    }
    // Small grey arrow tucked against the edge of your cells.
    if (g.stick.distance > .05 && !g.dead) {
      final dir = g.stick.direction;
      var r = 0.0;
      for (final c in g.owned(0)) {
        final d = c.at(a) - cam;
        r = max(r, d.dx * cos(dir) + d.dy * sin(dir) + c.shown);
      }
      final len = (r * k * .26).clamp(9.0, 16.0);
      final tail = size.center(Offset.zero) + Offset.fromDirection(dir, r * k + 5);
      canvas.drawPath(Path()..addPolygon([
        tail + Offset.fromDirection(dir, len),
        tail + Offset.fromDirection(dir + pi / 2, len * .65),
        tail + Offset.fromDirection(dir - pi / 2, len * .65),
      ], true), Paint()..color = const Color(0x88909399));
    }
    final base = s.stickBase;
    if (base != null) {
      canvas.drawCircle(base, 46, Paint()..color = const Color(0x22606468));
      canvas.drawCircle(base + g.stick * 50, 22, Paint()..color = const Color(0x55606468));
    }
  }

  @override
  bool shouldRepaint(_Painter old) => true;
}
