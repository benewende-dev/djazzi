extends CharacterBody3D
## Un gardien : il patrouille autour de son poste, repère le joueur à vue
## (rayon contre le décor), le poursuit, frappe au contact, puis revient.

enum State { PATROL, CHASE, RETURN }

var target # le joueur (scripts/player.gd) : health et take_damage viennent de son script
var state := State.PATROL
var home := Vector3.ZERO
var goal := Vector3.ZERO
var gravity: float = ProjectSettings.get_setting("physics/3d/default_gravity")
var cooldown := 0.0
var eye_mat: StandardMaterial3D

const SIGHT := 22.0
const SPEED := 3.2
const CHASE := 5.4
const DAMAGE := 18.0

func _ready() -> void:
	home = global_position
	goal = home
	var shape := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.5
	cap.height = 2.2
	shape.shape = cap
	shape.position.y = 1.1
	add_child(shape)
	var stone := StandardMaterial3D.new(); stone.albedo_color = Color("6b5f55"); stone.roughness = 0.9
	var body := MeshInstance3D.new()
	var bm := BoxMesh.new(); bm.size = Vector3(1.0, 1.8, 0.7)
	body.mesh = bm
	body.material_override = stone
	body.position.y = 1.1
	add_child(body)
	var eye := MeshInstance3D.new()
	var em := SphereMesh.new(); em.radius = 0.12; em.height = 0.24
	eye.mesh = em
	eye_mat = StandardMaterial3D.new(); eye_mat.albedo_color = Color("c2453a"); eye_mat.emission_enabled = true; eye_mat.emission = Color("ff5a3c"); eye_mat.emission_energy_multiplier = 4.0
	eye.material_override = eye_mat
	eye.position = Vector3(0, 1.7, -0.36)
	add_child(eye)

func _sees_target() -> bool:
	if target == null or target.health <= 0.0:
		return false
	var from := global_position + Vector3.UP * 1.7
	var to: Vector3 = target.global_position + Vector3.UP * 1.2
	if from.distance_to(to) > SIGHT:
		return false
	var query := PhysicsRayQueryParameters3D.create(from, to, 0xFFFFFFFF, [get_rid()])
	var hit := get_world_3d().direct_space_state.intersect_ray(query)
	return hit.is_empty() or hit.collider == target

func _physics_process(delta: float) -> void:
	cooldown -= delta
	if not is_on_floor():
		velocity.y -= gravity * delta
	var sees := _sees_target()
	match state:
		State.PATROL:
			if sees:
				state = State.CHASE
			elif global_position.distance_to(goal) < 1.5:
				goal = home + Vector3(randf_range(-8, 8), 0, randf_range(-8, 8))
		State.CHASE:
			goal = target.global_position
			if not sees and global_position.distance_to(home) > 30.0:
				state = State.RETURN
			if global_position.distance_to(target.global_position) < 1.6 and cooldown <= 0.0:
				cooldown = 1.2
				target.take_damage(DAMAGE)
		State.RETURN:
			goal = home
			if sees:
				state = State.CHASE
			elif global_position.distance_to(home) < 2.0:
				state = State.PATROL
	var to := goal - global_position
	to.y = 0
	var speed := CHASE if state == State.CHASE else SPEED
	if to.length() > 0.5:
		var dir := to.normalized()
		velocity.x = dir.x * speed
		velocity.z = dir.z * speed
		rotation.y = lerp_angle(rotation.y, atan2(-dir.x, -dir.z), 6.0 * delta)
	else:
		velocity.x = 0
		velocity.z = 0
	move_and_slide()
	eye_mat.emission_energy_multiplier = 8.0 if state == State.CHASE else 3.0
