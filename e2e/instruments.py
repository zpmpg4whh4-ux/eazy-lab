"""Drum machine, Piano Roll y sintetizador en Chromium. Uso: con `pnpm start` activo, python3 e2e/instruments.py"""
import array, math, sys, tempfile, wave
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
tmp = Path(tempfile.mkdtemp())

# Registra cada fuente de audio programada en el contexto en vivo (instante y tipo).
SPY = """
window.__starts = [];
for (const C of [OscillatorNode, AudioBufferSourceNode]) {
  const orig = C.prototype.start;
  C.prototype.start = function (when, ...rest) {
    if (this.context instanceof AudioContext) window.__starts.push({ t: when, type: this.type || 'noise', ctx: this.context.currentTime });
    return orig.call(this, when, ...rest);
  };
}
"""


def read_wav(path):
    with wave.open(str(path)) as w:
        rate, ch = w.getframerate(), w.getnchannels()
        return rate, array.array("h", w.readframes(w.getnframes()))[0::ch]


def rms(x):
    return math.sqrt(sum(v * v for v in x) / max(1, len(x)))


def power(x, rate, freq):
    """Goertzel: energía en una frecuencia."""
    c = 2 * math.cos(2 * math.pi * freq / rate)
    a = b = 0.0
    for v in x:
        a, b = v + c * a - b, a
    return a * a + b * b - c * a * b


def ok(msg):
    print("OK ", msg)


with sync_playwright() as p:
    browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    ctx = browser.new_context(viewport={"width": 1366, "height": 850}, accept_downloads=True)
    ctx.add_init_script(SPY)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    btn = lambda name: page.get_by_role("button", name=name, exact=True)
    saved = lambda: expect(page.get_by_test_id("save-status")).to_have_text("Guardado")
    cell = lambda sound, step: btn(f"{sound} paso {step}")
    starts = lambda: page.evaluate("window.__starts")
    clear = lambda: page.evaluate("window.__starts = []")

    def export(name):
        with page.expect_download() as d:
            btn("WAV").click()
        d.value.save_as(tmp / name)
        return read_wav(tmp / name)

    page.goto(URL)
    btn("Batería").click()
    expect(page.get_by_test_id("drum-machine")).to_be_visible()
    expect(page.get_by_test_id("note-clip")).to_have_count(1)
    for step in (1, 5, 9, 13):
        cell("Kick", step).click()
    expect(cell("Kick", 5)).to_have_attribute("aria-pressed", "true")
    ok("crear pista de batería y editar el patrón")

    clear()
    btn("Reproducir patrón").click()
    page.wait_for_timeout(4200)
    times = sorted(s["t"] for s in starts() if s["type"] == "sine")
    gaps = [b - a for a, b in zip(times, times[1:])]
    assert len(times) >= 8 and all(abs(g - 0.5) < 1e-6 for g in gaps), gaps
    assert all(s["t"] >= s["ctx"] - 1e-6 for s in starts())
    ok(f"patrón en loop: {len(times)} kicks exactamente cada 0.5 s, incluso al repetir")

    clear()
    cell("Snare", 3).click()
    page.wait_for_timeout(2600)
    assert any(s["type"] == "noise" for s in starts())
    btn("Silenciar Kick").click()
    page.wait_for_timeout(500)
    clear()
    page.wait_for_timeout(1500)
    assert not any(s["type"] == "sine" for s in starts())
    btn("Silenciar Kick").click()
    cell("Snare", 3).click()
    btn("Detener patrón").click()
    clear()
    page.wait_for_timeout(700)
    assert not starts()
    expect(page.get_by_test_id("clock")).to_have_text("1.1 · 0:00.0")
    ok("edición en vivo, mute por sonido y detener")

    rate, x = export("drums.wav")
    hit = lambda t: rms(x[int(t * rate) : int((t + 0.05) * rate)])
    assert all(hit(t) > 2000 for t in (0, 0.5, 1.0, 1.5)) and hit(0.44) < 500, [hit(t) for t in (0, 0.44, 0.5)]
    page.get_by_label("Volumen Kick").fill("0.2")
    _, quiet = export("quiet.wav")
    assert rms(quiet) < rms(x) * 0.5
    page.get_by_label("Volumen Kick").fill("0.8")
    ok("WAV con los golpes en su sitio; volumen por sonido")

    page.get_by_label("Nombre del patrón").fill("Trap 1")
    page.get_by_label("Nombre del patrón").press("Enter")
    btn("Guardar en biblioteca").click()
    expect(page.get_by_label("Cargar de biblioteca")).to_contain_text("Trap 1")
    btn("Nuevo").click()
    expect(cell("Kick", 1)).to_have_attribute("aria-pressed", "false")
    page.get_by_label("Cargar de biblioteca").select_option(label="Trap 1")
    expect(cell("Kick", 13)).to_have_attribute("aria-pressed", "true")
    btn("+ Al timeline").click()
    expect(page.get_by_test_id("note-clip")).to_have_count(2)
    ok("crear, guardar, cargar patrón y añadirlo al timeline")

    # Sintetizador + Piano Roll (A4 = 440 Hz)
    btn("Synth").click()
    expect(page.get_by_test_id("piano-roll")).to_be_visible()
    grid = page.get_by_test_id("note-grid")
    pos = lambda beat, pitch: {"x": beat * 56 + 3, "y": (96 - pitch) * 22 + 11}
    grid.click(position=pos(1, 69))
    note = page.get_by_test_id("note")
    expect(note).to_have_count(1)
    expect(note).to_have_attribute("data-pitch", "69")
    box = note.bounding_box()
    page.mouse.move(box["x"] + box["width"] - 3, box["y"] + 8)
    page.mouse.down()
    page.mouse.move(box["x"] + box["width"] - 3 + 56, box["y"] + 8, steps=6)
    page.mouse.up()
    assert note.bounding_box()["width"] > box["width"] + 40
    box = note.bounding_box()
    page.mouse.move(box["x"] + 8, box["y"] + 8)
    page.mouse.down()
    page.mouse.move(box["x"] + 8 + 56, box["y"] + 8 - 44, steps=6)
    page.mouse.up()
    expect(note).to_have_attribute("data-pitch", "71")
    assert abs(note.bounding_box()["x"] - box["x"] - 56) < 2
    btn("Bajar semitono").click()
    btn("Bajar semitono").click()
    expect(note).to_have_attribute("data-pitch", "69")
    page.get_by_label("Velocity").fill("0.5")
    expect(page.get_by_text("Velocity 64")).to_be_visible()
    ok("crear, mover, alargar, cambiar tono y velocity")

    # Cuantizar: nota creada en 1/32 alineada después a 1/4
    page.get_by_label("Rejilla de notas").select_option("0.125")
    grid.click(position=pos(4.125, 64))
    expect(note).to_have_count(2)
    off = note.last.bounding_box()["x"]
    page.get_by_label("Rejilla de notas").select_option("1")
    btn("Cuantizar nota").click()
    assert abs(off - note.last.bounding_box()["x"] - 7) < 1.5
    page.keyboard.press("Delete")
    expect(note).to_have_count(1)
    expect(page.get_by_test_id("note-clip")).to_have_count(3)
    btn("Deshacer").click()
    expect(note).to_have_count(2)
    btn("Rehacer").click()
    expect(note).to_have_count(1)
    ok("cuantizar, Supr borra la nota (no el clip), deshacer y rehacer")

    btn("Sonido").click()
    page.get_by_label("Forma de onda 1").select_option("sine")
    page.get_by_label("Forma de onda 2").select_option("sine")
    page.get_by_label("Desafinación (cents)").fill("0")
    # Solo la pista del synth: se silencia la batería
    page.get_by_test_id("track-header").nth(1).get_by_role("button", name="Silenciar").click()
    rate, y = export("synth.wav")
    # La nota va del beat 2 al 3.25 aprox. (1.0 s en adelante a 120 BPM)
    seg = y[int(1.05 * rate) : int(1.45 * rate)]
    assert rms(seg) > 300 and power(seg, rate, 440) > 50 * power(seg, rate, 392), (rms(seg), power(seg, rate, 440))
    assert rms(y[: int(0.9 * rate)]) < 5
    page.get_by_label("Filtro: frecuencia (Hz)").fill("60")
    _, filtered = export("filtered.wav")
    assert rms(filtered) < rms(y) * 0.3
    page.get_by_label("Filtro: frecuencia (Hz)").fill("3500")
    page.get_by_label("Ataque (s)").fill("1")
    _, slow = export("slow.wav")
    assert rms(slow[int(1.0 * rate) : int(1.1 * rate)]) < rms(y[int(1.0 * rate) : int(1.1 * rate)]) * 0.5
    page.get_by_label("Ataque (s)").fill("0.01")
    ok("sintetizador: 440 Hz correctos, filtro y ADSR audibles en el WAV")

    page.get_by_test_id("track-header").nth(1).get_by_role("button", name="Silenciar").click()
    clear()
    btn("Reproducir").click()
    page.wait_for_timeout(2200)
    live = starts()
    kicks = sorted(s["t"] for s in live if s["type"] == "sine" and s["t"] > 0)
    synth_t = [s["t"] for s in live if s["type"] == "sine"]
    assert len(synth_t) >= 6, live
    t0 = min(kicks)
    assert all(abs(((t - t0) / 0.5) - round((t - t0) / 0.5)) < 1e-4 for t in synth_t), [t - t0 for t in synth_t]
    btn("Detener").click()
    ok("transporte: batería y synth sobre la misma rejilla")

    # Grabar/importar no se mezclan con pistas de instrumento
    page.get_by_test_id("file-input").set_input_files([str(tmp / "drums.wav")])
    expect(page.get_by_test_id("clip")).to_have_count(1)
    expect(page.get_by_test_id("track-header")).to_have_count(4)
    ok("importar audio con una pista de synth seleccionada crea/usa una pista de audio")

    saved()
    before = (page.get_by_test_id("note-clip").count(), page.get_by_test_id("track-header").count())
    page.reload()
    expect(page.get_by_test_id("note-clip")).to_have_count(before[0])
    expect(page.get_by_test_id("track-header")).to_have_count(before[1])
    btn("Editar Synth 1").click()
    expect(note).to_have_count(1)
    expect(note).to_have_attribute("data-pitch", "69")
    btn("Editar Batería 1").click()
    expect(page.get_by_label("Cargar de biblioteca")).to_contain_text("Trap 1")
    ok("recargar: patrones, notas, sonidos y biblioteca persisten")

    page.screenshot(path=str(tmp / "desktop-drums.png"))
    btn("Editar Synth 1").click()
    page.screenshot(path=str(tmp / "desktop-roll.png"))

    # Móvil táctil: mismos datos, pantalla pequeña
    state = ctx.storage_state()
    mobile = browser.new_context(viewport={"width": 390, "height": 750}, has_touch=True, is_mobile=True)
    m = mobile.new_page()
    m.on("pageerror", lambda e: errors.append(str(e)))
    m.goto(URL)
    m.get_by_role("button", name="Batería", exact=True).tap()
    m.get_by_role("button", name="Kick paso 1", exact=True).tap()
    expect(m.get_by_role("button", name="Kick paso 1", exact=True)).to_have_attribute("aria-pressed", "true")
    assert m.evaluate("document.documentElement.scrollWidth") <= 390
    m.screenshot(path=str(tmp / "mobile-drums.png"))
    m.get_by_role("button", name="Synth", exact=True).tap()
    g = m.get_by_test_id("note-grid")
    sb = g.evaluate("e => { const s = e.closest('.overflow-auto').getBoundingClientRect(); return [s.x, s.y] }")
    m.touchscreen.tap(sb[0] + 120, sb[1] + 50)
    expect(m.get_by_test_id("note")).to_have_count(1)
    m.screenshot(path=str(tmp / "mobile-roll.png"))
    ok("móvil: activar pasos y crear notas con toque")

    assert not errors, errors
    print("Sin errores en consola. Archivos:", tmp)
    browser.close()
