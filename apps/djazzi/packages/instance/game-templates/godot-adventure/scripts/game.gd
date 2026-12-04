extends Node3D
## L'aventure : une île au crépuscule, cinq reliques à rapporter au sanctuaire,
## des gardiens qui patrouillent. Ce script monte l'éclairage, le monde, le
## joueur, les gardiens et l'interface ; chacun a son script dans scripts/.

const World := preload("res://scripts/world.gd")
const Player := preload("res://scripts/player.gd")
const Guardian := preload("res://scripts/guardian.gd")
const Hud := preload("res://scripts/hud.gd")

const RELICS := 5

# Sans type : leurs méthodes (build, objective…) viennent de leur script, pas de la classe du moteur.
var player
var hud
var world
var carried := 0
var returned := 0
var over := false

func _ready() -> void:
	# La partie se met en pause, pas ce nœud : il doit entendre Échap pour reprendre.
	process_mode = Node.PROCESS_MODE_ALWAYS
	_environment()
	world = World.new()
	world.process_mode = Node.PROCESS_MODE_PAUSABLE
	add_child(world)
	world.build()
	player = Player.new()
	player.process_mode = Node.PROCESS_MODE_PAUSABLE
	add_child(player)
	player.global_position = world.spawn_point()
	player.hurt.connect(_on_player_hurt)
	for i in RELICS:
		_relic(world.relic_point(i))
	for i in 6:
		var g = Guardian.new()
		g.process_mode = Node.PROCESS_MODE_PAUSABLE
		add_child(g)
		g.global_position = world.guardian_point(i)
		g.target = player
	hud = Hud.new()
	add_child(hud)
	hud.objective("Rapportez les reliques au sanctuaire · 0 / %d" % RELICS)
	var shrine := world.get_node("Shrine") as Area3D
	shrine.body_entered.connect(_on_shrine)

func _environment() -> void:
	# Ciel physique, brume volumétrique, halo et tonalité filmique : le rendu
	# « Forward+ » de Godot fait l'essentiel, ces réglages donnent l'ambiance.
	var env := Environment.new()
	var sky_mat := PhysicalSkyMaterial.new()
	sky_mat.turbidity = 8.0
	sky_mat.mie_coefficient = 0.008
	sky_mat.ground_color = Color("4a3b33")
	var sky := Sky.new()
	sky.sky_material = sky_mat
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	env.tonemap_mode = Environment.TONE_MAPPER_AGX
	env.glow_enabled = true
	env.glow_intensity = 0.6
	env.glow_bloom = 0.05
	env.ssao_enabled = true
	env.ssil_enabled = true
	env.sdfgi_enabled = false # coûteux sur les petites machines ; à activer en « Ultra »
	env.fog_enabled = true
	env.fog_light_color = Color("d9a27c")
	env.fog_density = 0.004
	env.fog_aerial_perspective = 0.6
	env.volumetric_fog_enabled = true
	env.volumetric_fog_density = 0.012
	env.volumetric_fog_albedo = Color("f2c6a0")
	env.adjustment_enabled = true
	env.adjustment_saturation = 1.08
	env.adjustment_contrast = 1.05
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-14, 125, 0)
	sun.light_color = Color("ffcf9e")
	sun.light_energy = 2.2
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 120.0
	sun.light_volumetric_fog_energy = 1.5
	add_child(sun)

func _relic(at: Vector3) -> void:
	var area := Area3D.new()
	area.add_to_group("relic")
	var shape := CollisionShape3D.new()
	var sphere := SphereShape3D.new()
	sphere.radius = 1.0
	shape.shape = sphere
	area.add_child(shape)
	var gem := MeshInstance3D.new()
	var prism := PrismMesh.new()
	prism.size = Vector3(0.5, 0.8, 0.5)
	gem.mesh = prism
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("7fe0d0")
	mat.emission_enabled = true
	mat.emission = Color("7fe0d0")
	mat.emission_energy_multiplier = 2.5
	mat.metallic = 0.3
	mat.roughness = 0.15
	gem.material_override = mat
	area.add_child(gem)
	var glow := OmniLight3D.new()
	glow.light_color = Color("7fe0d0")
	glow.light_energy = 1.5
	glow.omni_range = 5.0
	area.add_child(glow)
	add_child(area)
	area.global_position = at + Vector3.UP * 1.2
	var tween := area.create_tween().set_loops()
	tween.tween_property(gem, "rotation:y", TAU, 3.0).from(0.0)
	area.body_entered.connect(_on_relic.bind(area))

func _on_relic(body: Node3D, area: Area3D) -> void:
	if body != player or over:
		return
	carried += 1
	hud.toast("Relique trouvée")
	hud.relics(carried, returned, RELICS)
	area.queue_free()

func _on_shrine(body: Node3D) -> void:
	if body != player or carried == 0 or over:
		return
	returned += carried
	carried = 0
	hud.relics(carried, returned, RELICS)
	hud.objective("Rapportez les reliques au sanctuaire · %d / %d" % [returned, RELICS])
	if returned >= RELICS:
		over = true
		hud.finish(true, "L'île est libérée.")
	else:
		hud.toast("Reliques déposées")

func _on_player_hurt(health: float) -> void:
	hud.health(health)
	if health <= 0.0 and not over:
		over = true
		hud.finish(false, "%d relique(s) rapportée(s) sur %d." % [returned, RELICS])

func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("pause") and not over:
		get_tree().paused = not get_tree().paused
		hud.pause(get_tree().paused)
