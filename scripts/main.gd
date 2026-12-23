extends Node2D
# Dasgar.io - native Arena mode. Physics in AgarPhysics (25 Hz fixed tick).

const P := AgarPhysics
const ARENA := 6000.0
const FOOD_COUNT := 700
const VIRUS_COUNT := 14
const BOT_COUNT := 24

class Cell:
	var pos := Vector2.ZERO
	var size := 40.0
	var owner := -1          # -1 = none (food/virus/pellet), 0 = player, 1+ = bots
	var kind := "cell"       # cell, food, virus, pellet
	var color := Color.WHITE
	var boost_dir := Vector2.ZERO
	var boost_dist := 0.0
	var age := 0

var cells: Array = []
var accum := 0.0
var tick := 0
var mouse_world := Vector2.ZERO
var joy_vec := Vector2.ZERO
var joy_active := false
var joy_origin := Vector2.ZERO
var joy_touch := -1
var last_eject_tick := -100
var rng := RandomNumberGenerator.new()
var cam: Camera2D
var ui: CanvasLayer
var score_label: Label
var lb_label: Label
var dead_panel: Control
var joy_base: Control
var joy_knob: Control
var bot_targets := {}
var bot_names := ["Neo","Blob","Zed","Mika","Orbit","Pixel","Rex","Luna","Fizz","Kai","Nova","Dot","Echo","Jin","Sol","Vex","Yuki","Ace","Bo","Cleo","Dax","Eli","Fox","Gus"]

func _ready() -> void:
	rng.randomize()
	cam = Camera2D.new()
	add_child(cam)
	_build_ui()
	_new_game()

func _new_game() -> void:
	cells.clear()
	tick = 0
	for i in FOOD_COUNT: _spawn_food()
	for i in VIRUS_COUNT:
		var v := Cell.new()
		v.kind = "virus"; v.size = rng.randf_range(P.VIRUS_MIN, P.VIRUS_MAX)
		v.pos = _rand_pos(); v.color = Color("33ff55")
		cells.append(v)
	var p := Cell.new()
	p.owner = 0; p.size = P.START_SIZE; p.pos = _rand_pos(); p.color = Color("35e0a1")
	cells.append(p)
	for i in BOT_COUNT:
		var b := Cell.new()
		b.owner = i + 1; b.size = rng.randf_range(40.0, 140.0); b.pos = _rand_pos()
		b.color = Color.from_hsv(rng.randf(), 0.65, 0.95)
		cells.append(b)
	dead_panel.visible = false

func _rand_pos() -> Vector2:
	var h := ARENA / 2.0 - 100.0
	return Vector2(rng.randf_range(-h, h), rng.randf_range(-h, h))

func _spawn_food() -> void:
	var f := Cell.new()
	f.kind = "food"; f.size = rng.randf_range(P.FOOD_MIN, P.FOOD_MAX)
	f.pos = _rand_pos(); f.color = Color.from_hsv(rng.randf(), 0.7, 1.0)
	cells.append(f)

func _player_cells() -> Array:
	return cells.filter(func(c): return c.owner == 0 and c.kind == "cell")

# ---------- UI ----------
func _build_ui() -> void:
	ui = CanvasLayer.new(); add_child(ui)
	score_label = Label.new(); score_label.position = Vector2(24, 18)
	score_label.add_theme_font_size_override("font_size", 28); ui.add_child(score_label)
	lb_label = Label.new(); lb_label.add_theme_font_size_override("font_size", 20)
	lb_label.anchor_left = 1.0; lb_label.anchor_right = 1.0; lb_label.offset_left = -260; lb_label.offset_top = 18
	ui.add_child(lb_label)
	joy_base = _circle_ctrl(90, Color(1,1,1,0.12)); joy_base.visible = false; ui.add_child(joy_base)
	joy_knob = _circle_ctrl(40, Color(1,1,1,0.35)); joy_knob.visible = false; ui.add_child(joy_knob)
	_make_btn("SPLIT", Vector2(-190, -200), _do_split)
	_make_btn("EJECT", Vector2(-340, -120), _do_eject)
	dead_panel = Control.new(); dead_panel.set_anchors_preset(Control.PRESET_FULL_RECT); dead_panel.visible = false
	var shade := ColorRect.new(); shade.color = Color(0,0,0,0.6); shade.set_anchors_preset(Control.PRESET_FULL_RECT); dead_panel.add_child(shade)
	var again := Button.new(); again.text = "Play again"; again.custom_minimum_size = Vector2(260, 90)
	again.add_theme_font_size_override("font_size", 32)
	again.set_anchors_preset(Control.PRESET_CENTER); again.position = Vector2(-130, -45)
	again.pressed.connect(_new_game); dead_panel.add_child(again)
	ui.add_child(dead_panel)

func _circle_ctrl(r: float, col: Color) -> Control:
	var c := Control.new(); c.custom_minimum_size = Vector2(r*2, r*2); c.size = Vector2(r*2, r*2)
	c.set_meta("r", r); c.set_meta("col", col)
	c.draw.connect(func(): c.draw_circle(Vector2(r, r), r, col))
	return c

func _make_btn(txt: String, off: Vector2, cb: Callable) -> void:
	var b := Button.new(); b.text = txt; b.custom_minimum_size = Vector2(130, 130)
	b.add_theme_font_size_override("font_size", 24)
	b.anchor_left = 1.0; b.anchor_right = 1.0; b.anchor_top = 1.0; b.anchor_bottom = 1.0
	b.offset_left = off.x; b.offset_top = off.y; b.offset_right = off.x + 130; b.offset_bottom = off.y + 130
	b.pressed.connect(cb); b.focus_mode = Control.FOCUS_NONE
	ui.add_child(b)

# ---------- input ----------
func _input(e: InputEvent) -> void:
	var vp := get_viewport().get_visible_rect().size
	if e is InputEventScreenTouch:
		if e.pressed and e.position.x < vp.x * 0.5 and joy_touch == -1:
			joy_touch = e.index; joy_active = true; joy_origin = e.position
			joy_base.position = e.position - Vector2(90, 90); joy_knob.position = e.position - Vector2(40, 40)
			joy_base.visible = true; joy_knob.visible = true
		elif not e.pressed and e.index == joy_touch:
			joy_touch = -1; joy_active = false; joy_vec = Vector2.ZERO
			joy_base.visible = false; joy_knob.visible = false
	elif e is InputEventScreenDrag and e.index == joy_touch:
		var d: Vector2 = e.position - joy_origin
		joy_vec = (d / 90.0).limit_length(1.0)
		joy_knob.position = joy_origin + joy_vec * 90.0 - Vector2(40, 40)
	elif e is InputEventKey and e.pressed and not e.echo:
		if e.keycode == KEY_SPACE: _do_split()
		elif e.keycode == KEY_W: _do_eject()

func _aim_point(from: Vector2) -> Vector2:
	if joy_active and joy_vec.length() > 0.05:
		return from + joy_vec * 400.0
	if DisplayServer.is_touchscreen_available():
		return from
	return get_global_mouse_position()

# ---------- actions ----------
func _do_split() -> void:
	var pcs := _player_cells()
	pcs.sort_custom(func(a, b): return a.age > b.age)
	var todo := []
	for c in pcs:
		if c.size >= P.MIN_SPLIT and todo.size() + pcs.size() < P.MAX_CELLS: todo.append(c)
	for c in todo: _split_cell(c, _aim_point(c.pos))

func _split_cell(c: Cell, aim: Vector2) -> bool:
	var r := P.do_split(c.size, _count_owner(c.owner))
	if r.is_empty(): return false
	var dir := (aim - c.pos)
	dir = Vector2.RIGHT if dir.length_squared() < 1.0 else dir.normalized()
	c.size = r[0]
	var n := Cell.new()
	n.owner = c.owner; n.size = r[1]; n.color = c.color
	n.pos = c.pos + dir * 40.0; n.boost_dir = dir; n.boost_dist = P.SPLIT_BOOST
	cells.append(n)
	c.age = 0
	return true

func _count_owner(o: int) -> int:
	var n := 0
	for c in cells:
		if c.owner == o and c.kind == "cell": n += 1
	return n

func _do_eject() -> void:
	if tick - last_eject_tick < P.EJECT_COOLDOWN_TICKS: return
	last_eject_tick = tick
	for c in _player_cells(): _eject_from(c, _aim_point(c.pos))

func _eject_from(c: Cell, aim: Vector2) -> void:
	var ns := P.do_eject(c.size)
	if ns < 0.0: return
	var dir := aim - c.pos
	dir = Vector2.RIGHT if dir.length_squared() < 1.0 else dir.normalized()
	c.size = ns
	var p := Cell.new()
	p.kind = "pellet"; p.size = P.EJECT_SIZE; p.color = c.color
	dir = dir.rotated(rng.randf_range(-0.3, 0.3))
	p.pos = c.pos + dir * c.size; p.boost_dir = dir; p.boost_dist = P.EJECT_DISTANCE
	cells.append(p)

# ---------- simulation ----------
func _process(delta: float) -> void:
	accum += minf(delta, 0.25)
	while accum >= P.TICK:
		accum -= P.TICK
		_step()
	_update_camera()
	queue_redraw()

func _step() -> void:
	tick += 1
	var pcs := _player_cells()
	for c in cells:
		c.age += 1
		if c.kind == "cell":
			if c.owner == 0:
				c.pos = P.move_user(c.pos, c.size, _aim_point(c.pos) if (joy_active or not DisplayServer.is_touchscreen_available()) else c.pos)
			else:
				_bot_move(c)
		if c.boost_dist > 0.0:
			var r := P.boost_step(c.pos, c.boost_dir, c.boost_dist)
			c.pos = r[0]; c.boost_dist = r[1]
		c.pos = P.clamp_border(c.pos, c.size) if c.kind != "food" else c.pos
		c.pos = c.pos.clamp(Vector2(-ARENA/2, -ARENA/2), Vector2(ARENA/2, ARENA/2))
	_soft_push()
	_resolve_eats()
	if tick % 25 == 0:
		for c in cells:
			if c.kind == "cell": c.size = P.decay(c.size)
		var foods := cells.filter(func(x): return x.kind == "food").size()
		for i in maxi(0, FOOD_COUNT - foods): _spawn_food()
	if _player_cells().is_empty() and not dead_panel.visible:
		dead_panel.visible = true
	_ensure_bots()

func _ensure_bots() -> void:
	if tick % 50 != 0: return
	for i in BOT_COUNT:
		var found := false
		for c in cells:
			if c.owner == i + 1 and c.kind == "cell": found = true; break
		if not found:
			var b := Cell.new()
			b.owner = i + 1; b.size = 50.0; b.pos = _rand_pos(); b.color = Color.from_hsv(rng.randf(), 0.65, 0.95)
			cells.append(b)

func _soft_push() -> void:
	# same-owner cells push apart until they can remerge
	var pcs: Array = cells.filter(func(c): return c.kind == "cell")
	for i in pcs.size():
		for j in range(i + 1, pcs.size()):
			var a: Cell = pcs[i]; var b: Cell = pcs[j]
			if a.owner != b.owner: continue
			if P.can_remerge(a.age, a.size) and P.can_remerge(b.age, b.size): continue
			var d := b.pos - a.pos
			var dist := d.length()
			var minr := a.size + b.size
			if dist < minr and dist > 0.001:
				var push := (minr - dist) * 0.5
				var n := d / dist
				var wa := b.size * b.size / (a.size * a.size + b.size * b.size)
				a.pos -= n * push * wa * 2.0 * 0.5
				b.pos += n * push * (1.0 - wa) * 2.0 * 0.5

func _resolve_eats() -> void:
	var removed := {}
	var eaters: Array = cells.filter(func(c): return c.kind == "cell" or c.kind == "virus")
	for e in eaters:
		if removed.has(e): continue
		for t in cells:
			if t == e or removed.has(t): continue
			if e.kind == "virus":
				if t.kind == "pellet":
					var dd: float = (t.pos - e.pos).length()
					if dd < e.size:
						e.size = sqrt(e.size * e.size + 38.0 * 38.0 * 0.5)
						removed[t] = true
						if e.size >= P.VIRUS_MAX + 20.0:
							e.size = P.VIRUS_MIN
							var nv := Cell.new(); nv.kind = "virus"; nv.size = P.VIRUS_MIN; nv.color = e.color
							nv.pos = e.pos; nv.boost_dir = t.boost_dir; nv.boost_dist = 780.0
							cells.append(nv)
				continue
			if t.kind == "virus":
				if e.size > t.size * 1.15 and (t.pos - e.pos).length_squared() < pow(e.size - t.size / 3.0, 2):
					_virus_pop(e); removed[t] = true
				continue
			var same: bool = t.kind == "cell" and t.owner == e.owner
			if same and (e.age < P.MIN_AGE_TICKS or t.age < P.MIN_AGE_TICKS): continue
			var big: Cell = e; var small: Cell = t
			if e.size < t.size and t.kind == "cell":
				continue
			var can_merge: bool = same and P.can_remerge(e.age, e.size) and P.can_remerge(t.age, t.size)
			var ratio_ok: bool = (t.kind == "food" or t.kind == "pellet") or same or e.size > t.size * P.EAT_RATIO
			if not ratio_ok: continue
			if P.can_eat(e.size, t.size, (t.pos - e.pos).length_squared(), same, can_merge) or (not same and ratio_ok and (t.pos - e.pos).length_squared() < pow(e.size - t.size / 3.0, 2)):
				e.size = P.eat(e.size, t.size)
				if e.size > P.PLAYER_MAX: e.size = P.PLAYER_MAX
				removed[t] = true
	if removed.size() > 0:
		cells = cells.filter(func(c): return not removed.has(c))

func _virus_pop(c: Cell) -> void:
	var n := mini(P.MAX_CELLS - _count_owner(c.owner), 7)
	for i in n:
		if c.size < P.PLAYER_MIN * 1.6: break
		var ang := TAU * float(i) / maxf(n, 1.0) + rng.randf() * 0.5
		var s := c.size * 0.25
		c.size = sqrt(maxf(c.size * c.size - s * s, P.PLAYER_MIN * P.PLAYER_MIN))
		var nc := Cell.new(); nc.owner = c.owner; nc.size = s; nc.color = c.color
		nc.pos = c.pos; nc.boost_dir = Vector2(cos(ang), sin(ang)); nc.boost_dist = 520.0
		cells.append(nc)

func _bot_move(b: Cell) -> void:
	if tick % 10 == b.owner % 10 or not bot_targets.has(b.owner):
		var best := b.pos + Vector2(rng.randf_range(-600, 600), rng.randf_range(-600, 600))
		var bd := 1e18
		var threat := Vector2.ZERO
		var thr := false
		for t in cells:
			if t == b: continue
			var d := (t.pos - b.pos).length()
			if d > 900.0: continue
			if t.kind == "cell" and t.owner != b.owner and t.size > b.size * 1.15:
				threat += (b.pos - t.pos).normalized() * 1000.0; thr = true
			elif (t.kind == "food" or t.kind == "pellet" or (t.kind == "cell" and t.owner != b.owner and b.size > t.size * 1.2)):
				if d < bd: bd = d; best = t.pos
		bot_targets[b.owner] = (b.pos + threat) if thr else best
	b.pos = P.move_user(b.pos, b.size, bot_targets[b.owner])

# ---------- render ----------
func _update_camera() -> void:
	var pcs := _player_cells()
	if pcs.is_empty(): return
	var com := Vector2.ZERO; var tot := 0.0
	for c in pcs: com += c.pos * c.size; tot += c.size
	com /= tot
	var scale_sum := 0.0
	for c in pcs: scale_sum += c.size
	var z := clampf(pow(minf(64.0 / scale_sum, 1.0), 0.4) * 1.0, 0.15, 1.2)
	cam.position = cam.position.lerp(com, 0.2)
	cam.zoom = cam.zoom.lerp(Vector2(z, z) * 1.0, 0.05)
	var m := 0.0
	for c in pcs: m += P.mass(c.size)
	score_label.text = "Mass %d" % int(m)
	var board := {}
	for c in cells:
		if c.kind == "cell": board[c.owner] = board.get(c.owner, 0.0) + P.mass(c.size)
	var arr := board.keys()
	arr.sort_custom(func(a, b): return board[a] > board[b])
	var s := "Leaderboard\n"
	for i in mini(arr.size(), 8):
		var o: int = arr[i]
		s += "%d. %s  %d\n" % [i + 1, "You" if o == 0 else bot_names[(o - 1) % bot_names.size()], int(board[o])]
	lb_label.text = s

func _draw() -> void:
	var half := ARENA / 2.0
	draw_rect(Rect2(-half, -half, ARENA, ARENA), Color("0b1020"), true)
	var step := 100.0
	var x := -half
	while x <= half:
		draw_line(Vector2(x, -half), Vector2(x, half), Color(1,1,1,0.05), 2.0); x += step
	var y := -half
	while y <= half:
		draw_line(Vector2(-half, y), Vector2(half, y), Color(1,1,1,0.05), 2.0); y += step
	draw_rect(Rect2(-half, -half, ARENA, ARENA), Color("35e0a1"), false, 8.0)
	var sorted: Array = cells.duplicate()
	sorted.sort_custom(func(a, b): return a.size < b.size)
	for c in sorted:
		if c.kind == "virus":
			draw_circle(c.pos, c.size, Color("1a8f33"))
			draw_arc(c.pos, c.size, 0, TAU, 48, Color("33ff55"), 6.0)
		else:
			draw_circle(c.pos, c.size, c.color)
			if c.kind == "cell":
				draw_arc(c.pos, c.size - 3.0, 0, TAU, 48, c.color.darkened(0.3), 6.0)
				if c.owner > 0 and c.size > 50.0:
					var nm: String = bot_names[(c.owner - 1) % bot_names.size()]
					draw_string(ThemeDB.fallback_font, c.pos + Vector2(-c.size * 0.6, 8), nm, HORIZONTAL_ALIGNMENT_CENTER, c.size * 1.2, int(clampf(c.size * 0.4, 14, 60)), Color.WHITE)
