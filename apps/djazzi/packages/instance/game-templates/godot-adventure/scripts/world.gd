extends Node3D
## L'île : un relief par bruit, de l'eau, des ruines, des rochers et des arbres
## instanciés, et le sanctuaire où l'on rapporte les reliques. Un modèle .glb
## posé dans assets/ peut remplacer chaque élément (voir DESIGN.md).

var noise := FastNoiseLite.new()
var rng := RandomNumberGenerator.new()
const SIZE := 200.0
const RES := 128

func height(x: float, z: float) -> float:
	var d := Vector2(x, z).length() / (SIZE * 0.5)
	var island := clampf(1.0 - d * d, 0.0, 1.0)
	return (noise.get_noise_2d(x, z) * 9.0 + 6.0) * island - 2.0 + (1.0 - island) * -3.0

func build() -> void:
	noise.seed = 7
	noise.frequency = 0.018
	noise.fractal_octaves = 4
	rng.seed = 7
	_terrain()
	_water()
	_ruins()
	_scatter()
	_shrine()

func _mat(color: Color, rough := 0.9, metal := 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = rough
	m.metallic = metal
	return m

func _terrain() -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var step := SIZE / RES
	var sand := Color("c8a47a"); var grass := Color("6f7d45"); var rock := Color("7c6f63")
	for zi in RES + 1:
		for xi in RES + 1:
			var x := -SIZE * 0.5 + xi * step
			var z := -SIZE * 0.5 + zi * step
			var y := height(x, z)
			var slope := absf(height(x + 1.0, z) - y) + absf(height(x, z + 1.0) - y)
			var c := sand.lerp(grass, clampf((y - 0.6) / 3.0, 0.0, 1.0)).lerp(rock, clampf(slope * 0.8 - 0.3, 0.0, 1.0))
			st.set_color(c)
			st.set_uv(Vector2(xi, zi) * 0.25)
			st.add_vertex(Vector3(x, y, z))
	for zi in RES:
		for xi in RES:
			var i := zi * (RES + 1) + xi
			st.add_index(i); st.add_index(i + 1); st.add_index(i + RES + 1)
			st.add_index(i + 1); st.add_index(i + RES + 2); st.add_index(i + RES + 1)
	st.generate_normals()
	var mesh := st.commit()
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	var m := _mat(Color.WHITE, 0.95)
	m.vertex_color_use_as_albedo = true
	mi.material_override = m
	add_child(mi)
	var body := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	shape.shape = mesh.create_trimesh_shape()
	body.add_child(shape)
	add_child(body)

func _water() -> void:
	var mi := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(SIZE * 3.0, SIZE * 3.0)
	mi.mesh = plane
	var m := _mat(Color(0.12, 0.32, 0.38, 0.85), 0.05, 0.1)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.specular_mode = BaseMaterial3D.SPECULAR_SCHLICK_GGX
	mi.material_override = m
	mi.position.y = -0.4
	add_child(mi)

func _box(size: Vector3, at: Vector3, mat: Material, rot_y := 0.0) -> void:
	var body := StaticBody3D.new()
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.material_override = mat
	body.add_child(mi)
	var shape := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = size
	shape.shape = bs
	body.add_child(shape)
	add_child(body)
	body.position = at + Vector3.UP * size.y * 0.5
	body.rotation.y = rot_y

func _ruins() -> void:
	var stone := _mat(Color("a89c8c"), 0.85)
	for k in 7:
		var a := rng.randf() * TAU
		var r := rng.randf_range(25.0, 70.0)
		var c := Vector3(cos(a) * r, 0.0, sin(a) * r)
		c.y = height(c.x, c.z)
		for i in 6:
			var off := Vector3(i * 1.6 - 4.0, 0.0, 0.0).rotated(Vector3.UP, a)
			if rng.randf() < 0.25:
				continue
			var p := c + off
			p.y = height(p.x, p.z) - 0.3
			_box(Vector3(1.5, rng.randf_range(1.0, 4.0), 0.7), p, stone, a)
		# Colonnes
		for j in 3:
			var q := c + Vector3(rng.randf_range(-5, 5), 0, rng.randf_range(3, 6)).rotated(Vector3.UP, a)
			q.y = height(q.x, q.z) - 0.2
			_box(Vector3(0.8, rng.randf_range(2.0, 6.0), 0.8), q, stone)

func _scatter() -> void:
	var rock_mm := MultiMesh.new()
	rock_mm.transform_format = MultiMesh.TRANSFORM_3D
	var rock := SphereMesh.new()
	rock.radial_segments = 7
	rock.rings = 4
	rock_mm.mesh = rock
	rock_mm.instance_count = 120
	for i in 120:
		var p := _land_point(5.0)
		var s := rng.randf_range(0.4, 2.2)
		var t := Transform3D(Basis.from_euler(Vector3(rng.randf(), rng.randf() * TAU, 0)).scaled(Vector3(s, s * 0.6, s)), p)
		rock_mm.set_instance_transform(i, t)
	var rmi := MultiMeshInstance3D.new()
	rmi.multimesh = rock_mm
	rmi.material_override = _mat(Color("8a7f73"))
	add_child(rmi)
	# Arbres : un tronc et une couronne par arbre, en deux lots.
	var trunks := MultiMesh.new(); trunks.transform_format = MultiMesh.TRANSFORM_3D
	var crowns := MultiMesh.new(); crowns.transform_format = MultiMesh.TRANSFORM_3D
	var tm := CylinderMesh.new(); tm.top_radius = 0.15; tm.bottom_radius = 0.3; tm.height = 4.0
	var cm := SphereMesh.new(); cm.radius = 2.0; cm.height = 3.2; cm.radial_segments = 8; cm.rings = 5
	trunks.mesh = tm; crowns.mesh = cm
	trunks.instance_count = 90; crowns.instance_count = 90
	for i in 90:
		var p := _land_point(12.0)
		var s := rng.randf_range(0.7, 1.4)
		trunks.set_instance_transform(i, Transform3D(Basis().scaled(Vector3.ONE * s), p + Vector3.UP * 2.0 * s))
		crowns.set_instance_transform(i, Transform3D(Basis.from_euler(Vector3(0, rng.randf() * TAU, 0)).scaled(Vector3.ONE * s), p + Vector3.UP * 4.6 * s))
	for pair in [[trunks, Color("4a3a2c")], [crowns, Color("55663a")]]:
		var mmi := MultiMeshInstance3D.new()
		mmi.multimesh = pair[0]
		mmi.material_override = _mat(pair[1])
		add_child(mmi)

func _land_point(min_center: float) -> Vector3:
	for attempt in 30:
		var a := rng.randf() * TAU
		var r := rng.randf_range(min_center, SIZE * 0.42)
		var x := cos(a) * r; var z := sin(a) * r
		var y := height(x, z)
		if y > 0.8:
			return Vector3(x, y, z)
	return Vector3(0, height(0, 0), 0)

func _shrine() -> void:
	var stone := _mat(Color("d8cfc0"), 0.7)
	var c := Vector3(0, height(0, 0), 0)
	_box(Vector3(6, 0.4, 6), c - Vector3.UP * 0.1, stone)
	for k in 4:
		var p := c + Vector3(2.5, 0, 2.5).rotated(Vector3.UP, k * PI * 0.5)
		_box(Vector3(0.6, 4.0, 0.6), p, stone)
	var flame := OmniLight3D.new()
	flame.light_color = Color("ffb36b")
	flame.light_energy = 3.0
	flame.omni_range = 10.0
	flame.position = c + Vector3.UP * 2.0
	add_child(flame)
	var area := Area3D.new()
	area.name = "Shrine"
	var shape := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = Vector3(6, 3, 6)
	shape.shape = bs
	area.add_child(shape)
	area.position = c + Vector3.UP * 1.5
	add_child(area)

func spawn_point() -> Vector3:
	return Vector3(0, height(0, 4.5) + 1.0, 4.5)

func relic_point(i: int) -> Vector3:
	var a := TAU * i / 5.0 + 0.4
	var r := 30.0 + 12.0 * (i % 3)
	var x := cos(a) * r; var z := sin(a) * r
	return Vector3(x, height(x, z), z)

func guardian_point(i: int) -> Vector3:
	var a := TAU * i / 6.0
	var r := 45.0
	var x := cos(a) * r; var z := sin(a) * r
	return Vector3(x, height(x, z) + 1.0, z)
