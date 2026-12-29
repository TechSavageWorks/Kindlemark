//! V8: the isolate, the native functions the shim builds the browser APIs on, and error reporting.

use std::{cell::RefCell, path::PathBuf, sync::atomic::{AtomicBool, Ordering}};

use crate::{host, log, ops, update, win};

/// The licenses of everything the app is built from (native/THIRD-PARTY-NOTICES.txt).
const NOTICES: &str = include_str!("../THIRD-PARTY-NOTICES.txt");

thread_local! {
    static REJECTS: RefCell<Vec<(v8::Global<v8::Promise>, v8::Global<v8::Value>)>> = const { RefCell::new(Vec::new()) };
}
/// File access for test scripts is only switched on when the program was started with `--eval`.
static TEST: AtomicBool = AtomicBool::new(false);

pub struct Env {
    pub inner: (f64, f64),
    pub dpr: f64,
    pub reduced_motion: bool,
    pub dark: bool,
    pub language: String,
    pub gpu: bool,
    pub test: bool,
    pub args: Vec<String>,
    pub data_dir: String,
    pub log_path: String,
}

pub struct Js {
    isolate: v8::OwnedIsolate,
    context: v8::Global<v8::Context>,
    entry: Option<v8::Global<v8::Function>>,
}

extern "C" fn on_reject(msg: v8::PromiseRejectMessage) {
    v8::callback_scope!(unsafe scope, &msg);
    let promise = msg.get_promise();
    match msg.get_event() {
        v8::PromiseRejectEvent::PromiseRejectWithNoHandler => {
            let value = msg.get_value().unwrap_or_else(|| v8::undefined(scope).into());
            let pair = (v8::Global::new(scope, promise), v8::Global::new(scope, value));
            REJECTS.with(|r| r.borrow_mut().push(pair));
        }
        v8::PromiseRejectEvent::PromiseHandlerAddedAfterReject => {
            REJECTS.with(|r| r.borrow_mut().retain(|(p, _)| v8::Local::new(scope, p) != promise));
        }
        _ => {}
    }
}

fn error_text(scope: &mut v8::PinScope, value: v8::Local<v8::Value>) -> String {
    let text = value.to_rust_string_lossy(scope);
    if let Ok(obj) = v8::Local::<v8::Object>::try_from(value) {
        let key = v8::String::new(scope, "stack").unwrap();
        if let Some(stack) = obj.get(scope, key.into()).filter(|s| s.is_string()) {
            let stack = stack.to_rust_string_lossy(scope);
            return if stack.contains(&text) { stack } else { format!("{text}\n{stack}") };
        }
    }
    text
}

fn report_rejections(scope: &mut v8::PinScope) {
    let list: Vec<_> = REJECTS.with(|r| std::mem::take(&mut *r.borrow_mut()));
    for (_, value) in list {
        let value = v8::Local::new(scope, &value);
        let text = error_text(scope, value);
        log::error(&format!("Unhandled promise rejection: {text}"));
    }
}

fn report(tc: &mut v8::PinnedRef<'_, v8::TryCatch<v8::HandleScope>>) {
    let Some(exc) = tc.exception() else {
        log::error("A script was stopped.");
        return;
    };
    let mut text = error_text(tc, exc);
    if let Some(m) = tc.message() {
        let file = m.get_script_resource_name(tc).map(|s| s.to_rust_string_lossy(tc)).unwrap_or_default();
        let line = m.get_line_number(tc).unwrap_or(0);
        if !text.contains(&format!("{file}:{line}")) {
            text = format!("{text}\n    at {file}:{line}:{}", m.get_start_column() + 1);
        }
    }
    log::error(&format!("Uncaught {text}"));
}

// ---------- helpers for the native functions ----------

fn num(scope: &mut v8::PinScope, a: &v8::FunctionCallbackArguments, i: i32) -> f64 {
    a.get(i).number_value(scope).unwrap_or(0.0)
}

fn text(scope: &mut v8::PinScope, a: &v8::FunctionCallbackArguments, i: i32) -> String {
    a.get(i).to_rust_string_lossy(scope)
}

fn throw(scope: &mut v8::PinScope, msg: &str) {
    let m = v8::String::new(scope, msg).unwrap();
    let e = v8::Exception::error(scope, m);
    scope.throw_exception(e);
}

fn set<'s>(scope: &mut v8::PinScope<'s, '_>, obj: v8::Local<'s, v8::Object>, key: &str, value: v8::Local<'s, v8::Value>) {
    let k = v8::String::new(scope, key).unwrap();
    obj.set(scope, k.into(), value);
}

fn set_num<'s>(scope: &mut v8::PinScope<'s, '_>, obj: v8::Local<'s, v8::Object>, key: &str, value: f64) {
    let v = v8::Number::new(scope, value);
    set(scope, obj, key, v.into());
}

fn bytes_of<'a>(value: v8::Local<'a, v8::Value>) -> Option<&'a mut [u8]> {
    let view = v8::Local::<v8::ArrayBufferView>::try_from(value).ok()?;
    let (ptr, len) = (view.data() as *mut u8, view.byte_length());
    if ptr.is_null() || len == 0 {
        return Some(&mut []);
    }
    // The buffer stays where it is while the native function runs: no JavaScript runs meanwhile.
    Some(unsafe { std::slice::from_raw_parts_mut(ptr, len) })
}

fn base64(data: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(data.len().div_ceil(3) * 4);
    for c in data.chunks(3) {
        let v = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        out.push(T[(v >> 18) as usize] as char);
        out.push(T[(v >> 12 & 63) as usize] as char);
        out.push(if c.len() > 1 { T[(v >> 6 & 63) as usize] as char } else { '=' });
        out.push(if c.len() > 2 { T[(v & 63) as usize] as char } else { '=' });
    }
    out
}

fn storage_path() -> Option<PathBuf> {
    host::with(|h| h.data_dir.join("storage.json"))
}

// ---------- the native functions ----------

fn n_flush(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    let Ok(arr) = v8::Local::<v8::Float64Array>::try_from(a.get(0)) else { return };
    let n = (num(scope, &a, 1) as usize).min(arr.byte_length() / 8);
    let ptr = arr.data() as *const f64;
    if ptr.is_null() || n == 0 {
        return;
    }
    let cmds = unsafe { std::slice::from_raw_parts(ptr, n) };
    let strs = v8::Local::<v8::Array>::try_from(a.get(2)).ok();
    let delta = {
        let mut text = |i: usize| -> String { strs.and_then(|l| l.get_index(scope, i as u32)).map(|v| v.to_rust_string_lossy(scope)).unwrap_or_default() };
        host::with(|h| {
            h.gfx.run(cmds, &mut text);
            std::mem::take(&mut h.gfx.mem_delta)
        })
        .unwrap_or(0)
    };
    if delta != 0 {
        scope.adjust_amount_of_external_allocated_memory(delta);
    }
}

fn n_log(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    let level = num(scope, &a, 0) as u32;
    log::line(level, &text(scope, &a, 1));
}

fn n_now(_scope: &mut v8::PinScope, _a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    rv.set_double(host::now_ms());
}

fn n_font(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    let families = text(scope, &a, 0);
    let (weight, italic, size) = (num(scope, &a, 1) as u16, a.get(2).boolean_value(scope), num(scope, &a, 3) as f32);
    rv.set_double(host::with(|h| h.gfx.fonts.resolve(&families, weight, italic, size)).unwrap_or(0) as f64);
}

fn n_measure_text(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    let (font, s, ls) = (num(scope, &a, 0) as u32, text(scope, &a, 1), num(scope, &a, 2) as f32);
    let m = host::with(|h| {
        let shaped = h.gfx.fonts.shape(font, &s, ls);
        let fm = h.gfx.fonts.metrics(font);
        [shaped.width, shaped.ink.left, shaped.ink.right, -shaped.ink.top, shaped.ink.bottom, fm.ascent, fm.descent, fm.em_ascent, fm.em_descent, fm.hanging]
    })
    .unwrap_or([0.0; 10]);
    let out = v8::Array::new(scope, 10);
    for (i, v) in m.iter().enumerate() {
        let v = v8::Number::new(scope, *v as f64);
        out.set_index(scope, i as u32, v.into());
    }
    rv.set(out.into());
}

fn n_svg_path(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    let d = text(scope, &a, 0);
    rv.set_double(host::with(|h| h.gfx.svg_path(&d)).unwrap_or(0) as f64);
}

fn n_point_in(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    let v: Vec<f64> = (0..6).map(|i| num(scope, &a, i)).collect();
    rv.set_bool(host::with(|h| h.gfx.point_in(v[0] as u32, v[1] != 0.0, v[2] as f32, v[3] as f32, v[4] != 0.0, v[5] != 0.0)).unwrap_or(false));
}

fn n_get_image_data(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    let v: Vec<f64> = (0..5).map(|i| num(scope, &a, i)).collect();
    let (w, h) = (v[3] as i32, v[4] as i32);
    if w <= 0 || h <= 0 || w as i64 * h as i64 * 4 > i32::MAX as i64 {
        return throw(scope, "getImageData: the area is empty or too large");
    }
    let data = host::with(|host| host.gfx.get_image_data(v[0] as u32, v[1] as i32, v[2] as i32, w, h)).unwrap_or_default();
    let store = v8::ArrayBuffer::new_backing_store_from_vec(data).make_shared();
    rv.set(v8::ArrayBuffer::with_backing_store(scope, &store).into());
}

fn n_put_image_data(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    let Some(data) = bytes_of(a.get(1)) else { return };
    let id = num(scope, &a, 0) as u32;
    let v: Vec<i32> = (2..10).map(|i| num(scope, &a, i) as i32).collect();
    host::with(|h| h.gfx.put_image_data(id, data, v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7]));
}

fn n_to_data_url(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    let id = num(scope, &a, 0) as u32;
    let url = match host::with(|h| h.gfx.encode_png(id)).flatten() {
        Some(png) => format!("data:image/png;base64,{}", base64(&png)),
        None => "data:,".to_string(),
    };
    rv.set(v8::String::new(scope, &url).unwrap().into());
}

fn n_save_png(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    if !TEST.load(Ordering::Relaxed) {
        return throw(scope, "Pictures can only be saved in test runs.");
    }
    let (id, path) = (num(scope, &a, 0) as u32, text(scope, &a, 1));
    let png = host::with(|h| h.gfx.encode_png(id)).flatten();
    let done = png.ok_or("the canvas is empty".to_string()).and_then(|png| {
        if let Some(dir) = std::path::Path::new(&path).parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        std::fs::write(&path, png).map_err(|e| e.to_string())
    });
    if let Err(e) = done {
        throw(scope, &format!("The picture {path} could not be saved: {e}"));
    }
}

fn n_shader_compile(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    let src = text(scope, &a, 0);
    let made = host::with(|h| {
        let id = h.gfx.compile_shader(&src)?;
        let fx = h.gfx.shader_info(id).unwrap();
        Ok::<_, String>((id, fx.info.clone(), fx.children.clone(), fx.slots))
    });
    match made {
        Some(Ok((id, uniforms, children, slots))) => {
            let out = v8::Object::new(scope);
            set_num(scope, out, "id", id as f64);
            set_num(scope, out, "slots", slots as f64);
            let us = v8::Array::new(scope, uniforms.len() as i32);
            for (i, (name, n)) in uniforms.iter().enumerate() {
                let u = v8::Object::new(scope);
                let nm = v8::String::new(scope, name).unwrap();
                set(scope, u, "name", nm.into());
                set_num(scope, u, "slots", *n as f64);
                us.set_index(scope, i as u32, u.into());
            }
            set(scope, out, "uniforms", us.into());
            let cs = v8::Array::new(scope, children.len() as i32);
            for (i, name) in children.iter().enumerate() {
                let nm = v8::String::new(scope, name).unwrap();
                cs.set_index(scope, i as u32, nm.into());
            }
            set(scope, out, "children", cs.into());
            rv.set(out.into());
        }
        Some(Err(log)) => throw(scope, log.trim_end()),
        None => throw(scope, "The host is not ready."),
    }
}

fn n_sched(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    let (due, rafs) = (num(scope, &a, 0), num(scope, &a, 1));
    host::with(|h| {
        h.next_timer = if due.is_nan() { f64::INFINITY } else { due };
        h.raf_pending = rafs > 0.0;
    });
}

fn n_storage_load(scope: &mut v8::PinScope, _a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    let raw = storage_path().and_then(|p| std::fs::read_to_string(p).ok()).unwrap_or_default();
    rv.set(v8::String::new(scope, &raw).unwrap().into());
}

fn n_storage_save(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    let json = text(scope, &a, 0);
    if let Some(path) = storage_path() {
        if let Err(e) = win::write_atomic(&path, json.as_bytes()) {
            log::warn(&format!("Saved data could not be written to {}: {e}", path.display()));
        }
    }
}

fn n_clipboard_read(scope: &mut v8::PinScope, _a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    let s = win::clipboard_read().unwrap_or_default();
    rv.set(v8::String::new(scope, &s).unwrap().into());
}

fn n_clipboard_write(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    if !win::clipboard_write(&text(scope, &a, 0)) {
        throw(scope, "The clipboard could not be written.");
    }
}

fn n_open_external(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    let url = text(scope, &a, 0);
    if !url.starts_with("https://") {
        return throw(scope, "openExternal only opens https:// links.");
    }
    // A hidden test run must not open the user's browser.
    let hidden = host::with(|h| h.args.hidden).unwrap_or(false);
    rv.set_bool(if hidden { true } else { win::open_url(&url) });
}

fn n_quit(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    let code = num(scope, &a, 0) as i32;
    host::with(|h| {
        h.exit.get_or_insert(code);
    });
}

fn n_set_fullscreen(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    let on = a.get(0).boolean_value(scope);
    host::with(|h| h.set_fullscreen(on));
}

fn n_is_fullscreen(_scope: &mut v8::PinScope, _a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    rv.set_bool(host::with(|h| h.window.fullscreen().is_some()).unwrap_or(false));
}

fn n_set_cursor(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    use winit::window::CursorIcon as C;
    // Windows has no open-hand cursor of its own, so grab and grabbing show the four-way arrow, like move.
    let icon = match text(scope, &a, 0).as_str() {
        "pointer" => C::Pointer,
        "text" => C::Text,
        "grab" | "grabbing" | "move" => C::Move,
        "not-allowed" => C::NotAllowed,
        "ew-resize" => C::EwResize,
        "ns-resize" => C::NsResize,
        "crosshair" => C::Crosshair,
        _ => C::Default,
    };
    host::with(|h| h.window.set_cursor(icon));
}

fn n_set_title(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    let t = text(scope, &a, 0);
    host::with(|h| h.window.set_title(&t));
}

fn n_audio_rate(_scope: &mut v8::PinScope, _a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    rv.set_double(host::with(|h| if h.silent() { 48000 } else { h.audio().map_or(0, |a| a.rate) }).unwrap_or(0) as f64);
}

fn n_audio_time(_scope: &mut v8::PinScope, _a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    rv.set_double(host::with(|h| h.audio().map_or(host::now_ms() / 1000.0, |a| a.time())).unwrap_or(0.0));
}

fn n_audio_play(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    let mut data: Vec<Vec<f32>> = Vec::new();
    if let Ok(list) = v8::Local::<v8::Array>::try_from(a.get(0)) {
        for i in 0..list.length() {
            let Some(bytes) = list.get_index(scope, i).and_then(bytes_of) else { continue };
            data.push(bytes.chunks_exact(4).map(|c| f32::from_ne_bytes([c[0], c[1], c[2], c[3]])).collect());
        }
    }
    let v: Vec<f64> = (1..6).map(|i| num(scope, &a, i)).collect();
    let id = host::with(|h| {
        if h.silent() {
            // a silent run: the sound is accepted and given a number, and nothing is played
            h.silent_voice += 1;
            return h.silent_voice;
        }
        h.audio().map_or(0, |au| au.play(data, v[0], v[1], v[2] as f32, v[3] != 0.0, v[4]))
    })
    .unwrap_or(0);
    rv.set_double(id as f64);
}

fn n_audio_gain(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    let (id, g) = (num(scope, &a, 0) as u32, num(scope, &a, 1) as f32);
    host::with(|h| h.audio().map(|au| au.gain(id, g)));
}

fn n_audio_stop(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    let id = num(scope, &a, 0) as u32;
    host::with(|h| h.audio().map(|au| au.stop(id)));
}

fn n_random(_scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    if let Some(out) = bytes_of(a.get(0)) {
        win::random_bytes(out);
    }
}

fn n_stats(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    let reset = a.get(0).boolean_value(scope);
    let Some((fs, gs, canvases, cache, gpu)) = host::with(|h| {
        let cache = h.gfx.gr.as_ref().map_or(0, |g| g.resource_cache_usage().resource_bytes);
        h.gfx.stats.bytes = h.gfx.live_bytes;
        let out = (h.stats, h.gfx.stats, h.gfx.canvas_count(), cache, h.gfx.gr.is_some());
        if reset {
            h.stats = Default::default();
            h.gfx.stats = Default::default();
        }
        out
    }) else {
        return;
    };
    let o = v8::Object::new(scope);
    set_num(scope, o, "frames", fs.frames as f64);
    set_num(scope, o, "presented", fs.presented as f64);
    set_num(scope, o, "workMs", fs.work_sum);
    set_num(scope, o, "workMaxMs", fs.work_max);
    set_num(scope, o, "presentMs", fs.present_sum);
    set_num(scope, o, "drawMs", gs.draw_secs * 1000.0);
    set_num(scope, o, "gpuMs", fs.gpu_sum);
    set_num(scope, o, "ops", gs.ops as f64);
    // With --profile: for each drawing command that ran, how many times and for how many milliseconds.
    if gs.op_count.iter().any(|&n| n > 0) {
        let by = v8::Object::new(scope);
        for (name, code) in ops::op::OPS {
            let n = gs.op_count[*code as usize & 127];
            if n > 0 {
                let pair = v8::Array::new(scope, 2);
                let count = v8::Number::new(scope, n as f64);
                let ms = v8::Number::new(scope, gs.op_secs[*code as usize & 127] * 1000.0);
                pair.set_index(scope, 0, count.into());
                pair.set_index(scope, 1, ms.into());
                set(scope, by, name, pair.into());
            }
        }
        set(scope, o, "byOp", by.into());
    }
    set_num(scope, o, "flushes", gs.flushes as f64);
    set_num(scope, o, "canvases", canvases as f64);
    set_num(scope, o, "canvasBytes", gs.bytes as f64);
    set_num(scope, o, "gpuCacheBytes", cache as f64);
    let g = v8::Boolean::new(scope, gpu);
    set(scope, o, "gpu", g.into());
    rv.set(o.into());
}

fn n_write_file(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    if !TEST.load(Ordering::Relaxed) {
        return throw(scope, "Files can only be written in test runs.");
    }
    let (path, body) = (text(scope, &a, 0), text(scope, &a, 1));
    if let Some(dir) = std::path::Path::new(&path).parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    if let Err(e) = std::fs::write(&path, body) {
        throw(scope, &format!("The file {path} could not be written: {e}"));
    }
}

fn n_read_file(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    if !TEST.load(Ordering::Relaxed) {
        return throw(scope, "Files can only be read in test runs.");
    }
    let path = text(scope, &a, 0);
    match std::fs::read_to_string(&path) {
        Ok(s) => rv.set(v8::String::new(scope, &s).unwrap().into()),
        Err(e) => throw(scope, &format!("The file {path} could not be read: {e}")),
    }
}

fn n_resize_window(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    let (w, h) = (num(scope, &a, 0), num(scope, &a, 1));
    host::with(|host| host.resize_request = Some((w.max(1.0) as u32, h.max(1.0) as u32)));
}

/// Shows a file in its folder, or a folder, in File Explorer.
fn n_open_path(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    let path = PathBuf::from(text(scope, &a, 0));
    // A hidden test run must not open windows on the user's desktop.
    let hidden = host::with(|h| h.args.hidden).unwrap_or(false);
    rv.set_bool(if hidden { path.is_absolute() && path.exists() } else { path.is_absolute() && win::show_in_explorer(&path) });
}

fn n_notices(scope: &mut v8::PinScope, _a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    rv.set(v8::String::new(scope, NOTICES).unwrap().into());
}

/// Writes the notices into the data folder and opens them in the user's text viewer.
fn n_show_notices(_scope: &mut v8::PinScope, _a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    let Some((dir, hidden)) = host::with(|h| (h.data_dir.clone(), h.args.hidden)) else { return rv.set_bool(false) };
    let path = dir.join("THIRD-PARTY-NOTICES.txt");
    // Notepad wants Windows line ends.
    let text = NOTICES.replace("\r\n", "\n").replace('\n', "\r\n");
    if let Err(e) = win::write_atomic(&path, text.as_bytes()) {
        log::warn(&format!("The notices could not be written to {}: {e}", path.display()));
        return rv.set_bool(false);
    }
    rv.set_bool(hidden || win::open_text_file(&path));
}

fn update_cache_path() -> PathBuf {
    update::CONFIG.get().map(|c| c.data_dir.join("update").join("check.json")).unwrap_or_default()
}

fn n_update_cache_load(scope: &mut v8::PinScope, _a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    let s = std::fs::read_to_string(update_cache_path()).unwrap_or_default();
    rv.set(v8::String::new(scope, &s).unwrap().into());
}

fn n_update_cache_save(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    if let Err(e) = win::write_atomic(&update_cache_path(), text(scope, &a, 0).as_bytes()) {
        log::warn(&format!("The last update check could not be saved: {e}"));
    }
}

fn n_update_fetch(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    update::fetch_feed(num(scope, &a, 0), text(scope, &a, 1));
}

fn n_update_download(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    update::download(num(scope, &a, 0), text(scope, &a, 1), num(scope, &a, 2), text(scope, &a, 3), text(scope, &a, 4));
}

fn n_update_cancel(_scope: &mut v8::PinScope, _a: v8::FunctionCallbackArguments, _rv: v8::ReturnValue) {
    update::cancel();
}

/// Starts the swap. Gives "" when the app should now close, or the reason it was refused.
fn n_update_install(scope: &mut v8::PinScope, _a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    let out = update::install().err().unwrap_or_default();
    rv.set(v8::String::new(scope, &out).unwrap().into());
}

fn n_update_ready(_scope: &mut v8::PinScope, _a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    rv.set_bool(update::ready());
}

/// For tests: what Windows says about a file's signature ("ok\n<signer>" or "no\n<why>") and its version resource.
fn n_file_facts(scope: &mut v8::PinScope, a: v8::FunctionCallbackArguments, mut rv: v8::ReturnValue) {
    if !TEST.load(Ordering::Relaxed) {
        return throw(scope, "Files can only be examined in test runs.");
    }
    let path = PathBuf::from(text(scope, &a, 0));
    let sig = match update::signer(&path) {
        Ok(s) => format!("ok\n{s}"),
        Err(e) => format!("no\n{e}"),
    };
    let (product, version) = update::file_version(&path).unwrap_or_default();
    let sha = std::fs::File::open(&path).ok().and_then(|f| update::sha256_hex(f).ok()).unwrap_or_default();
    let out = format!("{sig}\n{product}\n{version}\n{sha}\n{}", win::app_id());
    rv.set(v8::String::new(scope, &out).unwrap().into());
}

fn reg<'s>(scope: &mut v8::PinScope<'s, '_>, obj: v8::Local<'s, v8::Object>, name: &str, f: impl v8::MapFnTo<v8::FunctionCallback>) {
    let func = v8::Function::new(scope, f).unwrap();
    set(scope, obj, name, func.into());
}

fn build_native<'s>(scope: &mut v8::PinScope<'s, '_>, env: &Env) -> v8::Local<'s, v8::Object> {
    let n = v8::Object::new(scope);
    for (table, key) in [(ops::op::OPS, "ops"), (ops::ev::EVENTS, "events")] {
        let t = v8::Object::new(scope);
        for (name, code) in table {
            set_num(scope, t, name, *code as f64);
        }
        set(scope, n, key, t.into());
    }
    let e = v8::Object::new(scope);
    set_num(scope, e, "innerWidth", env.inner.0);
    set_num(scope, e, "innerHeight", env.inner.1);
    set_num(scope, e, "devicePixelRatio", env.dpr);
    set_num(scope, e, "cores", std::thread::available_parallelism().map_or(4, |n| n.get()) as f64);
    for (k, v) in [("reducedMotion", env.reduced_motion), ("dark", env.dark), ("gpu", env.gpu), ("test", env.test)] {
        let b = v8::Boolean::new(scope, v);
        set(scope, e, k, b.into());
    }
    let up = update::CONFIG.get();
    let current = up.map_or(env!("CARGO_PKG_VERSION"), |c| c.current.as_str());
    let feed = up.map_or(update::FEED, |c| c.feed.as_str());
    if let Some((from, failed)) = up.and_then(|c| c.result.as_ref()) {
        let s = v8::String::new(scope, from).unwrap();
        set(scope, e, "updatedFrom", s.into());
        if let Some(why) = failed {
            let s = v8::String::new(scope, why).unwrap();
            set(scope, e, "updateFailed", s.into());
        }
    }
    for (k, v) in [("language", env.language.as_str()), ("version", current), ("builtVersion", env!("CARGO_PKG_VERSION")), ("dataDir", env.data_dir.as_str()), ("logPath", env.log_path.as_str()), ("updateFeed", feed)] {
        let s = v8::String::new(scope, v).unwrap();
        set(scope, e, k, s.into());
    }
    let list = v8::Array::new(scope, env.args.len() as i32);
    for (i, a) in env.args.iter().enumerate() {
        let s = v8::String::new(scope, a).unwrap();
        list.set_index(scope, i as u32, s.into());
    }
    set(scope, e, "args", list.into());
    set(scope, n, "env", e.into());

    reg(scope, n, "flush", n_flush);
    reg(scope, n, "log", n_log);
    reg(scope, n, "now", n_now);
    reg(scope, n, "font", n_font);
    reg(scope, n, "measureText", n_measure_text);
    reg(scope, n, "svgPath", n_svg_path);
    reg(scope, n, "pointIn", n_point_in);
    reg(scope, n, "getImageData", n_get_image_data);
    reg(scope, n, "putImageData", n_put_image_data);
    reg(scope, n, "toDataURL", n_to_data_url);
    reg(scope, n, "savePng", n_save_png);
    reg(scope, n, "shaderCompile", n_shader_compile);
    reg(scope, n, "sched", n_sched);
    reg(scope, n, "storageLoad", n_storage_load);
    reg(scope, n, "storageSave", n_storage_save);
    reg(scope, n, "clipboardRead", n_clipboard_read);
    reg(scope, n, "clipboardWrite", n_clipboard_write);
    reg(scope, n, "openExternal", n_open_external);
    reg(scope, n, "quit", n_quit);
    reg(scope, n, "setFullscreen", n_set_fullscreen);
    reg(scope, n, "isFullscreen", n_is_fullscreen);
    reg(scope, n, "setTitle", n_set_title);
    reg(scope, n, "setCursor", n_set_cursor);
    reg(scope, n, "audioRate", n_audio_rate);
    reg(scope, n, "audioTime", n_audio_time);
    reg(scope, n, "audioPlay", n_audio_play);
    reg(scope, n, "audioGain", n_audio_gain);
    reg(scope, n, "audioStop", n_audio_stop);
    reg(scope, n, "random", n_random);
    reg(scope, n, "stats", n_stats);
    reg(scope, n, "writeFile", n_write_file);
    reg(scope, n, "readFile", n_read_file);
    reg(scope, n, "resizeWindow", n_resize_window);
    reg(scope, n, "openPath", n_open_path);
    reg(scope, n, "notices", n_notices);
    reg(scope, n, "showNotices", n_show_notices);
    reg(scope, n, "updateCacheLoad", n_update_cache_load);
    reg(scope, n, "updateCacheSave", n_update_cache_save);
    reg(scope, n, "updateFetch", n_update_fetch);
    reg(scope, n, "updateDownload", n_update_download);
    reg(scope, n, "updateCancel", n_update_cancel);
    reg(scope, n, "updateInstall", n_update_install);
    reg(scope, n, "updateReady", n_update_ready);
    reg(scope, n, "fileFacts", n_file_facts);
    n
}

fn compile_run<'s>(scope: &mut v8::PinScope<'s, '_>, name: &str, source: &str) -> Option<v8::Local<'s, v8::Value>> {
    v8::tc_scope!(let tc, scope);
    let file = v8::String::new(tc, name).unwrap();
    let Some(code) = v8::String::new(tc, source) else {
        log::error(&format!("{name} is too large to load."));
        return None;
    };
    let origin = v8::ScriptOrigin::new(tc, file.into(), 0, 0, false, 0, None, false, false, false, None);
    let out = v8::Script::compile(tc, code, Some(&origin)).and_then(|s| s.run(tc));
    if out.is_none() {
        report(tc);
    }
    out
}

fn call_entry(scope: &mut v8::PinScope, entry: &v8::Global<v8::Function>, kind: u32, n: &[f64], s: Option<(&str, &str)>) -> f64 {
    v8::tc_scope!(let tc, scope);
    let f = v8::Local::new(tc, entry);
    let recv: v8::Local<v8::Value> = v8::undefined(tc).into();
    let mut argv: Vec<v8::Local<v8::Value>> = Vec::with_capacity(9);
    argv.push(v8::Number::new(tc, kind as f64).into());
    for v in n {
        argv.push(v8::Number::new(tc, *v).into());
    }
    if let Some((s, t)) = s {
        while argv.len() < 7 {
            argv.push(v8::Number::new(tc, 0.0).into());
        }
        argv.push(v8::String::new(tc, s).unwrap().into());
        argv.push(v8::String::new(tc, t).unwrap().into());
    }
    match f.call(tc, recv, &argv) {
        Some(v) => v.number_value(tc).unwrap_or(0.0),
        None => {
            report(tc);
            0.0
        }
    }
}

impl Js {
    pub fn new(flags: Option<&str>) -> Js {
        if let Some(f) = flags {
            v8::V8::set_flags_from_string(f);
        }
        let platform = v8::new_default_platform(0, false).make_shared();
        v8::V8::initialize_platform(platform);
        v8::V8::initialize();
        let mut isolate = v8::Isolate::new(v8::CreateParams::default());
        isolate.set_promise_reject_callback(on_reject);
        let context = {
            v8::scope!(let scope, &mut isolate);
            let ctx = v8::Context::new(scope, Default::default());
            v8::Global::new(scope, ctx)
        };
        Js { isolate, context, entry: None }
    }

    /// Runs the shim, which defines the browser globals and hands back the function the host sends events to.
    pub fn install(&mut self, shim: &str, env: &Env) -> bool {
        TEST.store(env.test, Ordering::Relaxed);
        v8::scope!(let hs, &mut self.isolate);
        let ctx = v8::Local::new(hs, &self.context);
        let scope = &mut v8::ContextScope::new(hs, ctx);
        let Some(make) = compile_run(scope, "shim.js", shim).and_then(|v| v8::Local::<v8::Function>::try_from(v).ok()) else {
            log::error("The host's own script (shim.js) could not be started.");
            return false;
        };
        let native = build_native(scope, env);
        let entry = {
            v8::tc_scope!(let tc, scope);
            let recv: v8::Local<v8::Value> = v8::undefined(tc).into();
            let out = make.call(tc, recv, &[native.into()]);
            if out.is_none() {
                report(tc);
            }
            out.and_then(|v| v8::Local::<v8::Function>::try_from(v).ok()).map(|f| v8::Global::new(tc, f))
        };
        report_rejections(scope);
        self.entry = entry;
        self.entry.is_some()
    }

    /// Runs one classic script. Returns false when it threw (the error is logged with its stack).
    pub fn run(&mut self, name: &str, source: &str) -> bool {
        v8::scope!(let hs, &mut self.isolate);
        let ctx = v8::Local::new(hs, &self.context);
        let scope = &mut v8::ContextScope::new(hs, ctx);
        let ok = compile_run(scope, name, source).is_some();
        report_rejections(scope);
        ok
    }

    /// Sends one event into JavaScript. Microtasks run before this returns.
    pub fn event(&mut self, kind: u32, n: &[f64]) -> f64 {
        self.event_with(kind, n, None)
    }

    pub fn event_with(&mut self, kind: u32, n: &[f64], s: Option<(&str, &str)>) -> f64 {
        let Some(entry) = self.entry.as_ref() else { return 0.0 };
        v8::scope!(let hs, &mut self.isolate);
        let ctx = v8::Local::new(hs, &self.context);
        let scope = &mut v8::ContextScope::new(hs, ctx);
        let r = call_entry(scope, entry, kind, n, s);
        // Promise callbacks ran when that call returned, after the shim had already ended its turn. Whatever they
        // drew or scheduled (a timer, an animation frame, a KTest.frames wait) is picked up by an empty second turn.
        if kind != ops::ev::NOP {
            call_entry(scope, entry, ops::ev::NOP, &[], None);
        }
        report_rejections(scope);
        r
    }

    /// Lets V8 run its own queued work (this is what calls FinalizationRegistry callbacks).
    pub fn pump(&mut self) {
        let platform = v8::V8::get_current_platform();
        let mut budget = 32;
        while budget > 0 && v8::Platform::pump_message_loop(&platform, &self.isolate, false) {
            budget -= 1;
        }
    }
}
