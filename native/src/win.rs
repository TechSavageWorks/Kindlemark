//! Small Windows pieces: console attach, clipboard, settings, opening links, and drawing pixels with GDI.

use std::{ffi::c_void, path::Path};

use windows_sys::Win32::{
    Foundation::{GlobalFree, HANDLE, HWND, INVALID_HANDLE_VALUE, RECT},
    Graphics::Gdi::{GetDC, ReleaseDC, StretchDIBits, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, SRCCOPY},
    System::{
        Console::{AttachConsole, GetStdHandle, SetStdHandle, ATTACH_PARENT_PROCESS, STD_ERROR_HANDLE, STD_OUTPUT_HANDLE},
        DataExchange::{CloseClipboard, EmptyClipboard, GetClipboardData, OpenClipboard, SetClipboardData},
        Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE},
    },
    UI::{
        Shell::ShellExecuteW,
        WindowsAndMessaging::{SystemParametersInfoW, SPI_GETCLIENTAREAANIMATION, SPI_GETWORKAREA, SW_SHOWNORMAL},
    },
};

const CF_UNICODETEXT: u32 = 13;

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

/// A program built for the Windows subsystem has no console. When it was started from one (and its
/// output is not already going to a pipe or file), join that console so `console.log` shows there.
pub fn attach_console() {
    unsafe {
        let valid = |h: HANDLE| !h.is_null() && h != INVALID_HANDLE_VALUE;
        let (out, err) = (GetStdHandle(STD_OUTPUT_HANDLE), GetStdHandle(STD_ERROR_HANDLE));
        if valid(out) && valid(err) {
            return;
        }
        if AttachConsole(ATTACH_PARENT_PROCESS) == 0 {
            return;
        }
        use windows_sys::Win32::Storage::FileSystem::{CreateFileW, FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING};
        let con = CreateFileW(wide("CONOUT$").as_ptr(), 0x4000_0000 | 0x8000_0000, FILE_SHARE_READ | FILE_SHARE_WRITE, std::ptr::null(), OPEN_EXISTING, 0, std::ptr::null_mut());
        if valid(con) {
            if !valid(out) {
                SetStdHandle(STD_OUTPUT_HANDLE, con);
            }
            if !valid(err) {
                SetStdHandle(STD_ERROR_HANDLE, con);
            }
        }
    }
}

pub fn clipboard_read() -> Option<String> {
    unsafe {
        if OpenClipboard(std::ptr::null_mut()) == 0 {
            return None;
        }
        let mut out = None;
        let h = GetClipboardData(CF_UNICODETEXT);
        if !h.is_null() {
            let p = GlobalLock(h) as *const u16;
            if !p.is_null() {
                let mut len = 0;
                while *p.add(len) != 0 {
                    len += 1;
                }
                out = Some(String::from_utf16_lossy(std::slice::from_raw_parts(p, len)));
                GlobalUnlock(h);
            }
        }
        CloseClipboard();
        out
    }
}

pub fn clipboard_write(text: &str) -> bool {
    unsafe {
        let w = wide(text);
        if OpenClipboard(std::ptr::null_mut()) == 0 {
            return false;
        }
        EmptyClipboard();
        let h = GlobalAlloc(GMEM_MOVEABLE, w.len() * 2);
        let mut ok = false;
        if !h.is_null() {
            let p = GlobalLock(h) as *mut u16;
            if !p.is_null() {
                std::ptr::copy_nonoverlapping(w.as_ptr(), p, w.len());
                GlobalUnlock(h);
                ok = !SetClipboardData(CF_UNICODETEXT, h).is_null();
            }
            if !ok {
                GlobalFree(h);
            }
        }
        CloseClipboard();
        ok
    }
}

/// Opens an https link in the user's browser. Anything else is refused.
pub fn open_url(url: &str) -> bool {
    if !url.starts_with("https://") || url.chars().any(|c| c.is_control() || c == '"') {
        return false;
    }
    unsafe { ShellExecuteW(std::ptr::null_mut(), wide("open").as_ptr(), wide(url).as_ptr(), std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL) as usize > 32 }
}

/// True when Windows is set to show no animations.
pub fn reduced_motion() -> bool {
    unsafe {
        let mut on: i32 = 1;
        if SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION, 0, &mut on as *mut i32 as *mut c_void, 0) != 0 {
            return on == 0;
        }
        false
    }
}

/// The primary monitor's area without the taskbar, in physical pixels: (left, top, width, height).
pub fn work_area() -> Option<(i32, i32, i32, i32)> {
    unsafe {
        let mut r = RECT { left: 0, top: 0, right: 0, bottom: 0 };
        if SystemParametersInfoW(SPI_GETWORKAREA, 0, &mut r as *mut RECT as *mut c_void, 0) != 0 {
            return Some((r.left, r.top, r.right - r.left, r.bottom - r.top));
        }
        None
    }
}

pub fn user_language() -> String {
    use windows_sys::Win32::Globalization::GetUserDefaultLocaleName;
    let mut buf = [0u16; 85];
    let n = unsafe { GetUserDefaultLocaleName(buf.as_mut_ptr(), buf.len() as i32) };
    if n > 1 { String::from_utf16_lossy(&buf[..n as usize - 1]) } else { "en-US".into() }
}

/// Writes a file so that a crash or power cut leaves either the old or the new content, never half.
pub fn write_atomic(path: &Path, data: &[u8]) -> std::io::Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let tmp = path.with_extension("tmp");
    {
        use std::io::Write;
        let mut f = std::fs::File::create(&tmp)?;
        f.write_all(data)?;
        f.sync_all()?;
    }
    std::fs::rename(&tmp, path)
}

/// Puts BGRA pixels on a window with GDI (used when no graphics card driver is available).
pub fn blit(hwnd: isize, pixels: &[u8], w: i32, h: i32, dst_w: i32, dst_h: i32) {
    unsafe {
        let hwnd = hwnd as HWND;
        let dc = GetDC(hwnd);
        if dc.is_null() {
            return;
        }
        let mut info: BITMAPINFO = std::mem::zeroed();
        info.bmiHeader = BITMAPINFOHEADER { biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32, biWidth: w, biHeight: -h, biPlanes: 1, biBitCount: 32, biCompression: BI_RGB, biSizeImage: 0, biXPelsPerMeter: 0, biYPelsPerMeter: 0, biClrUsed: 0, biClrImportant: 0 };
        StretchDIBits(dc, 0, 0, dst_w, dst_h, 0, 0, w, h, pixels.as_ptr() as *const c_void, &info, DIB_RGB_COLORS, SRCCOPY);
        ReleaseDC(hwnd, dc);
    }
}

pub fn random_bytes(out: &mut [u8]) {
    use std::hash::{BuildHasher, Hasher};
    let mut i = 0;
    while i < out.len() {
        let mut h = std::collections::hash_map::RandomState::new().build_hasher();
        h.write_usize(i);
        let v = h.finish().to_ne_bytes();
        let n = (out.len() - i).min(8);
        out[i..i + n].copy_from_slice(&v[..n]);
        i += n;
    }
}

/// Gives the process its own identity on the taskbar (its own button group, jump list and pinned icon).
pub fn set_app_id(id: &str) {
    unsafe {
        windows_sys::Win32::UI::Shell::SetCurrentProcessExplicitAppUserModelID(wide(id).as_ptr());
    }
}

/// The identity set by `set_app_id`, as Windows reports it.
pub fn app_id() -> String {
    unsafe {
        let mut p: *mut u16 = std::ptr::null_mut();
        if windows_sys::Win32::UI::Shell::GetCurrentProcessExplicitAppUserModelID(&mut p) != 0 || p.is_null() {
            return String::new();
        }
        let mut n = 0;
        while *p.add(n) != 0 {
            n += 1;
        }
        let s = String::from_utf16_lossy(std::slice::from_raw_parts(p, n));
        windows_sys::Win32::System::Com::CoTaskMemFree(p as *const c_void);
        s
    }
}

/// Shows a file selected in its folder, or opens a folder, in File Explorer. Nothing is ever run.
pub fn show_in_explorer(path: &Path) -> bool {
    use std::os::windows::process::CommandExt;
    let Ok(full) = std::path::absolute(path) else { return false };
    let text = full.display().to_string();
    if text.contains('"') || !full.exists() {
        return false;
    }
    let arg = if full.is_dir() { format!("\"{text}\"") } else { format!("/select,\"{text}\"") };
    std::process::Command::new("explorer.exe").raw_arg(arg).spawn().is_ok()
}

/// Opens a text file the app wrote itself in the user's text viewer.
pub fn open_text_file(path: &Path) -> bool {
    use std::os::windows::ffi::OsStrExt;
    if !path.extension().is_some_and(|e| e.eq_ignore_ascii_case("txt")) || !path.is_file() {
        return false;
    }
    let w: Vec<u16> = path.as_os_str().encode_wide().chain(std::iter::once(0)).collect();
    unsafe { ShellExecuteW(std::ptr::null_mut(), wide("open").as_ptr(), w.as_ptr(), std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL) as usize > 32 }
}
