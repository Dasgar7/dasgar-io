extends Node2D
# Dasgar.io - native Arena mode. Physics in AgarPhysics (25 Hz fixed tick).

const P = preload("res://scripts/physics.gd")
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
	var prev := Vector2.INF

var cells: Array = []
var grid := {}
var frame := 0
const GCELL := 256.0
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
# Layout mirrors the reference screenshot: pause + emoji top-left, podium top-right,
# zoom pill on the left edge, split above eject at the right.
var paused_game := false
var zoom_mult := 1.0
var slider_ctrl: Control
var lb_panel: Control
var slider_touch := -1

func _place(c: Control, ax: float, ay: float, cx: float, cy: float, w: float, h: float) -> void:
	# anchor point (ax, ay in 0..1) plus pixel center offset (cx, cy)
	c.anchor_left = ax; c.anchor_right = ax; c.anchor_top = ay; c.anchor_bottom = ay
	c.offset_left = cx - w / 2.0; c.offset_right = cx + w / 2.0
	c.offset_top = cy - h / 2.0; c.offset_bottom = cy + h / 2.0

func _icon_btn(kind: String, ax: float, ay: float, cx: float, cy: float, d: float, round_: bool, cb: Callable) -> Control:
	var b := Control.new(); b.mouse_filter = Control.MOUSE_FILTER_STOP
	_place(b, ax, ay, cx, cy, d, d)
	b.draw.connect(func():
		var r := d / 2.0
		var col := Color(1, 1, 1, 0.16)
		var ink := Color(1, 1, 1, 0.75)
		if round_:
			b.draw_circle(Vector2(r, r), r, col)
			b.draw_arc(Vector2(r, r), r - 2, 0, TAU, 40, Color(1, 1, 1, 0.3), 3.0)
		else:
			b.draw_rect(Rect2(0, 0, d, d), col, true)
			b.draw_rect(Rect2(1, 1, d - 2, d - 2), Color(1, 1, 1, 0.3), false, 3.0)
		match kind:
			"pause":
				b.draw_rect(Rect2(d * 0.32, d * 0.25, d * 0.12, d * 0.5), ink, true)
				b.draw_rect(Rect2(d * 0.56, d * 0.25, d * 0.12, d * 0.5), ink, true)
			"emoji":
				b.draw_arc(Vector2(r, r), d * 0.3, 0, TAU, 32, ink, 4.0)
				b.draw_circle(Vector2(d * 0.4, d * 0.42), 4.0, ink)
				b.draw_circle(Vector2(d * 0.6, d * 0.42), 4.0, ink)
				b.draw_arc(Vector2(r, d * 0.52), d * 0.15, 0.2, PI - 0.2, 12, ink, 3.0)
			"chat":
				b.draw_rect(Rect2(d * 0.2, d * 0.24, d * 0.6, d * 0.38), ink, false, 4.0)
				b.draw_colored_polygon(PackedVector2Array([Vector2(d * 0.34, d * 0.62), Vector2(d * 0.34, d * 0.8), Vector2(d * 0.5, d * 0.62)]), ink)
			"podium":
				b.draw_rect(Rect2(d * 0.38, d * 0.3, d * 0.24, d * 0.45), ink, true)
				b.draw_rect(Rect2(d * 0.16, d * 0.45, d * 0.22, d * 0.3), ink, true)
				b.draw_rect(Rect2(d * 0.62, d * 0.52, d * 0.22, d * 0.23), ink, true)
			"split":
				b.draw_arc(Vector2(r - d * 0.14, r), d * 0.16, 0, TAU, 24, ink, 4.0)
				b.draw_arc(Vector2(r + d * 0.14, r), d * 0.16, 0, TAU, 24, ink, 4.0)
				b.draw_line(Vector2(r, d * 0.25), Vector2(r, d * 0.75), ink, 3.0)
			"eject":
				b.draw_arc(Vector2(r, r), d * 0.28, 0, TAU, 32, ink, 4.0)
				b.draw_line(Vector2(r, d * 0.12), Vector2(r, d * 0.3), ink, 4.0)
				b.draw_line(Vector2(r, d * 0.7), Vector2(r, d * 0.88), ink, 4.0)
				b.draw_line(Vector2(d * 0.12, r), Vector2(d * 0.3, r), ink, 4.0)
				b.draw_line(Vector2(d * 0.7, r), Vector2(d * 0.88, r), ink, 4.0)
				b.draw_circle(Vector2(r, r), 6.0, ink)
	)
	b.gui_input.connect(func(e):
		if (e is InputEventScreenTouch and e.pressed) or (e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT):
			cb.call()
	)
	ui.add_child(b)
	return b

func _build_ui() -> void:
	ui = CanvasLayer.new(); add_child(ui)
	# top-left: pause, emoji, score
	_icon_btn("pause", 0.0, 0.0, 70, 50, 66, false, func(): paused_game = not paused_game)
	_icon_btn("emoji", 0.0, 0.0, 70, 128, 66, false, func(): pass)
	_icon_btn("chat", 0.0, 0.0, 70, 206, 66, false, _open_chat)
	_build_chat()
	score_label = Label.new(); score_label.position = Vector2(118, 18)
	score_label.add_theme_font_size_override("font_size", 28); ui.add_child(score_label)
	# top-right: podium toggles leaderboard
	_icon_btn("podium", 1.0, 0.0, -70, 50, 66, false, func(): lb_panel.visible = not lb_panel.visible)
	lb_panel = Control.new(); lb_panel.visible = false
	lb_panel.anchor_left = 1.0; lb_panel.anchor_right = 1.0
	lb_panel.offset_left = -280; lb_panel.offset_right = -20; lb_panel.offset_top = 96; lb_panel.offset_bottom = 330
	var bg := ColorRect.new(); bg.color = Color(0, 0, 0, 0.45); bg.set_anchors_preset(Control.PRESET_FULL_RECT); lb_panel.add_child(bg)
	lb_label = Label.new(); lb_label.add_theme_font_size_override("font_size", 20); lb_label.position = Vector2(14, 8)
	lb_panel.add_child(lb_label); ui.add_child(lb_panel)
	# left edge zoom pill
	slider_ctrl = Control.new(); slider_ctrl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_place(slider_ctrl, 0.0, 0.5, 48, 0, 54, 190)
	slider_ctrl.draw.connect(func():
		var w := 54.0; var h := 190.0
		slider_ctrl.draw_rect(Rect2(0, w / 2, w, h - w), Color(1, 1, 1, 0.14), true)
		slider_ctrl.draw_circle(Vector2(w / 2, w / 2), w / 2, Color(1, 1, 1, 0.14))
		slider_ctrl.draw_circle(Vector2(w / 2, h - w / 2), w / 2, Color(1, 1, 1, 0.14))
		var t := inverse_lerp(2.0, 0.5, zoom_mult)
		slider_ctrl.draw_circle(Vector2(w / 2, w / 2 + t * (h - w)), 8.0, Color("35e0a1"))
	)
	ui.add_child(slider_ctrl)
	# right: split (upper), eject (lower)
	_icon_btn("split", 1.0, 0.649, -110, 0, 112, true, _do_split)
	_icon_btn("eject", 1.0, 0.849, -200, 0, 112, true, _do_eject)
	dead_panel = Control.new(); dead_panel.set_anchors_preset(Control.PRESET_FULL_RECT); dead_panel.visible = false
	var shade := ColorRect.new(); shade.color = Color(0, 0, 0, 0.6); shade.set_anchors_preset(Control.PRESET_FULL_RECT); dead_panel.add_child(shade)
	var again := Button.new(); again.text = "Play again"; again.custom_minimum_size = Vector2(260, 90)
	again.add_theme_font_size_override("font_size", 32)
	again.set_anchors_preset(Control.PRESET_CENTER); again.position = Vector2(-130, -45)
	again.pressed.connect(_new_game); dead_panel.add_child(again)
	ui.add_child(dead_panel)

var chat_box: LineEdit
var chat_log: Label
var chat_lines: Array = []   # [text, expires_tick]
var bubbles: Array = []      # [owner, text, expires_tick]
var bot_replies := ["gg","nice one","lol","come here","split me, I dare you","watch the virus","feed me","brb","ez","oops"]

func _build_chat() -> void:
	chat_log = Label.new(); chat_log.add_theme_font_size_override("font_size", 20)
	chat_log.anchor_top = 1.0; chat_log.anchor_bottom = 1.0
	chat_log.offset_left = 24; chat_log.offset_top = -260; chat_log.offset_bottom = -90; chat_log.offset_right = 520
	chat_log.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM
	ui.add_child(chat_log)
	chat_box = LineEdit.new(); chat_box.visible = false; chat_box.placeholder_text = "Say something..."
	chat_box.max_length = 60; chat_box.add_theme_font_size_override("font_size", 24)
	chat_box.anchor_top = 1.0; chat_box.anchor_bottom = 1.0
	chat_box.offset_left = 24; chat_box.offset_right = 520; chat_box.offset_top = -80; chat_box.offset_bottom = -24
	chat_box.text_submitted.connect(_send_chat)
	ui.add_child(chat_box)

func _open_chat() -> void:
	chat_box.visible = true
	chat_box.grab_focus()
	if DisplayServer.is_touchscreen_available():
		DisplayServer.virtual_keyboard_show("")

func _send_chat(t: String) -> void:
	t = t.strip_edges()
	chat_box.text = ""; chat_box.visible = false; chat_box.release_focus()
	if DisplayServer.is_touchscreen_available(): DisplayServer.virtual_keyboard_hide()
	if t == "": return
	_say(0, t)
	if rng.randf() < 0.6:
		var o := rng.randi_range(1, BOT_COUNT)
		_say(o, bot_replies[rng.randi() % bot_replies.size()])

func _say(o: int, t: String) -> void:
	var nm: String = "You" if o == 0 else bot_names[(o - 1) % bot_names.size()]
	chat_lines.append(["%s: %s" % [nm, t], tick + 25 * 8])
	if chat_lines.size() > 6: chat_lines.pop_front()
	bubbles.append([o, t, tick + 25 * 4])

func _slider_rect() -> Rect2:
	var vp := get_viewport().get_visible_rect().size
	return Rect2(21, vp.y * 0.5 - 95, 54, 190)

func _in_ui_zone(pos: Vector2) -> bool:
	var vp := get_viewport().get_visible_rect().size
	if pos.x > vp.x - 330 and pos.y > vp.y * 0.5: return true
	if pos.x < 130 and pos.y < 180: return true
	if pos.x > vp.x - 140 and pos.y < 130: return true
	return false

# ---------- input ----------
func _input(e: InputEvent) -> void:
	var vp := get_viewport().get_visible_rect().size
	if e is InputEventScreenTouch and e.pressed and _slider_rect().grow(20).has_point(e.position):
		slider_touch = e.index
		_set_zoom_from(e.position.y)
		return
	if e is InputEventScreenDrag and e.index == slider_touch:
		_set_zoom_from(e.position.y)
		return
	if e is InputEventScreenTouch and not e.pressed and e.index == slider_touch:
		slider_touch = -1
		return
	if e is InputEventScreenTouch:
		if e.pressed and e.position.x < vp.x * 0.5 and joy_touch == -1 and not _in_ui_zone(e.position):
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

func _set_zoom_from(y: float) -> void:
	var r := _slider_rect()
	var t := clampf((y - r.position.y - 27.0) / (r.size.y - 54.0), 0.0, 1.0)
	zoom_mult = lerpf(2.0, 0.5, t)
	slider_ctrl.queue_redraw()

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
	if paused_game:
		return
	accum += minf(delta, 0.25)
	while accum >= P.TICK:
		accum -= P.TICK
		_step()
	_update_camera()
	queue_redraw()

func _ipos(c: Cell) -> Vector2:
	if c.prev == Vector2.INF: return c.pos
	return c.prev.lerp(c.pos, clampf(accum / P.TICK, 0.0, 1.0))

func _build_grid() -> void:
	grid.clear()
	for c in cells:
		var k := Vector2i(int(floor(c.pos.x / GCELL)), int(floor(c.pos.y / GCELL)))
		if grid.has(k): grid[k].append(c)
		else: grid[k] = [c]

func _near(pt: Vector2, r: float) -> Array:
	var out: Array = []
	var x0 := int(floor((pt.x - r) / GCELL)); var x1 := int(floor((pt.x + r) / GCELL))
	var y0 := int(floor((pt.y - r) / GCELL)); var y1 := int(floor((pt.y + r) / GCELL))
	for gx in range(x0, x1 + 1):
		for gy in range(y0, y1 + 1):
			var k := Vector2i(gx, gy)
			if grid.has(k): out.append_array(grid[k])
	return out

func _step() -> void:
	tick += 1
	_build_grid()
	for c in cells:
		c.age += 1
		c.prev = c.pos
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
	_build_grid()
	var eaters: Array = cells.filter(func(c): return c.kind == "cell" or c.kind == "virus")
	for e in eaters:
		if removed.has(e): continue
		for t in _near(e.pos, e.size + 1.0):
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
		for t in _near(b.pos, 900.0):
			if t == b: continue
			var d: float = (t.pos - b.pos).length()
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
	for c in pcs: com += _ipos(c) * c.size; tot += c.size
	com /= tot
	var scale_sum := 0.0
	for c in pcs: scale_sum += c.size
	var z := clampf(pow(minf(64.0 / scale_sum, 1.0), 0.4) * 1.0, 0.15, 1.2)
	cam.position = cam.position.lerp(com, 0.2)
	cam.zoom = cam.zoom.lerp(Vector2(z, z) * zoom_mult, 0.05)
	frame += 1
	if frame % 8 != 0: return
	var m := 0.0
	for c in pcs: m += P.mass(c.size)
	score_label.text = "Mass %d" % int(m)
	chat_lines = chat_lines.filter(func(l): return l[1] > tick)
	bubbles = bubbles.filter(func(b): return b[2] > tick)
	var cl := ""
	for l in chat_lines: cl += l[0] + "\n"
	chat_log.text = cl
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

func _draw_bubbles() -> void:
	for b in bubbles:
		var best: Cell = null
		for c in cells:
			if c.owner == b[0] and c.kind == "cell" and (best == null or c.size > best.size): best = c
		if best == null: continue
		var w: float = 14.0 * b[1].length() + 24.0
		var r := Rect2(best.pos + Vector2(-w / 2.0, -best.size - 70.0), Vector2(w, 44.0))
		draw_rect(r, Color(1, 1, 1, 0.9), true)
		draw_string(ThemeDB.fallback_font, r.position + Vector2(12, 31), b[1], HORIZONTAL_ALIGNMENT_LEFT, w, 26, Color("0b1020"))

func _draw() -> void:
	var half := ARENA / 2.0
	var vp := get_viewport().get_visible_rect().size
	var ext := vp / cam.zoom.x * 0.5 + Vector2(80, 80)
	var vis := Rect2(cam.position - ext, ext * 2.0)
	draw_rect(Rect2(-half, -half, ARENA, ARENA), Color("0b1020"), true)
	var step := 100.0
	var y0 := maxf(vis.position.y, -half); var y1 := minf(vis.end.y, half)
	var x0 := maxf(vis.position.x, -half); var x1 := minf(vis.end.x, half)
	var x := floorf(x0 / step) * step
	while x <= x1:
		draw_line(Vector2(x, y0), Vector2(x, y1), Color(1, 1, 1, 0.05), 2.0); x += step
	var y := floorf(y0 / step) * step
	while y <= y1:
		draw_line(Vector2(x0, y), Vector2(x1, y), Color(1, 1, 1, 0.05), 2.0); y += step
	draw_rect(Rect2(-half, -half, ARENA, ARENA), Color("35e0a1"), false, 8.0)
	var drawn: Array = []
	for c in cells:
		var pp := _ipos(c)
		if pp.x + c.size < vis.position.x or pp.x - c.size > vis.end.x or pp.y + c.size < vis.position.y or pp.y - c.size > vis.end.y: continue
		drawn.append([c.size, c, pp])
	drawn.sort_custom(func(a, b): return a[0] < b[0])
	for d in drawn:
		var c: Cell = d[1]
		var pp: Vector2 = d[2]
		if c.kind == "virus":
			draw_circle(pp, c.size, Color("1a8f33"))
			draw_arc(pp, c.size, 0, TAU, 32, Color("33ff55"), 6.0)
		else:
			draw_circle(pp, c.size, c.color)
			if c.kind == "cell":
				draw_arc(pp, c.size - 3.0, 0, TAU, 32, c.color.darkened(0.3), 6.0)
				if c.owner > 0 and c.size > 50.0:
					var nm: String = bot_names[(c.owner - 1) % bot_names.size()]
					draw_string(ThemeDB.fallback_font, pp + Vector2(-c.size * 0.6, 8), nm, HORIZONTAL_ALIGNMENT_CENTER, c.size * 1.2, int(clampf(c.size * 0.4, 14, 60)), Color.WHITE)
	_draw_bubbles()
