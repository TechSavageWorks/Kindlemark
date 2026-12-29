//! Kindlemark for Windows: the game's own JavaScript runs in V8 and draws with Skia. No browser, no webview.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod audio;
mod canvas;
mod host;
mod js;
mod log;
mod ops;
mod text;
mod win;

use std::{
    path::PathBuf,
    time::{Duration, Instant},
};

use winit::{
    application::ApplicationHandler,
    dpi::{LogicalSize, PhysicalPosition, PhysicalSize},
    event::{ElementState, MouseButton, MouseScrollDelta, TouchPhase, WindowEvent},
    event_loop::{ActiveEventLoop, ControlFlow, EventLoop},
    keyboard::{Key, KeyLocation, ModifiersState, NamedKey, PhysicalKey},
    platform::windows::{IconExtWindows, WindowAttributesExtWindows},
    window::{Icon, Theme, Window, WindowId},
};

use host::{Args, Host};
use ops::ev;

include!(concat!(env!("OUT_DIR"), "/scripts.rs"));
const SHIM: &str = include_str!("../js/shim.js");

#[unsafe(no_mangle)]
#[used]
pub static NvOptimusEnablement: u32 = 1;
#[unsafe(no_mangle)]
#[used]
pub static AmdPowerXpressRequestHighPerformance: u32 = 1;

const HELP: &str = "Kindlemark

  --dev <dir>        load the game scripts from <dir> (it must hold scripts.txt) instead of the built-in copies
  --pre <file.js>    run a script before the game scripts (repeatable)
  --eval <file.js>   run a script after the game scripts and switch on KTest (repeatable)
  --size <W>x<H>     window size in CSS pixels
  --scale <n>        devicePixelRatio to use instead of the monitor's
  --hidden           no window is shown and nothing takes the focus; drawing still happens
  --data <dir>       folder for saved data, the window position and the log (default %APPDATA%\\Kindlemark)
  --log <file>       log file (default Kindlemark.log in the data folder)
  --raster           draw on the processor instead of the graphics card
                     (the environment variable KINDLEMARK_RASTER=1 does the same)
  --fast             with --hidden: run frames as fast as possible instead of at the display's rate
  --sound            play sound in a test run (with --hidden or --eval the app is silent
                     and does not open the sound device)
  --no-msaa          smooth path edges without multisampling (slower on big paths)
  --profile          time every kind of drawing command (KHost.stats().byOp)
  --calm             behave as if Windows had animation effects switched off (prefers-reduced-motion)
  --no-vsync         do not wait for the display when showing a frame
  --sync-gpu         wait for the graphics card to finish every frame (for timing)
  --timeout <sec>    give up and exit with code 124 after this long
  --js-flags <text>  flags for V8
  -- <words...>      everything after this is given to test scripts as KTest.args
";

fn parse_args() -> Result<Args, String> {
    let mut a = Args::default();
    let mut it = std::env::args().skip(1);
    let need = |it: &mut dyn Iterator<Item = String>, flag: &str| it.next().ok_or(format!("{flag} needs a value."));
    while let Some(arg) = it.next() {
        match arg.as_str() {
            "--dev" => a.dev = Some(PathBuf::from(need(&mut it, "--dev")?)),
            "--pre" => a.pre.push(PathBuf::from(need(&mut it, "--pre")?)),
            "--eval" => a.evals.push(PathBuf::from(need(&mut it, "--eval")?)),
            "--size" => {
                let v = need(&mut it, "--size")?;
                let parsed = v.to_lowercase().split_once('x').and_then(|(w, h)| Some((w.parse::<u32>().ok()?, h.parse::<u32>().ok()?)));
                a.size = Some(parsed.filter(|s| s.0 > 0 && s.1 > 0 && s.0 <= 16384 && s.1 <= 16384).ok_or(format!("--size {v} is not a size like 1500x950."))?);
            }
            "--scale" => {
                let v = need(&mut it, "--scale")?;
                a.scale = Some(v.parse::<f64>().ok().filter(|s| *s >= 0.25 && *s <= 8.0).ok_or(format!("--scale {v} is not a number from 0.25 to 8."))?);
            }
            "--hidden" => a.hidden = true,
            "--data" => a.data = Some(PathBuf::from(need(&mut it, "--data")?)),
            "--log" => a.log = Some(PathBuf::from(need(&mut it, "--log")?)),
            "--raster" => a.raster = true,
            "--fast" => a.fast = true,
            "--calm" => a.calm = true,
            "--profile" => a.profile = true,
            "--no-msaa" => a.no_msaa = true,
            "--sound" => a.sound = true,
            "--no-vsync" => a.no_vsync = true,
            "--sync-gpu" => a.sync_gpu = true,
            "--timeout" => {
                let v = need(&mut it, "--timeout")?;
                a.timeout = Some(v.parse::<f64>().ok().filter(|s| *s > 0.0).ok_or(format!("--timeout {v} is not a number of seconds."))?);
            }
            "--js-flags" => a.js_flags = Some(need(&mut it, "--js-flags")?),
            "--" => a.extra = it.by_ref().collect(),
            "--help" | "-h" | "/?" => return Err(HELP.to_string()),
            "--version" => return Err(format!("Kindlemark {}", env!("CARGO_PKG_VERSION"))),
            other => return Err(format!("Unknown option {other}.\n\n{HELP}")),
        }
    }
    // The same as --raster, for test scripts that cannot add a flag: KINDLEMARK_RASTER=1.
    if std::env::var("KINDLEMARK_RASTER").is_ok_and(|v| !v.is_empty() && v != "0") {
        a.raster = true;
    }
    Ok(a)
}

/// Where the window was when the game was last closed (physical pixels).
#[derive(Clone, Copy, Debug, PartialEq)]
struct Place {
    x: i32,
    y: i32,
    w: u32,
    h: u32,
    maximized: bool,
}

impl Place {
    fn load(path: &std::path::Path) -> Option<Place> {
        let s = std::fs::read_to_string(path).ok()?;
        let field = |k: &str| -> Option<f64> {
            let at = s.find(&format!("\"{k}\""))? + k.len() + 2;
            let rest = s[at..].trim_start().strip_prefix(':')?.trim_start();
            let end = rest.find(|c: char| !(c.is_ascii_digit() || c == '-' || c == '.')).unwrap_or(rest.len());
            rest[..end].parse().ok()
        };
        let p = Place { x: field("x")? as i32, y: field("y")? as i32, w: field("w")? as u32, h: field("h")? as u32, maximized: s.contains("\"maximized\":true") };
        (p.w >= 200 && p.h >= 150).then_some(p)
    }

    fn save(&self, path: &std::path::Path) {
        let s = format!("{{\"x\":{},\"y\":{},\"w\":{},\"h\":{},\"maximized\":{}}}\n", self.x, self.y, self.w, self.h, self.maximized);
        if let Err(e) = win::write_atomic(path, s.as_bytes()) {
            log::warn(&format!("The window position could not be saved: {e}"));
        }
    }

    /// Moves and shrinks the window so that it is on a monitor that is connected now.
    fn clamp(mut self, monitors: &[(i32, i32, u32, u32)]) -> Option<Place> {
        let overlap = |p: &Place, m: &(i32, i32, u32, u32)| {
            let w = (p.x + p.w as i32).min(m.0 + m.2 as i32) - p.x.max(m.0);
            let h = (p.y + p.h as i32).min(m.1 + m.3 as i32) - p.y.max(m.1);
            if w > 0 && h > 0 { w as i64 * h as i64 } else { 0 }
        };
        let best = *monitors.iter().max_by_key(|m| overlap(&self, m))?;
        self.w = self.w.min(best.2);
        self.h = self.h.min(best.3);
        if overlap(&self, &best) < 200 * 100 {
            self.x = best.0 + (best.2 as i32 - self.w as i32) / 2;
            self.y = best.1 + (best.3 as i32 - self.h as i32) / 2;
        }
        self.x = self.x.clamp(best.0 - 8, best.0 + best.2 as i32 - 200);
        self.y = self.y.clamp(best.1, best.1 + best.3 as i32 - 100);
        Some(self)
    }
}

struct App {
    args: Args,
    data_dir: PathBuf,
    js: Option<js::Js>,
    ready: bool,
    mods: ModifiersState,
    cursor: (f64, f64),
    next_frame: Instant,
    interval: Duration,
    /// The window can be seen (not minimized, not fully covered).
    visible: bool,
    exit_code: i32,
    closing: bool,
    deadline: Option<Instant>,
    place: Option<Place>,
    persist: bool,
    /// Vertical sync turned out not to hold frames back, so frames are timed by the clock instead.
    clocked: bool,
    quick: (u32, Instant),
}

fn mod_bits(m: ModifiersState) -> f64 {
    (m.shift_key() as u32 | (m.control_key() as u32) << 1 | (m.alt_key() as u32) << 2 | (m.super_key() as u32) << 3) as f64
}

impl App {
    fn send(&mut self, kind: u32, n: &[f64]) -> f64 {
        self.js.as_mut().map_or(0.0, |j| j.event(kind, n))
    }

    fn scale(&self) -> f64 {
        host::with(|h| h.scale).unwrap_or(1.0)
    }

    fn start(&mut self, el: &ActiveEventLoop) -> Result<(), String> {
        let a = self.args.clone();
        let mut attrs = Window::default_attributes().with_title("Kindlemark").with_visible(false);
        if let Ok(icon) = Icon::from_resource(1, None) {
            attrs = attrs.with_window_icon(Some(icon.clone())).with_taskbar_icon(Some(icon));
        }
        self.persist = !a.hidden && a.size.is_none();
        if a.hidden {
            attrs = attrs.with_inner_size(PhysicalSize::new(640, 400)).with_active(false).with_skip_taskbar(true);
        } else if let Some((w, h)) = a.size {
            attrs = match a.scale {
                Some(s) => attrs.with_inner_size(PhysicalSize::new((w as f64 * s).round() as u32, (h as f64 * s).round() as u32)),
                None => attrs.with_inner_size(LogicalSize::new(w as f64, h as f64)),
            };
        } else {
            attrs = attrs.with_min_inner_size(LogicalSize::new(960.0, 600.0));
            let monitors: Vec<(i32, i32, u32, u32)> = el.available_monitors().map(|m| (m.position().x, m.position().y, m.size().width, m.size().height)).collect();
            let saved = Place::load(&self.data_dir.join("window.json")).and_then(|p| p.clamp(&monitors));
            let place = saved.or_else(|| {
                // First run: about 80% of the screen without the taskbar, in the middle.
                let (x, y, w, h) = win::work_area()?;
                let (pw, ph) = ((w as f64 * 0.8) as u32, (h as f64 * 0.8) as u32);
                Some(Place { x: x + (w - pw as i32) / 2, y: y + ((h - ph as i32) / 2 - 16).max(0), w: pw, h: ph, maximized: false })
            });
            if let Some(p) = place {
                attrs = attrs.with_inner_size(PhysicalSize::new(p.w, p.h)).with_position(PhysicalPosition::new(p.x, p.y)).with_maximized(p.maximized);
                self.place = Some(p);
            }
        }
        let mut host = Host::new(el, attrs, a.clone(), self.data_dir.clone())?;
        if a.hidden {
            host.scale = a.scale.unwrap_or(1.0);
            let (w, h) = a.size.unwrap_or((1280, 800));
            host.phys = ((w as f64 * host.scale).round() as u32, (h as f64 * host.scale).round() as u32);
        }
        let hz = host.window.current_monitor().and_then(|m| m.refresh_rate_millihertz()).map_or(60.0, |m| m as f64 / 1000.0).clamp(24.0, 500.0);
        self.interval = Duration::from_secs_f64(1.0 / hz);
        let env = js::Env {
            inner: host.css_size(),
            dpr: host.scale,
            reduced_motion: a.calm || win::reduced_motion(),
            dark: host.window.theme() == Some(Theme::Dark),
            language: win::user_language(),
            gpu: host.gfx.gr.is_some(),
            test: !a.evals.is_empty(),
            args: a.extra.clone(),
        };
        log::info(&format!(
            "Kindlemark {} started: {}x{} at scale {}, {:.0} Hz, drawing on the {}.",
            env!("CARGO_PKG_VERSION"),
            host.phys.0,
            host.phys.1,
            host.scale,
            hz,
            if env.gpu { "graphics card" } else { "processor" }
        ));
        host::HOST.with(|h| *h.borrow_mut() = Some(host));

        let mut js = js::Js::new(a.js_flags.as_deref());
        if !js.install(SHIM, &env) {
            return Err("The game could not be started (see the log).".into());
        }
        self.js = Some(js);
        let js = self.js.as_mut().unwrap();
        let run_file = |js: &mut js::Js, path: &std::path::Path| match std::fs::read_to_string(path) {
            Ok(src) => {
                js.run(&path.file_name().map_or(path.display().to_string(), |n| n.to_string_lossy().into_owned()), &src);
            }
            Err(e) => log::error(&format!("{} could not be read: {e}", path.display())),
        };
        for p in &a.pre {
            run_file(js, p);
        }
        match &a.dev {
            Some(dir) => {
                let list = std::fs::read_to_string(dir.join("scripts.txt")).map_err(|e| format!("{} could not be read: {e}", dir.join("scripts.txt").display()))?;
                for name in list.lines().map(str::trim).filter(|l| !l.is_empty() && !l.starts_with('#')) {
                    run_file(js, &dir.join(name));
                }
            }
            None => {
                for (name, src) in SCRIPTS {
                    // scripts.txt may name files in other folders ("../paper/css.js"); errors show the file name.
                    js.run(name.rsplit(['/', '\\']).next().unwrap_or(name), src);
                }
            }
        }
        for p in &a.evals {
            run_file(js, p);
        }
        // A turn with nothing in it: draws what the scripts recorded and reads their timers.
        js.event(ev::NOP, &[]);
        self.ready = true;
        self.deadline = a.timeout.map(|s| Instant::now() + Duration::from_secs_f64(s));
        self.next_frame = Instant::now();
        if !a.hidden {
            self.frame();
            host::with(|h| {
                h.force_present();
                h.window.set_visible(true);
            });
        }
        Ok(())
    }

    /// One animation frame: the callbacks, then the picture.
    fn frame(&mut self) {
        let start = Instant::now();
        let n = self.send(ev::FRAME_BEGIN, &[host::now_ms()]) as usize;
        for _ in 0..n {
            self.send(ev::FRAME_STEP, &[]);
        }
        self.send(ev::FRAME_END, &[]);
        let visible = self.visible;
        let shown = host::with(|h| h.end_frame(start, visible)).unwrap_or(false);
        let a = &self.args;
        let waits = shown && !a.no_vsync && !self.clocked && host::with(|h| h.gl.is_some()).unwrap_or(false);
        let now = Instant::now();
        if waits {
            // Showing the frame waited for the display, so the next one can start right away.
            // If a run of frames comes back much faster than the display's rate, the driver is not waiting.
            self.quick.0 += 1;
            if self.quick.0 >= 90 {
                if now.duration_since(self.quick.1) < self.interval.mul_f64(90.0 * 0.6) {
                    self.clocked = true;
                    log::info("Vertical sync is not holding frames back; timing frames by the clock.");
                }
                self.quick = (0, now);
            }
            self.next_frame = now;
        } else if a.no_vsync || (a.hidden && a.fast) {
            self.next_frame = now;
        } else {
            self.quick = (0, now);
            let step = if self.visible || a.hidden { self.interval } else { Duration::from_millis(250) };
            self.next_frame = (start + step).max(now);
        }
    }

    fn set_visible(&mut self, visible: bool) {
        if self.visible != visible {
            self.visible = visible;
            self.send(ev::VISIBILITY, &[if visible { 0.0 } else { 1.0 }]);
        }
    }

    fn resized(&mut self) {
        let Some((w, h, s)) = host::with(|h| (h.css_size().0, h.css_size().1, h.scale)) else { return };
        self.send(ev::RESIZE, &[w, h, s]);
        self.frame();
    }

    fn track_place(&mut self) {
        if !self.persist {
            return;
        }
        host::with(|h| {
            let w = &h.window;
            if w.is_maximized() || w.fullscreen().is_some() || w.is_minimized() == Some(true) {
                return None;
            }
            let (pos, size) = (w.outer_position().ok()?, w.inner_size());
            (size.width > 0 && size.height > 0).then_some(Place { x: pos.x, y: pos.y, w: size.width, h: size.height, maximized: false })
        })
        .flatten()
        .map(|p| self.place = Some(p));
    }

    fn tick(&mut self, el: &ActiveEventLoop) {
        if !self.ready {
            return;
        }
        let t0 = Instant::now();
        let mut ran = 0;
        while host::with(|h| h.exit.is_none() && h.next_timer <= host::now_ms()).unwrap_or(false) {
            self.send(ev::TIMER, &[host::now_ms()]);
            ran += 1;
            if ran >= 500 || t0.elapsed() > Duration::from_millis(10) {
                break;
            }
        }
        if host::with(|h| h.raf_pending && h.exit.is_none()).unwrap_or(false) && Instant::now() >= self.next_frame {
            self.frame();
        }
        if let Some(js) = self.js.as_mut() {
            js.pump();
        }
        if let Some((w, h)) = host::with(|h| h.resize_request.take()).flatten() {
            let hidden = self.args.hidden;
            host::with(|host| {
                let phys = ((w as f64 * host.scale).round() as u32, (h as f64 * host.scale).round() as u32);
                if hidden {
                    host.phys = phys;
                } else {
                    let _ = host.window.request_inner_size(PhysicalSize::new(phys.0, phys.1));
                }
            });
            if hidden {
                self.resized();
            }
        }
        if self.deadline.is_some_and(|d| Instant::now() >= d) {
            log::error("Timed out.");
            host::with(|h| h.exit = Some(124));
        }
        if let Some(code) = host::with(|h| h.exit).flatten() {
            return self.finish(el, code);
        }
        let (timer, raf) = host::with(|h| (h.next_timer, h.raf_pending)).unwrap_or((f64::INFINITY, false));
        let now = Instant::now();
        let mut wake: Option<Instant> = self.deadline;
        let mut sooner = |t: Instant| wake = Some(wake.map_or(t, |w| w.min(t)));
        if timer.is_finite() {
            sooner(now + Duration::from_secs_f64(((timer - host::now_ms()) / 1000.0).max(0.0)));
        }
        if raf {
            sooner(self.next_frame);
        }
        el.set_control_flow(match wake {
            Some(t) if t <= now => ControlFlow::Poll,
            Some(t) => ControlFlow::WaitUntil(t),
            None => ControlFlow::Wait,
        });
    }

    fn finish(&mut self, el: &ActiveEventLoop, code: i32) {
        if self.closing {
            return;
        }
        self.closing = true;
        self.exit_code = code;
        self.send(ev::CLOSE, &[]);
        if self.persist {
            if let Some(mut p) = self.place {
                p.maximized = host::with(|h| h.window.is_maximized()).unwrap_or(false);
                p.save(&self.data_dir.join("window.json"));
            }
        }
        self.ready = false;
        self.js = None;
        if let Some(h) = host::HOST.with(|h| h.borrow_mut().take()) {
            h.window.set_visible(false);
            h.shutdown();
        }
        log::info(&format!("Kindlemark closed (exit code {code})."));
        el.exit();
    }
}

fn key_names(event: &winit::event::KeyEvent) -> (String, String) {
    let key = match &event.logical_key {
        Key::Character(s) => s.to_string(),
        Key::Named(NamedKey::Space) => " ".into(),
        Key::Named(NamedKey::Super) => "Meta".into(),
        Key::Named(n) => format!("{n:?}"),
        Key::Dead(_) => "Dead".into(),
        Key::Unidentified(_) => "Unidentified".into(),
    };
    let code = match event.physical_key {
        PhysicalKey::Code(c) => format!("{c:?}").replace("Super", "Meta"),
        PhysicalKey::Unidentified(_) => String::new(),
    };
    (key, code)
}

impl ApplicationHandler for App {
    fn resumed(&mut self, el: &ActiveEventLoop) {
        if self.ready || self.closing {
            return;
        }
        if let Err(e) = self.start(el) {
            log::error(&e);
            self.closing = true;
            self.exit_code = 1;
            self.js = None;
            if let Some(h) = host::HOST.with(|h| h.borrow_mut().take()) {
                h.shutdown();
            }
            el.exit();
        }
    }

    fn window_event(&mut self, el: &ActiveEventLoop, _id: WindowId, event: WindowEvent) {
        if !self.ready {
            return;
        }
        if self.args.hidden {
            if matches!(event, WindowEvent::CloseRequested) {
                self.finish(el, 0);
            }
            return;
        }
        let s = self.scale();
        let m = mod_bits(self.mods);
        match event {
            WindowEvent::CloseRequested => self.finish(el, 0),
            WindowEvent::Resized(size) => {
                let minimized = size.width == 0 || size.height == 0 || host::with(|h| h.window.is_minimized() == Some(true)).unwrap_or(false);
                if minimized {
                    return self.set_visible(false);
                }
                self.set_visible(true);
                if host::with(|h| h.phys != (size.width, size.height)).unwrap_or(false) {
                    host::with(|h| h.resized(size.width, size.height));
                    self.resized();
                }
                self.track_place();
            }
            WindowEvent::Moved(_) => self.track_place(),
            WindowEvent::ScaleFactorChanged { scale_factor, .. } => {
                if self.args.scale.is_none() {
                    host::with(|h| h.scale = scale_factor);
                    self.resized();
                }
                if let Some(hz) = host::with(|h| h.window.current_monitor().and_then(|m| m.refresh_rate_millihertz())).flatten() {
                    self.interval = Duration::from_secs_f64(1000.0 / (hz as f64).clamp(24_000.0, 500_000.0));
                }
            }
            WindowEvent::Occluded(hidden) => self.set_visible(!hidden),
            WindowEvent::RedrawRequested => {
                host::with(|h| h.force_present());
            }
            WindowEvent::Focused(on) => {
                if !on {
                    self.mods = ModifiersState::empty();
                }
                self.send(ev::FOCUS, &[on as u32 as f64]);
            }
            WindowEvent::ThemeChanged(t) => {
                self.send(ev::SETTINGS, &[(self.args.calm || win::reduced_motion()) as u32 as f64, (t == Theme::Dark) as u32 as f64]);
            }
            WindowEvent::ModifiersChanged(mods) => self.mods = mods.state(),
            WindowEvent::CursorMoved { position, .. } => {
                self.cursor = (position.x / s, position.y / s);
                self.send(ev::MOUSE_MOVE, &[self.cursor.0, self.cursor.1, m]);
            }
            WindowEvent::CursorLeft { .. } => {
                self.send(ev::MOUSE_LEAVE, &[]);
            }
            WindowEvent::MouseInput { state, button, .. } => {
                let index = match button {
                    MouseButton::Left => 0.0,
                    MouseButton::Middle => 1.0,
                    MouseButton::Right => 2.0,
                    MouseButton::Back => 3.0,
                    MouseButton::Forward => 4.0,
                    MouseButton::Other(_) => return,
                };
                self.send(ev::MOUSE_BUTTON, &[self.cursor.0, self.cursor.1, m, index, (state == ElementState::Pressed) as u32 as f64]);
            }
            WindowEvent::MouseWheel { delta, .. } => {
                // A notch of the wheel is 100 pixels, as in Chrome on Windows.
                let (dx, dy) = match delta {
                    MouseScrollDelta::LineDelta(x, y) => (-x as f64 * 100.0, -y as f64 * 100.0),
                    MouseScrollDelta::PixelDelta(p) => (-p.x / s, -p.y / s),
                };
                self.send(ev::WHEEL, &[self.cursor.0, self.cursor.1, dx, dy, m]);
            }
            WindowEvent::Touch(t) => {
                let phase = match t.phase {
                    TouchPhase::Started => 0.0,
                    TouchPhase::Moved => 1.0,
                    TouchPhase::Ended => 2.0,
                    TouchPhase::Cancelled => 3.0,
                };
                self.send(ev::TOUCH, &[t.location.x / s, t.location.y / s, phase, (t.id % 1000) as f64]);
            }
            WindowEvent::KeyboardInput { event, is_synthetic, .. } => {
                if is_synthetic {
                    return;
                }
                let down = event.state == ElementState::Pressed;
                let f11 = event.logical_key == Key::Named(NamedKey::F11);
                let alt_enter = event.logical_key == Key::Named(NamedKey::Enter) && self.mods.alt_key();
                if f11 || alt_enter {
                    if down && !event.repeat {
                        host::with(|h| {
                            let on = h.window.fullscreen().is_none();
                            h.set_fullscreen(on);
                        });
                    }
                    return;
                }
                let (key, code) = key_names(&event);
                let location = match event.location {
                    KeyLocation::Standard => 0.0,
                    KeyLocation::Left => 1.0,
                    KeyLocation::Right => 2.0,
                    KeyLocation::Numpad => 3.0,
                };
                if let Some(js) = self.js.as_mut() {
                    js.event_with(ev::KEY, &[down as u32 as f64, m, event.repeat as u32 as f64, location], Some((&key, &code)));
                }
            }
            _ => {}
        }
        if let Some(code) = host::with(|h| h.exit).flatten() {
            self.finish(el, code);
        }
    }

    fn about_to_wait(&mut self, el: &ActiveEventLoop) {
        self.tick(el);
    }
}

fn main() {
    win::attach_console();
    let args = match parse_args() {
        Ok(a) => a,
        Err(msg) => {
            let bad = msg.starts_with("Unknown") || msg.contains("needs a value") || msg.contains("is not a");
            if bad { eprintln!("{msg}") } else { println!("{msg}") }
            std::process::exit(if bad { 2 } else { 0 });
        }
    };
    host::now_ms();
    let data_dir = args.data.clone().unwrap_or_else(|| PathBuf::from(std::env::var_os("APPDATA").unwrap_or_else(|| ".".into())).join("Kindlemark"));
    let _ = std::fs::create_dir_all(&data_dir);
    log::open(&args.log.clone().unwrap_or_else(|| data_dir.join("Kindlemark.log")));
    std::panic::set_hook(Box::new(|info| {
        log::error(&format!("The program hit an internal error and has to close: {info}"));
    }));
    let event_loop = match EventLoop::new() {
        Ok(l) => l,
        Err(e) => {
            log::error(&format!("The window system could not be started: {e}"));
            std::process::exit(1);
        }
    };
    let now = Instant::now();
    let mut app = App {
        args,
        data_dir,
        js: None,
        ready: false,
        mods: ModifiersState::empty(),
        cursor: (0.0, 0.0),
        next_frame: now,
        interval: Duration::from_secs_f64(1.0 / 60.0),
        visible: true,
        exit_code: 0,
        closing: false,
        deadline: None,
        place: None,
        persist: false,
        clocked: false,
        quick: (0, now),
    };
    if let Err(e) = event_loop.run_app(&mut app) {
        log::error(&format!("The window system stopped with an error: {e}"));
        app.exit_code = 1;
    }
    std::process::exit(app.exit_code);
}
