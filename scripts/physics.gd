class_name AgarPhysics
# Agar.io physics, ported from MultiOgar (vanilla-matched). Units: "size" = radius, mass = size^2 / 100.
# Fixed tick: 40 ms (25 Hz). Call step() once per tick from your game loop.

const TICK := 0.04
const BORDER := 14142.0
const FOOD_MIN := 10.0
const FOOD_MAX := 20.0
const VIRUS_MIN := 100.0
const VIRUS_MAX := 140.0
const EJECT_SIZE := 38.0
const EJECT_LOSS := 43.0
const EJECT_DISTANCE := 780.0
const EJECT_COOLDOWN_TICKS := 3
const PLAYER_MIN := 32.0
const PLAYER_MAX := 1500.0
const MIN_SPLIT := 60.0
const START_SIZE := 64.0
const MAX_CELLS := 16
const DECAY_RATE := 0.002        # per second, applied to size^2
const RECOMBINE_BASE := 30.0     # seconds
const SPLIT_BOOST := 780.0
const BOOST_MAX_SPEED := 78.0
const EAT_RATIO := 1.15
const MIN_AGE_TICKS := 15
const SPLIT_MULT := 0.7071067811865476   # 1/sqrt(2)

static func mass(size: float) -> float:
	return size * size / 100.0

# Cursor-follow speed in px per tick. d = distance cursor->cell.
static func speed(size: float) -> float:
	return 2.1106 / pow(size, 0.449) * 40.0

static func move_user(pos: Vector2, size: float, mouse: Vector2) -> Vector2:
	var delta := Vector2(int(mouse.x - pos.x), int(mouse.y - pos.y))
	var sq := delta.length_squared()
	if sq < 1.0:
		return pos
	var d := sqrt(sq)
	var n := delta / d
	var f := minf(d, 32.0) / 32.0
	return pos + n * speed(size) * f

# Boost step (split / eject / virus shots). Returns [new_pos, new_boost_distance].
static func boost_step(pos: Vector2, dir: Vector2, dist: float, max_speed: float = BOOST_MAX_SPEED) -> Array:
	if dist <= 0.0:
		return [pos, 0.0]
	var s := sqrt(dist * dist / 100.0)
	s = minf(s, max_speed)
	s = minf(s, dist)
	dist -= s
	if dist < 1.0:
		dist = 0.0
	return [pos + dir * s, dist]

static func clamp_border(pos: Vector2, size: float) -> Vector2:
	var r := size / 2.0
	return Vector2(clampf(pos.x, -BORDER / 2.0 + r, BORDER / 2.0 - r), clampf(pos.y, -BORDER / 2.0 + r, BORDER / 2.0 - r))

static func split_size(size: float) -> float:
	return size * SPLIT_MULT

# Eat check. big eats small if big > small*1.15 (other players) and center distance < big - small/3.
static func can_eat(big: float, small: float, dist_sq: float, same_owner: bool, can_merge: bool) -> bool:
	var reach := big - small / 3.0
	if dist_sq >= reach * reach:
		return false
	if same_owner:
		return can_merge
	return big > small * EAT_RATIO

static func eat(big: float, small: float) -> float:
	return sqrt(big * big + small * small)

# Remerge time in ticks.
static func remerge_ticks(size: float) -> int:
	return int(maxf(RECOMBINE_BASE, floorf(size * 0.2)) * 25.0)

static func can_remerge(age_ticks: int, size: float) -> bool:
	return age_ticks >= MIN_AGE_TICKS and age_ticks >= remerge_ticks(size)

# Once per second.
static func decay(size: float) -> float:
	if size <= PLAYER_MIN:
		return size
	return maxf(sqrt(size * size * (1.0 - DECAY_RATE)), PLAYER_MIN)

# Split: returns [parent_new_size, child_size] or [] if not allowed.
static func do_split(size: float, cell_count: int) -> Array:
	if size < MIN_SPLIT or cell_count >= MAX_CELLS:
		return []
	var s := split_size(size)
	if s < PLAYER_MIN:
		return []
	return [s, s]

# Eject: returns new parent size or -1 if not allowed. Ejected pellet has size EJECT_SIZE, boost EJECT_DISTANCE, angle jitter +-0.3 rad.
static func do_eject(size: float) -> float:
	if size < MIN_SPLIT:
		return -1.0
	var sq := size * size - EJECT_LOSS * EJECT_LOSS
	if sq < PLAYER_MIN * PLAYER_MIN:
		return -1.0
	return sqrt(sq)
