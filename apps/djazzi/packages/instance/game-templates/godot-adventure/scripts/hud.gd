extends CanvasLayer
## L'interface : objectif, santé, reliques, messages, pause et fin.
## Elle reste active pendant la pause pour pouvoir reprendre.

var objective_label: Label
var relic_label: Label
var toast_label: Label
var health_bar: ProgressBar
var panel: PanelContainer
var panel_title: Label
var panel_text: Label

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	objective_label = _label(18, Vector2(0.5, 0.0), Vector2(0, 24))
	relic_label = _label(18, Vector2(1.0, 1.0), Vector2(-28, -28))
	toast_label = _label(24, Vector2(0.5, 0.3), Vector2.ZERO)
	toast_label.modulate.a = 0.0
	health_bar = ProgressBar.new()
	health_bar.max_value = 100.0
	health_bar.value = 100.0
	health_bar.show_percentage = false
	health_bar.custom_minimum_size = Vector2(240, 10)
	health_bar.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	health_bar.position = Vector2(28, -38)
	add_child(health_bar)
	panel = PanelContainer.new()
	panel.set_anchors_preset(Control.PRESET_CENTER)
	var box := VBoxContainer.new()
	box.alignment = BoxContainer.ALIGNMENT_CENTER
	panel_title = Label.new(); panel_title.add_theme_font_size_override("font_size", 40); panel_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	panel_text = Label.new(); panel_text.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var again := Button.new(); again.text = "Rejouer"
	again.pressed.connect(_on_again)
	box.add_child(panel_title); box.add_child(panel_text); box.add_child(again)
	panel.add_child(box)
	panel.visible = false
	add_child(panel)
	relics(0, 0, 5)

func _on_again() -> void:
	get_tree().paused = false
	get_tree().reload_current_scene()

func _label(size: int, anchor: Vector2, offset: Vector2) -> Label:
	var l := Label.new()
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.8))
	l.add_theme_constant_override("outline_size", 6)
	l.anchor_left = anchor.x; l.anchor_right = anchor.x; l.anchor_top = anchor.y; l.anchor_bottom = anchor.y
	l.grow_horizontal = Control.GROW_DIRECTION_BOTH
	l.grow_vertical = Control.GROW_DIRECTION_BOTH
	l.position = offset
	add_child(l)
	return l

func objective(text: String) -> void:
	objective_label.text = text

func relics(carried: int, returned: int, total: int) -> void:
	relic_label.text = "Reliques portées : %d · déposées : %d / %d" % [carried, returned, total]

func health(value: float) -> void:
	health_bar.value = value

func toast(text: String) -> void:
	toast_label.text = text
	toast_label.modulate.a = 1.0
	var t := create_tween()
	t.tween_interval(1.2)
	t.tween_property(toast_label, "modulate:a", 0.0, 0.4)

func pause(on: bool) -> void:
	panel_title.text = "Pause"
	panel_text.text = "Échap pour reprendre"
	panel.visible = on
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if on else Input.MOUSE_MODE_CAPTURED

func finish(win: bool, text: String) -> void:
	panel_title.text = "Victoire" if win else "Défaite"
	panel_text.text = text
	panel.visible = true
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
