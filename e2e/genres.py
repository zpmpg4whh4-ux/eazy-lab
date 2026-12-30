"""Plantillas y presets de trap/reguetón en Chromium. Uso: con `pnpm start` activo, python3 e2e/genres.py"""
import sys

from playwright.sync_api import expect, sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"


def ok(msg):
    print("OK ", msg)


with sync_playwright() as p:
    browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    ctx = browser.new_context(viewport={"width": 1366, "height": 850})
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    btn = lambda name: page.get_by_role("button", name=name, exact=True)
    track_names = lambda: page.get_by_label("Nombre de la pista")

    def check_template(button, project_name, bpm):
        btn("Proyectos").click()
        btn(button).click()
        expect(page.get_by_label("Nombre del proyecto")).to_have_value(project_name)
        expect(page.get_by_label("BPM")).to_have_value(str(bpm))
        expect(page.get_by_test_id("track-header")).to_have_count(4)
        for i, name in enumerate(["Batería", "808 / Bajo", "Melodía", "Voz"]):
            expect(track_names().nth(i)).to_have_value(name)
        # Batería + 808 + melodía en el timeline; la voz espera grabación.
        expect(page.get_by_test_id("note-clip")).to_have_count(3)
        expect(page.get_by_test_id("save-status")).to_have_text("Guardado")

    page.goto(URL)
    expect(page.get_by_label("Nombre del proyecto")).to_have_value("Mi primer beat")

    check_template("+ Reguetón", "Beat de reguetón", 95)
    ok("plantilla Reguetón: 95 BPM, batería/808/melodía/voz y clips en el timeline")

    check_template("+ Trap", "Beat de trap", 140)
    ok("plantilla Trap: 140 BPM half-time con las mismas pistas")

    check_template("+ Trap latino", "Beat trap latino", 98)
    ok("plantilla Trap latino: 98 BPM")

    # Preset desde la drum machine: añade el patrón y ajusta el BPM.
    btn("Editar Batería").click()
    expect(page.get_by_test_id("drum-machine")).to_be_visible()
    page.get_by_label("Preset trap/reguetón").select_option(label="Dembow perreo · 92 BPM")
    expect(page.get_by_label("BPM")).to_have_value("92")
    expect(page.get_by_label("Nombre del patrón")).to_have_value("Dembow perreo")
    for sound, step in [("Kick", 1), ("Kick", 13), ("Clap", 4), ("Clap", 7), ("Clap", 12), ("Clap", 15)]:
        expect(btn(f"{sound} paso {step}")).to_have_attribute("aria-pressed", "true")
    expect(btn("Snare paso 4")).to_have_attribute("aria-pressed", "false")
    ok("preset Dembow perreo: patrón dembow con clap y BPM ajustado a 92")

    page.get_by_label("Preset trap/reguetón").select_option(label="Trap · 140 BPM")
    expect(page.get_by_label("BPM")).to_have_value("140")
    expect(btn("Snare paso 9")).to_have_attribute("aria-pressed", "true")
    expect(btn("Snare paso 5")).to_have_attribute("aria-pressed", "false")
    ok("preset Trap: snare half-time solo en el paso 9 y BPM a 140")

    # El proyecto de plantilla sobrevive a la recarga.
    expect(page.get_by_test_id("save-status")).to_have_text("Guardado")
    page.reload()
    expect(page.get_by_label("Nombre del proyecto")).to_have_value("Beat trap latino")
    expect(page.get_by_test_id("track-header")).to_have_count(4)
    ok("recargar: la plantilla y sus pistas persisten")

    assert not errors, errors
    print("Sin errores en consola.")
    browser.close()
