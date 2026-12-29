//! The window shown when Kindlemark cannot start at all (no way to draw, or the game's scripts fail before the
//! first frame). It needs nothing that might be the thing that failed: a plain Win32 window, drawn by Skia on
//! the processor in the game's dark paper color, with the message, the log's path, and Copy and Close buttons.
//! No system message box is used anywhere in the app.

use std::{ffi::c_void, ptr::null_mut, sync::Mutex};

use skia_safe::{surfaces, AlphaType, Color, ColorType, Font, FontMgr, ImageInfo, Paint, PaintStyle, RRect, Rect, Surface};
use windows_sys::Win32::{
    Foundation::{HWND, LPARAM, LRESULT, RECT, WPARAM},
    Graphics::Gdi::{BeginPaint, EndPaint, InvalidateRect, StretchDIBits, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, PAINTSTRUCT, SRCCOPY},
    System::LibraryLoader::GetModuleHandleW,
    UI::{
        HiDpi::GetDpiForSystem,
        WindowsAndMessaging::*,
    },
};

const W: f32 = 640.0;
const H: f32 = 360.0;
const PAPER: Color = Color::from_rgb(0x2b, 0x26, 0x46);

struct State {
    title: String,
    message: String,
    log: String,
    scale: f32,
    copied: bool,
    hover: i32,
}

static STATE: Mutex<Option<State>> = Mutex::new(None);

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

/// The two buttons, in unscaled units: Copy, Close.
fn buttons() -> [Rect; 2] {
    [Rect::from_xywh(W - 28.0 - 110.0 - 12.0 - 150.0, H - 28.0 - 40.0, 150.0, 40.0), Rect::from_xywh(W - 28.0 - 110.0, H - 28.0 - 40.0, 110.0, 40.0)]
}

fn wrap(text: &str, font: &Font, width: f32) -> Vec<String> {
    let mut lines = Vec::new();
    for para in text.lines() {
        let mut line = String::new();
        for word in para.split_whitespace() {
            // a long path with no spaces is broken where it has to be
            let mut word = word.to_string();
            loop {
                let candidate = if line.is_empty() { word.clone() } else { format!("{line} {word}") };
                if font.measure_str(&candidate, None).0 <= width {
                    line = candidate;
                    break;
                }
                if !line.is_empty() {
                    lines.push(std::mem::take(&mut line));
                    continue;
                }
                let mut cut = word.chars().count();
                while cut > 1 && font.measure_str(word.chars().take(cut).collect::<String>(), None).0 > width {
                    cut -= 1;
                }
                lines.push(word.chars().take(cut).collect());
                word = word.chars().skip(cut).collect();
                if word.is_empty() {
                    break;
                }
            }
        }
        lines.push(line);
    }
    lines
}

fn draw(st: &State) -> Option<Surface> {
    let s = st.scale;
    let info = ImageInfo::new(((W * s).round() as i32, (H * s).round() as i32), ColorType::BGRA8888, AlphaType::Premul, None);
    let mut surface = surfaces::raster(&info, None, None)?;
    let c = surface.canvas();
    c.scale((s, s));
    c.clear(PAPER);
    let mgr = FontMgr::new();
    let face = |data: &'static [u8]| mgr.new_from_data(skia_safe::Data::new_copy(data), None);
    let (regular, bold) = (face(crate::text::ALEGREYA_400)?, face(crate::text::ALEGREYA_700)?);
    let font = |tf: &skia_safe::Typeface, size: f32| {
        let mut f = Font::from_typeface(tf.clone(), size);
        f.set_subpixel(true);
        f.set_edging(skia_safe::font::Edging::AntiAlias);
        f
    };
    let mut ink = Paint::default();
    ink.set_anti_alias(true);
    ink.set_color(Color::from_rgb(0xf3, 0xec, 0xdc));
    let mut soft = ink.clone();
    soft.set_color(Color::from_rgb(0xb9, 0xb0, 0xd6));
    // a strip of lighter paper down the left edge, like the game's sheets
    let mut edge = Paint::default();
    edge.set_color(Color::from_rgb(0x8f, 0x7f, 0xd0));
    c.draw_rect(Rect::from_xywh(0.0, 0.0, 6.0, H), &edge);
    c.draw_str(&st.title, (28.0, 54.0), &font(&bold, 26.0), &ink);
    let body = font(&regular, 17.0);
    let mut y = 90.0;
    for line in wrap(&st.message, &body, W - 56.0).into_iter().take(6) {
        c.draw_str(&line, (28.0, y), &body, &ink);
        y += 24.0;
    }
    let small = font(&regular, 14.5);
    y += 10.0;
    c.draw_str("The log has the details:", (28.0, y), &small, &soft);
    y += 21.0;
    for line in wrap(&st.log, &small, W - 56.0).into_iter().take(3) {
        c.draw_str(&line, (28.0, y), &small, &soft);
        y += 20.0;
    }
    let labels = [if st.copied { "Copied" } else { "Copy the details" }, "Close"];
    for (i, (r, label)) in buttons().iter().zip(labels).enumerate() {
        let mut fill = Paint::default();
        fill.set_anti_alias(true);
        fill.set_color(match (i, st.hover == i as i32) {
            (1, false) => Color::from_rgb(0xf0, 0x8a, 0x6c),
            (1, true) => Color::from_rgb(0xf7, 0x9c, 0x80),
            (_, false) => Color::from_rgb(0x43, 0x3b, 0x6b),
            (_, true) => Color::from_rgb(0x51, 0x48, 0x80),
        });
        c.draw_rrect(RRect::new_rect_xy(*r, 5.0, 5.0), &fill);
        let mut line = Paint::default();
        line.set_anti_alias(true);
        line.set_style(PaintStyle::Stroke);
        line.set_stroke_width(1.5);
        line.set_color(if i == 1 { Color::from_rgb(0x8a, 0x3a, 0x2a) } else { Color::from_rgb(0x8f, 0x7f, 0xd0) });
        c.draw_rrect(RRect::new_rect_xy(r.with_inset((3.0, 3.0)), 3.0, 3.0), &line);
        let f = font(&bold, 16.0);
        let w = f.measure_str(label, None).0;
        let mut text = ink.clone();
        if i == 1 {
            text.set_color(Color::from_rgb(0x2b, 0x1a, 0x1a));
        }
        c.draw_str(label, (r.center_x() - w / 2.0, r.center_y() + 5.5), &f, &text);
    }
    Some(surface)
}

fn details(st: &State) -> String {
    format!("{} (version {}).\r\n{}\r\nLog: {}\r\n", st.title, env!("CARGO_PKG_VERSION"), st.message.replace('\n', "\r\n"), st.log)
}

unsafe extern "system" fn proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    let hit = |lp: LPARAM| -> i32 {
        let guard = STATE.lock().unwrap();
        let Some(st) = guard.as_ref() else { return -1 };
        let (x, y) = ((lp & 0xffff) as i16 as f32 / st.scale, ((lp >> 16) & 0xffff) as i16 as f32 / st.scale);
        buttons().iter().position(|r| x >= r.left && x < r.right && y >= r.top && y < r.bottom).map_or(-1, |i| i as i32)
    };
    let copy = || {
        let text = STATE.lock().unwrap().as_mut().map(|st| {
            st.copied = true;
            details(st)
        });
        if let Some(t) = text {
            crate::win::clipboard_write(&t);
        }
        InvalidateRect(hwnd, std::ptr::null(), 0);
    };
    match msg {
        WM_PAINT => {
            let mut ps: PAINTSTRUCT = std::mem::zeroed();
            let dc = BeginPaint(hwnd, &mut ps);
            let surface = STATE.lock().unwrap().as_ref().and_then(draw);
            if let Some(mut surface) = surface {
                let (w, h) = (surface.width(), surface.height());
                if let Some(pm) = surface.peek_pixels() {
                    if let Some(bytes) = pm.bytes() {
                        let mut info: BITMAPINFO = std::mem::zeroed();
                        info.bmiHeader = BITMAPINFOHEADER { biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32, biWidth: w, biHeight: -h, biPlanes: 1, biBitCount: 32, biCompression: BI_RGB, biSizeImage: 0, biXPelsPerMeter: 0, biYPelsPerMeter: 0, biClrUsed: 0, biClrImportant: 0 };
                        let mut rc: RECT = std::mem::zeroed();
                        GetClientRect(hwnd, &mut rc);
                        StretchDIBits(dc, 0, 0, rc.right, rc.bottom, 0, 0, w, h, bytes.as_ptr() as *const c_void, &info, DIB_RGB_COLORS, SRCCOPY);
                    }
                }
            }
            EndPaint(hwnd, &ps);
            0
        }
        WM_ERASEBKGND => 1,
        WM_MOUSEMOVE => {
            let h = hit(lp);
            let changed = STATE.lock().unwrap().as_mut().is_some_and(|st| std::mem::replace(&mut st.hover, h) != h);
            if changed {
                InvalidateRect(hwnd, std::ptr::null(), 0);
            }
            0
        }
        WM_LBUTTONUP => {
            match hit(lp) {
                0 => copy(),
                1 => {
                    DestroyWindow(hwnd);
                }
                _ => {}
            }
            0
        }
        // Enter and Escape close; Ctrl+C copies
        WM_KEYDOWN if wp == 0x0D || wp == 0x1B => {
            DestroyWindow(hwnd);
            0
        }
        WM_CHAR if wp == 3 => {
            copy();
            0
        }
        WM_DESTROY => {
            PostQuitMessage(0);
            0
        }
        _ => DefWindowProcW(hwnd, msg, wp, lp),
    }
}

/// Shows the window and returns when it is closed. With KINDLEMARK_ERROR_SHOT set to a file name, it saves
/// the window's picture there as a PNG instead and returns at once (for tests).
pub fn show(message: &str, log: &str) {
    show_titled("Kindlemark could not start", message, log)
}

pub fn show_titled(title: &str, message: &str, log: &str) {
    let scale = unsafe { GetDpiForSystem() } as f32 / 96.0;
    let state = State { title: title.to_string(), message: message.trim().to_string(), log: log.to_string(), scale: scale.clamp(1.0, 4.0), copied: false, hover: -1 };
    if let Some(path) = std::env::var_os("KINDLEMARK_ERROR_SHOT") {
        if let Some(mut s) = draw(&state) {
            if let Some(png) = s.image_snapshot().encode(None, skia_safe::EncodedImageFormat::PNG, None) {
                let _ = std::fs::write(path, png.as_bytes());
            }
        }
        return;
    }
    let (w, h) = ((W * state.scale).round() as i32, (H * state.scale).round() as i32);
    *STATE.lock().unwrap() = Some(state);
    unsafe {
        let instance = GetModuleHandleW(std::ptr::null());
        let class = wide("KindlemarkCouldNotStart");
        let mut wc: WNDCLASSW = std::mem::zeroed();
        wc.lpfnWndProc = Some(proc);
        wc.hInstance = instance;
        wc.lpszClassName = class.as_ptr();
        wc.hCursor = LoadCursorW(null_mut(), IDC_ARROW);
        wc.hIcon = LoadIconW(instance, 1 as *const u16);
        RegisterClassW(&wc);
        let style = WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU;
        let mut rc = RECT { left: 0, top: 0, right: w, bottom: h };
        AdjustWindowRectEx(&mut rc, style, 0, 0);
        let (ow, oh) = (rc.right - rc.left, rc.bottom - rc.top);
        let (ax, ay, aw, ah) = crate::win::work_area().unwrap_or((0, 0, 1280, 720));
        let hwnd = CreateWindowExW(0, class.as_ptr(), wide("Kindlemark").as_ptr(), style, ax + (aw - ow) / 2, ay + (ah - oh) / 2, ow, oh, null_mut(), null_mut(), instance, std::ptr::null());
        if hwnd.is_null() {
            return;
        }
        // a quit message left over from the app's own window must not close this one at once
        let mut msg: MSG = std::mem::zeroed();
        while PeekMessageW(&mut msg, null_mut(), WM_QUIT, WM_QUIT, PM_REMOVE) != 0 {}
        ShowWindow(hwnd, SW_SHOWNORMAL);
        SetForegroundWindow(hwnd);
        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }
    *STATE.lock().unwrap() = None;
}
