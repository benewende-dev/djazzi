extends CharacterBody3D
## Le joueur : déplacement relatif à la caméra, course, saut avec temps de
## grâce, caméra à l'épaule sur un bras à ressort qui évite les murs, souris
## ou manette. Le corps est fait de formes simples ; un .glb animé le remplace
## (DESIGN.md).

signal hurt(health: float)

const WALK := 5.0
const SPRINT := 8.5
const JUMP := 6.5
const COYOTE := 0.12

var health := 100.0
var gravity: float = ProjectSettings.get_setting("physics/3d/default_gravity")
var yaw := 0.0
var pitch := -0.25
var coyote := 0.0
var last_hurt := -99.0
var pivot: Node3D
var arm: SpringArm3D
var camera: Camera3D
var model: Node3D
var phase := 0.0

func _ready() -> void:
	var shape := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.35
	cap.height = 1.8
	shape.shape = cap
	shape.position.y = 0.9
	add_child(shape)
	model = _make_model()
	add_child(model)
	pivot = Node3D.new()
	pivot.position.y = 1.6
	add_child(pivot)
	arm = SpringArm3D.new()
	# Le bras à ressort place la caméra sur son axe Z : le décalage d'épaule se met sur le bras.
	arm.position = Vector3(0.7, 0.0, 0.0)
	arm.spring_length = 4.2
	arm.margin = 0.3
	arm.add_excluded_object(get_rid())
	pivot.add_child(arm)
	camera = Camera3D.new()
	camera.fov = 70.0
	arm.add_child(camera)
	camera.current = true
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

func _make_model() -> Node3D:
	var root := Node3D.new()
	var cloth := StandardMaterial3D.new(); cloth.albedo_color = Color("3f5a6b"); cloth.roughness = 0.8
	var skin := StandardMaterial3D.new(); skin.albedo_color = Color("8d5a3b"); skin.roughness = 0.6
	var cape := StandardMaterial3D.new(); cape.albedo_color = Color("F2B544"); cape.roughness = 0.7
	var parts := [
		[CapsuleMesh.new(), cloth, Vector3(0, 1.15, 0), Vector3(1, 0.75, 0.8)],
		[SphereMesh.new(), skin, Vector3(0, 1.72, 0), Vector3(0.45, 0.45, 0.45)],
		[BoxMesh.new(), cape, Vector3(0, 1.2, 0.22), Vector3(0.55, 0.8, 0.05)],
		[CapsuleMesh.new(), cloth, Vector3(-0.14, 0.45, 0), Vector3(0.35, 0.45, 0.35)],
		[CapsuleMesh.new(), cloth, Vector3(0.14, 0.45, 0), Vector3(0.35, 0.45, 0.35)],
	]
	for p in parts:
		var mi := MeshInstance3D.new()
		mi.mesh = p[0]
		mi.material_override = p[1]
		mi.position = p[2]
		mi.scale = p[3]
		root.add_child(mi)
	return root

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		yaw -= event.relative.x * 0.0025
		pitch = clampf(pitch - event.relative.y * 0.0025, -1.2, 0.6)
	if event is InputEventMouseButton and event.pressed:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

func _physics_process(delta: float) -> void:
	if health <= 0.0:
		return
	var stick := Vector2(Input.get_joy_axis(0, JOY_AXIS_RIGHT_X), Input.get_joy_axis(0, JOY_AXIS_RIGHT_Y))
	if stick.length() > 0.15:
		yaw -= stick.x * 2.5 * delta
		pitch = clampf(pitch - stick.y * 1.8 * delta, -1.2, 0.6)
	pivot.rotation = Vector3(pitch, yaw, 0)

	if is_on_floor():
		coyote = COYOTE
	else:
		coyote -= delta
		velocity.y -= gravity * delta
	if Input.is_action_just_pressed("jump") and coyote > 0.0:
		velocity.y = JUMP
		coyote = 0.0

	var input := Input.get_vector("move_left", "move_right", "move_forward", "move_back")
	var dir := (Basis(Vector3.UP, yaw) * Vector3(input.x, 0, input.y)).normalized()
	var speed := SPRINT if Input.is_action_pressed("sprint") else WALK
	var accel := 14.0 if is_on_floor() else 4.0
	velocity.x = move_toward(velocity.x, dir.x * speed, accel * speed * delta)
	velocity.z = move_toward(velocity.z, dir.z * speed, accel * speed * delta)
	move_and_slide()

	var flat := Vector2(velocity.x, velocity.z)
	if flat.length() > 0.2:
		model.rotation.y = lerp_angle(model.rotation.y, atan2(-velocity.x, -velocity.z), 12.0 * delta)
	phase += delta * flat.length() * 1.6
	model.position.y = absf(sin(phase)) * 0.06 * clampf(flat.length() / WALK, 0.0, 1.0)

	if Time.get_ticks_msec() / 1000.0 - last_hurt > 4.0 and health < 100.0:
		health = minf(100.0, health + 12.0 * delta)
		hurt.emit(health)
	if global_position.y < -10.0:
		take_damage(999.0)

func take_damage(amount: float) -> void:
	if health <= 0.0:
		return
	health = maxf(0.0, health - amount)
	last_hurt = Time.get_ticks_msec() / 1000.0
	hurt.emit(health)
	if health <= 0.0:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		var t := create_tween()
		t.tween_property(model, "rotation:x", -PI * 0.5, 0.6)
