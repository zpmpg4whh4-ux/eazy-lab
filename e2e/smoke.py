"""Prueba de extremo a extremo en Chromium con un micrófono falso.

Requisitos: pip install playwright && playwright install chromium ; ffmpeg.
Uso: pnpm build && pnpm start   (en otra terminal)   python3 e2e/smoke.py
"""
import array, math, subprocess, sys, tempfile, wave
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
tmp = Path(tempfile.mkdtemp())
for name, freq, secs in [("tono.wav", 440, 2), ("bajo.mp3", 110, 3)]:
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", f"sine=frequency={freq}:duration={secs}", str(tmp / name)], check=True)


def read_wav(path):
    with wave.open(str(path)) as w:
        rate, ch = w.getframerate(), w.getnchannels()
        data = array.array("h", w.readframes(w.getnframes()))
    return rate, data[0::ch], data[1::ch]


def rms(x):
    return math.sqrt(sum(v * v for v in x) / max(1, len(x)))


def ok(msg):
    print("OK ", msg)


with sync_playwright() as p:
    browser = p.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"])
    ctx = browser.new_context(viewport={"width": 1366, "height": 800}, permissions=["microphone"], accept_downloads=True)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.on("dialog", lambda d: d.accept())
    saved = lambda: expect(page.get_by_test_id("save-status")).to_have_text("Guardado")
    clips = page.get_by_test_id("clip")
    btn = lambda name: page.get_by_role("button", name=name, exact=True)

    def export(filename):
        with page.expect_download() as d:
            btn("WAV").click()
        d.value.save_as(tmp / filename)
        return read_wav(tmp / filename)

    page.goto(URL)
    expect(page.get_by_label("Nombre del proyecto")).to_have_value("Mi primer beat")
    btn("Proyectos").click()
    page.get_by_role("button", name="+ Nuevo proyecto").click()
    page.get_by_label("Nombre del proyecto").fill("Prueba EMR")
    page.get_by_label("Nombre del proyecto").press("Enter")
    page.get_by_label("BPM").fill("90")
    page.get_by_label("BPM").press("Enter")
    saved()
    ok("crear proyecto, renombrar, BPM")

    page.get_by_test_id("file-input").set_input_files([str(tmp / "tono.wav"), str(tmp / "bajo.mp3")])
    expect(clips).to_have_count(2)
    expect(page.get_by_test_id("track-header")).to_have_count(2)
    painted = page.locator("[data-testid=clip] canvas").first.evaluate(
        "c => c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)")
    assert painted
    ok("importar WAV y MP3 en pistas separadas, con waveform")

    rate, left, right = export("mix1.wav")
    assert 2.9 < len(left) / rate < 3.4 and rms(left[:rate]) > 1000, (len(left) / rate, rms(left[:rate]))
    ok(f"exportar WAV ({len(left) / rate:.2f} s, con señal)")

    # Paneo totalmente a la izquierda en ambas pistas y volumen cero en una
    btn("Mixer").click()
    for name in ("Pista 1", "bajo"):
        page.get_by_label(f"Paneo {name}").fill("-1")
    page.get_by_label("Fader bajo").fill("0")
    _, l2, r2 = export("mix2.wav")
    assert rms(r2) < 5 and rms(l2) > 1000, (rms(l2), rms(r2))
    assert rms(l2[int(2.3 * rate):]) < 5
    ok("volumen y paneo se aplican en la exportación")
    page.get_by_label("Fader bajo").fill("0.8")

    btn("Efectos Pista 1").click()
    page.get_by_label("Delay", exact=True).check()
    page.get_by_label("Reverb", exact=True).check()
    for fx in ("Filtro", "Distorsión", "Ecualizador", "Compresor"):
        page.get_by_label(fx, exact=True).check()
    btn("Cerrar").click()
    _, l3, _ = export("mix3.wav")
    assert len(l3) > len(left) + rate
    ok("los 6 efectos se procesan y la cola se incluye")
    btn("Mixer").click()

    # Mover (2 beats a la derecha; 32 px por beat) y cortar en el cursor
    first = page.locator('[data-name="tono"]')
    box = first.bounding_box()
    page.mouse.move(box["x"] + 30, box["y"] + 30)
    page.mouse.down()
    page.mouse.move(box["x"] + 94, box["y"] + 30, steps=8)
    page.mouse.up()
    assert abs(first.bounding_box()["x"] - box["x"] - 64) < 2
    ok("mover clip")
    ruler = page.get_by_test_id("ruler").bounding_box()
    page.mouse.click(ruler["x"] + 3 * 32, ruler["y"] + 10)
    btn("Cortar en el cursor").click()
    expect(page.locator('[data-name="tono"]')).to_have_count(2)
    btn("Deshacer").click()
    expect(page.locator('[data-name="tono"]')).to_have_count(1)
    btn("Rehacer").click()
    expect(page.locator('[data-name="tono"]')).to_have_count(2)
    ok("cortar, deshacer y rehacer")

    part = page.locator('[data-name="tono"]').last
    part.click(position={"x": 20, "y": 30})
    w0 = part.bounding_box()
    page.mouse.move(w0["x"] + w0["width"] - 4, w0["y"] + 30)
    page.mouse.down()
    page.mouse.move(w0["x"] + w0["width"] - 36, w0["y"] + 30, steps=6)
    page.mouse.up()
    assert part.bounding_box()["width"] < w0["width"] - 20
    ok("recortar el borde de un clip")

    page.mouse.click(ruler["x"] + 1, ruler["y"] + 10)
    btn("Reproducir").click()
    page.wait_for_timeout(1500)
    clock = page.get_by_test_id("clock").inner_text()
    secs = float(clock.split(":")[-1])
    assert 1.0 < secs < 2.0, clock
    btn("Pausar").click()
    frozen = page.get_by_test_id("clock").inner_text()
    page.wait_for_timeout(400)
    assert page.get_by_test_id("clock").inner_text() == frozen
    btn("Detener").click()
    expect(page.get_by_test_id("clock")).to_have_text("1.1 · 0:00.0")
    ok(f"reproducir, pausar, detener ({clock})")

    page.get_by_role("button", name="+ Añadir pista").click()
    n = clips.count()
    btn("Grabar").click()
    expect(page.get_by_test_id("recording-clip")).to_be_visible()
    page.wait_for_timeout(2500)
    btn("Detener").click()
    expect(clips).to_have_count(n + 1)
    expect(page.locator('[data-name="Toma 1"]')).to_be_visible()
    saved()
    ok("grabar desde el micrófono (simulado por Chromium)")
    btn("Escuchar toma").click()
    btn("Repetir toma").click()
    expect(page.get_by_test_id("recording-clip")).to_be_visible()
    page.wait_for_timeout(1200)
    btn("Detener").click()
    expect(clips).to_have_count(n + 1)
    saved()
    ok("escuchar y repetir toma")

    before = sorted((c.get_attribute("data-name"), round(c.bounding_box()["x"]), round(c.bounding_box()["width"])) for c in clips.all())
    page.reload()
    expect(page.get_by_label("Nombre del proyecto")).to_have_value("Prueba EMR")
    expect(page.get_by_label("BPM")).to_have_value("90")
    expect(clips).to_have_count(n + 1)
    after = sorted((c.get_attribute("data-name"), round(c.bounding_box()["x"]), round(c.bounding_box()["width"])) for c in clips.all())
    assert before == after, (before, after)
    assert page.get_by_text("Audio faltante").count() == 0
    export("mix4.wav")
    ok("recargar: proyecto, clips y audio se recuperan")

    btn("Proyectos").click()
    rows = page.get_by_test_id("project-row")
    expect(rows).to_have_count(2)
    total = 2
    rows.filter(has_text="Prueba EMR").get_by_role("button", name="Duplicar").click()
    expect(rows).to_have_count(total + 1)
    rows.filter(has_text="(copia)").get_by_role("button", name="Eliminar").click()
    expect(rows).to_have_count(total)
    btn("Cerrar").click()
    export("mix5.wav")
    ok("duplicar y eliminar proyecto sin perder el audio compartido")

    page.screenshot(path=str(tmp / "desktop.png"))
    page.set_viewport_size({"width": 390, "height": 750})
    btn("Mixer").click()
    page.wait_for_timeout(500)
    page.screenshot(path=str(tmp / "mobile.png"))
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
    ok("vista móvil sin desbordamiento horizontal")

    page.wait_for_function("navigator.serviceWorker.controller !== null")
    page.wait_for_timeout(1000)
    ctx.set_offline(True)
    page.reload()
    expect(page.get_by_label("Nombre del proyecto")).to_have_value("Prueba EMR")
    ctx.set_offline(False)
    ok("abre sin conexión (PWA)")

    assert not errors, errors
    print("Sin errores en consola. Archivos:", tmp)
    browser.close()
