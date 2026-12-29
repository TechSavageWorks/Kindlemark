//! Output: stdout and stderr when there is a console or a pipe, and a log file in the data folder.

use std::{
    fs::File,
    io::Write,
    sync::Mutex,
    time::Instant,
};

static FILE: Mutex<Option<File>> = Mutex::new(None);
static START: Mutex<Option<Instant>> = Mutex::new(None);
static LAST_ERROR: Mutex<String> = Mutex::new(String::new());

/// The most recent error that was logged (for the window that reports a failed start).
pub fn last_error() -> String {
    LAST_ERROR.lock().map(|s| s.clone()).unwrap_or_default()
}

pub fn open(path: &std::path::Path) {
    *START.lock().unwrap() = Some(Instant::now());
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    match File::create(path) {
        Ok(f) => *FILE.lock().unwrap() = Some(f),
        Err(e) => line(2, &format!("The log file {} could not be opened: {e}", path.display())),
    }
}

/// level: 0 debug, 1 info, 2 warning, 3 error.
pub fn line(level: u32, text: &str) {
    if level >= 3 {
        if let Ok(mut last) = LAST_ERROR.lock() {
            *last = text.to_string();
        }
    }
    if level >= 2 {
        let mut err = std::io::stderr().lock();
        let _ = writeln!(err, "{text}");
        let _ = err.flush();
    } else {
        let mut out = std::io::stdout().lock();
        let _ = writeln!(out, "{text}");
        let _ = out.flush();
    }
    if let Ok(mut f) = FILE.lock() {
        if let Some(f) = f.as_mut() {
            let t = START.lock().ok().and_then(|s| *s).map(|s| s.elapsed().as_secs_f64()).unwrap_or(0.0);
            let tag = ["debug", "info", "warn", "error"][level.min(3) as usize];
            let _ = writeln!(f, "[{t:9.3}] {tag:5} {text}");
            let _ = f.flush();
        }
    }
}

pub fn info(text: &str) {
    line(1, text);
}

pub fn warn(text: &str) {
    line(2, text);
}

pub fn error(text: &str) {
    line(3, text);
}
