//! In-app updates: asking GitHub for the latest release, downloading and checking the new program file, and
//! swapping it in. Nothing here runs unless the page calls `KHost.update`; nothing is downloaded or installed
//! on the app's own initiative. The page-facing half (caching, single flight, back-off) is in js/shim.js.

use std::{
    ffi::c_void,
    io::{Read, Write},
    path::{Path, PathBuf},
    ptr::{null, null_mut},
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex, OnceLock,
    },
    time::{Duration, Instant},
};

use windows_sys::Win32::{
    Foundation::{CloseHandle, GetLastError, ERROR_INSUFFICIENT_BUFFER},
    Networking::WinHttp::*,
};

use crate::log;

/// The release feed and the only hosts a program file may come from.
pub const FEED: &str = "https://api.github.com/repos/TechSavageWorks/Kindlemark/releases/latest";
const HOSTS: [&str; 3] = ["github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com"];
pub const NEW_NAME: &str = "Kindlemark.new.exe";
pub const OLD_NAME: &str = "Kindlemark.old.exe";

pub struct Config {
    /// Where the latest release is asked for: the GitHub address, or what --update-feed gave.
    pub feed: String,
    /// The feed is a file or http://127.0.0.1 (only possible with --eval): program files may come from there too.
    pub test: bool,
    /// --update-allow-unsigned (test feeds only): the signature check is skipped. Everything else is still checked.
    pub allow_unsigned: bool,
    pub data_dir: PathBuf,
    /// This program's version, or what --version-as gave.
    pub current: String,
    /// The arguments this program was started with, without the update ones, for starting it again.
    pub relaunch: Vec<String>,
    /// Set when this start follows an update: (version before, why it failed if it did).
    pub result: Option<(String, Option<String>)>,
}

pub static CONFIG: OnceLock<Config> = OnceLock::new();

fn config() -> &'static Config {
    CONFIG.get().expect("update::CONFIG is set at start")
}

/// A message from a worker thread to the page: `id` names the call it answers.
/// code 0 = failed (t = why, a = 1 when there is no connection), 1 = done, 2 = progress (a of b bytes), 3 = checking the file.
pub struct Msg {
    pub id: f64,
    pub code: f64,
    pub a: f64,
    pub b: f64,
    pub s: String,
    pub t: String,
}

static QUEUE: Mutex<Vec<Msg>> = Mutex::new(Vec::new());
static WAKE: OnceLock<Box<dyn Fn() + Send + Sync>> = OnceLock::new();
static CANCEL: AtomicBool = AtomicBool::new(false);
static BUSY: AtomicBool = AtomicBool::new(false);

/// The program file that passed every check in this run: (path, SHA-256 in hex, version).
static READY: Mutex<Option<(PathBuf, String, String)>> = Mutex::new(None);

pub fn set_wake(f: Box<dyn Fn() + Send + Sync>) {
    let _ = WAKE.set(f);
}

fn post(id: f64, code: f64, a: f64, b: f64, s: String, t: String) {
    QUEUE.lock().unwrap().push(Msg { id, code, a, b, s, t });
    if let Some(wake) = WAKE.get() {
        wake();
    }
}

pub fn take_messages() -> Vec<Msg> {
    std::mem::take(&mut *QUEUE.lock().unwrap())
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn wide_path(p: &Path) -> Vec<u16> {
    use std::os::windows::ffi::OsStrExt;
    p.as_os_str().encode_wide().chain(std::iter::once(0)).collect()
}

// ---------- SHA-256 ----------

pub fn sha256_hex(mut read: impl Read) -> std::io::Result<String> {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
        0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
        0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
        0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    let mut h: [u32; 8] = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    let block = |h: &mut [u32; 8], b: &[u8]| {
        let mut w = [0u32; 64];
        for (i, c) in b.chunks_exact(4).enumerate() {
            w[i] = u32::from_be_bytes([c[0], c[1], c[2], c[3]]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
        }
        let mut v = *h;
        for i in 0..64 {
            let s1 = v[4].rotate_right(6) ^ v[4].rotate_right(11) ^ v[4].rotate_right(25);
            let ch = (v[4] & v[5]) ^ (!v[4] & v[6]);
            let t1 = v[7].wrapping_add(s1).wrapping_add(ch).wrapping_add(K[i]).wrapping_add(w[i]);
            let s0 = v[0].rotate_right(2) ^ v[0].rotate_right(13) ^ v[0].rotate_right(22);
            let maj = (v[0] & v[1]) ^ (v[0] & v[2]) ^ (v[1] & v[2]);
            let t2 = s0.wrapping_add(maj);
            v = [t1.wrapping_add(t2), v[0], v[1], v[2], v[3].wrapping_add(t1), v[4], v[5], v[6]];
        }
        for i in 0..8 {
            h[i] = h[i].wrapping_add(v[i]);
        }
    };
    let (mut buf, mut fill, mut total) = (vec![0u8; 1 << 16], 0usize, 0u64);
    loop {
        let n = read.read(&mut buf[fill..])?;
        if n == 0 {
            break;
        }
        total += n as u64;
        fill += n;
        let whole = fill / 64 * 64;
        for b in buf[..whole].chunks_exact(64) {
            block(&mut h, b);
        }
        buf.copy_within(whole..fill, 0);
        fill -= whole;
    }
    let mut tail = buf[..fill].to_vec();
    tail.push(0x80);
    while tail.len() % 64 != 56 {
        tail.push(0);
    }
    tail.extend_from_slice(&(total * 8).to_be_bytes());
    for b in tail.chunks_exact(64) {
        block(&mut h, b);
    }
    Ok(h.iter().map(|x| format!("{x:08x}")).collect())
}

fn sha256_file(path: &Path) -> Result<String, String> {
    sha256_hex(std::fs::File::open(path).map_err(|e| format!("{} could not be read: {e}", path.display()))?).map_err(|e| format!("{} could not be read: {e}", path.display()))
}

// ---------- HTTP (WinHTTP: Windows' own TLS and proxy settings) ----------

struct Handle(*mut c_void);
impl Drop for Handle {
    fn drop(&mut self) {
        if !self.0.is_null() {
            unsafe { WinHttpCloseHandle(self.0) };
        }
    }
}

#[derive(Default, Clone)]
struct Reply {
    status: u32,
    etag: String,
    retry_after: String,
    remaining: String,
    reset: String,
    location: String,
}

struct NetError {
    text: String,
    offline: bool,
}

fn net_error(what: &str) -> NetError {
    let code = unsafe { GetLastError() };
    let (why, offline) = match code {
        12007 => ("the server's name could not be found; the computer may be offline", true),
        12029 => ("no connection could be made; the computer may be offline", true),
        12002 => ("the server took too long to answer", true),
        12030 | 12031 => ("the connection was lost", true),
        12175 | 12157 => ("a secure connection could not be made", false),
        12152 => ("the server's answer could not be understood", false),
        _ => ("the request failed", false),
    };
    NetError { text: format!("{what}: {why} (Windows error {code})."), offline }
}

/// Splits "https://host[:port]/path" into (secure, host, port, path).
fn split_url(url: &str) -> Option<(bool, String, u16, String)> {
    let (secure, rest) = if let Some(r) = url.strip_prefix("https://") {
        (true, r)
    } else {
        (false, url.strip_prefix("http://")?)
    };
    let (authority, path) = match rest.find(['/', '?']) {
        Some(i) if rest.as_bytes()[i] == b'/' => (&rest[..i], rest[i..].to_string()),
        Some(i) => (&rest[..i], format!("/{}", &rest[i..])),
        None => (rest, "/".to_string()),
    };
    if authority.is_empty() || authority.contains('@') || url.chars().any(|c| c.is_control() || c == ' ') {
        return None;
    }
    let (host, port) = match authority.rsplit_once(':') {
        Some((h, p)) => (h, p.parse().ok()?),
        None => (authority, if secure { 443 } else { 80 }),
    };
    let path = path.split('#').next().unwrap_or("/").to_string();
    Some((secure, host.to_ascii_lowercase(), port, path))
}

/// One GET, with no redirects followed. `body` gets the reply's headers and each piece of its content.
fn request(url: &str, headers: &str, what: &str, mut body: impl FnMut(&Reply, &[u8]) -> Result<(), String>) -> Result<Reply, NetError> {
    let Some((secure, host, port, path)) = split_url(url) else {
        return Err(NetError { text: format!("{what}: the address {url} is not a web address."), offline: false });
    };
    unsafe {
        let session = Handle(WinHttpOpen(wide("Kindlemark").as_ptr(), WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, null(), null(), 0));
        if session.0.is_null() {
            return Err(net_error(what));
        }
        WinHttpSetTimeouts(session.0, 15_000, 15_000, 30_000, 30_000);
        // TLS 1.2 and 1.3 only (1.2 alone where this Windows does not know 1.3).
        for protocols in [WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_2 | WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_3, WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_2] {
            if WinHttpSetOption(session.0, WINHTTP_OPTION_SECURE_PROTOCOLS, &protocols as *const u32 as *const c_void, 4) != 0 {
                break;
            }
        }
        let conn = Handle(WinHttpConnect(session.0, wide(&host).as_ptr(), port, 0));
        if conn.0.is_null() {
            return Err(net_error(what));
        }
        let req = Handle(WinHttpOpenRequest(conn.0, wide("GET").as_ptr(), wide(&path).as_ptr(), null(), null(), null(), if secure { WINHTTP_FLAG_SECURE } else { 0 }));
        if req.0.is_null() {
            return Err(net_error(what));
        }
        let never: u32 = WINHTTP_OPTION_REDIRECT_POLICY_NEVER;
        WinHttpSetOption(req.0, WINHTTP_OPTION_REDIRECT_POLICY, &never as *const u32 as *const c_void, 4);
        let h = wide(headers);
        let (hp, hl) = if headers.is_empty() { (null(), 0) } else { (h.as_ptr(), u32::MAX) };
        if WinHttpSendRequest(req.0, hp, hl, null(), 0, 0, 0) == 0 || WinHttpReceiveResponse(req.0, null_mut()) == 0 {
            return Err(net_error(what));
        }
        let mut reply = Reply::default();
        let mut size = 4u32;
        WinHttpQueryHeaders(req.0, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, null(), &mut reply.status as *mut u32 as *mut c_void, &mut size, null_mut());
        let header = |name: &str| -> String {
            let name = wide(name);
            let mut size = 0u32;
            WinHttpQueryHeaders(req.0, WINHTTP_QUERY_CUSTOM, name.as_ptr(), null_mut(), &mut size, null_mut());
            if GetLastError() != ERROR_INSUFFICIENT_BUFFER || size == 0 {
                return String::new();
            }
            let mut buf = vec![0u16; size as usize / 2 + 1];
            if WinHttpQueryHeaders(req.0, WINHTTP_QUERY_CUSTOM, name.as_ptr(), buf.as_mut_ptr() as *mut c_void, &mut size, null_mut()) == 0 {
                return String::new();
            }
            String::from_utf16_lossy(&buf[..size as usize / 2])
        };
        reply.etag = header("ETag");
        reply.retry_after = header("Retry-After");
        reply.remaining = header("X-RateLimit-Remaining");
        reply.reset = header("X-RateLimit-Reset");
        reply.location = header("Location");
        let mut buf = vec![0u8; 1 << 16];
        loop {
            let mut n = 0u32;
            if WinHttpReadData(req.0, buf.as_mut_ptr() as *mut c_void, buf.len() as u32, &mut n) == 0 {
                return Err(net_error(what));
            }
            if n == 0 {
                break;
            }
            body(&reply, &buf[..n as usize]).map_err(|text| NetError { text, offline: false })?;
        }
        Ok(reply)
    }
}

fn is_loopback(url: &str) -> bool {
    split_url(url).is_some_and(|(secure, host, _, _)| !secure && host == "127.0.0.1")
}

fn is_file(s: &str) -> bool {
    !s.contains("://")
}

/// Where the next request goes after a redirect.
fn follow(from: &str, location: &str) -> Option<String> {
    if location.starts_with("https://") || location.starts_with("http://") {
        return Some(location.to_string());
    }
    let (secure, host, port, _) = split_url(from)?;
    location.starts_with('/').then(|| format!("{}://{host}:{port}{location}", if secure { "https" } else { "http" }))
}

/// Asks the feed for the latest release. Answers the page with code 1: a = HTTP status, s = body,
/// t = "etag\nretry-after\nremaining\nreset"; or code 0 with the reason.
pub fn fetch_feed(id: f64, etag: String) {
    std::thread::spawn(move || {
        let cfg = config();
        let done = |r: Result<(Reply, Vec<u8>), NetError>| match r {
            Ok((reply, body)) => post(id, 1.0, reply.status as f64, 0.0, String::from_utf8_lossy(&body).into_owned(), [reply.etag, reply.retry_after, reply.remaining, reply.reset].join("\n")),
            Err(e) => post(id, 0.0, e.offline as u32 as f64, 0.0, String::new(), e.text),
        };
        if is_file(&cfg.feed) {
            return done(match std::fs::read(&cfg.feed) {
                Ok(body) => Ok((Reply { status: 200, ..Default::default() }, body)),
                Err(e) => Err(NetError { text: format!("The update feed file {} could not be read: {e}.", cfg.feed), offline: false }),
            });
        }
        let etag: String = etag.chars().filter(|c| !c.is_control()).collect();
        let mut headers = String::from("Accept: application/vnd.github+json\r\nX-GitHub-Api-Version: 2022-11-28\r\n");
        if !etag.is_empty() {
            headers.push_str(&format!("If-None-Match: {etag}\r\n"));
        }
        let (mut url, origin) = (cfg.feed.clone(), split_url(&cfg.feed).map(|u| (u.0, u.1)));
        for _ in 0..4 {
            let mut body = Vec::new();
            let r = request(&url, &headers, "The update check failed", |_, chunk| {
                if body.len() + chunk.len() > (4 << 20) {
                    return Err("The update check failed: the answer is far too large.".into());
                }
                body.extend_from_slice(chunk);
                Ok(())
            });
            match r {
                Ok(reply) if matches!(reply.status, 301 | 302 | 307 | 308) => {
                    // the feed may move (a renamed repository), but only within the same server
                    match follow(&url, &reply.location) {
                        Some(next) if split_url(&next).map(|u| (u.0, u.1)) == origin => url = next,
                        _ => return done(Err(NetError { text: "The update check failed: the server pointed to a different site.".into(), offline: false })),
                    }
                }
                Ok(reply) => return done(Ok((reply, body))),
                Err(e) => return done(Err(e)),
            }
        }
        done(Err(NetError { text: "The update check failed: the server kept pointing somewhere else.".into(), offline: false }))
    });
}

// ---------- download and checks ----------

/// A program file may come from GitHub's three hosts over https, and nowhere else.
/// With a test feed it may also be a local file or come from http://127.0.0.1.
fn allowed(url: &str) -> bool {
    let cfg = config();
    if cfg.test && (is_file(url) || is_loopback(url)) {
        return true;
    }
    split_url(url).is_some_and(|(secure, host, port, _)| secure && port == 443 && HOSTS.contains(&host.as_str()))
}

fn staging_dir() -> PathBuf {
    config().data_dir.join("update")
}

pub fn cancel() {
    CANCEL.store(true, Ordering::SeqCst);
}

/// Downloads the release's program file and checks it. Progress and the outcome are posted to the page.
pub fn download(id: f64, url: String, size: f64, sha256: String, version: String) {
    if BUSY.swap(true, Ordering::SeqCst) {
        return post(id, 0.0, 0.0, 0.0, String::new(), "A download is already running.".into());
    }
    CANCEL.store(false, Ordering::SeqCst);
    std::thread::spawn(move || {
        let size = size as u64;
        let clean: String = version.chars().filter(|c| c.is_ascii_digit() || *c == '.').collect();
        let part = staging_dir().join(format!("Kindlemark-{clean}.exe.part"));
        let outcome = fetch_file(id, &url, size, &part).and_then(|()| {
            post(id, 3.0, size as f64, size as f64, String::new(), String::new());
            verify(&part, size, &sha256, &version)
        });
        let outcome = outcome.and_then(|()| {
            let done = part.with_extension("");
            let _ = std::fs::remove_file(&done);
            std::fs::rename(&part, &done).map_err(|e| format!("The checked file could not be kept: {e}."))?;
            *READY.lock().unwrap() = Some((done, sha256.to_ascii_lowercase(), version.clone()));
            Ok(())
        });
        BUSY.store(false, Ordering::SeqCst);
        match outcome {
            Ok(()) => {
                log::info(&format!("Update {version} downloaded and checked."));
                post(id, 1.0, size as f64, size as f64, String::new(), String::new());
            }
            Err(why) => {
                let _ = std::fs::remove_file(&part);
                log::warn(&format!("Update {version} was not accepted: {why}"));
                post(id, 0.0, if CANCEL.load(Ordering::SeqCst) { 2.0 } else { 0.0 }, 0.0, String::new(), why);
            }
        }
    });
}

fn fetch_file(id: f64, url: &str, size: u64, part: &Path) -> Result<(), String> {
    std::fs::create_dir_all(staging_dir()).map_err(|e| format!("The folder for the download could not be made: {e}."))?;
    let mut last = Instant::now() - Duration::from_secs(1);
    let mut progress = |received: u64, force: bool| {
        if force || last.elapsed() >= Duration::from_millis(100) {
            last = Instant::now();
            post(id, 2.0, received as f64, size as f64, String::new(), String::new());
        }
    };
    let canceled = || "The download was canceled.".to_string();
    let mut url = url.to_string();
    for _ in 0..6 {
        if !allowed(&url) {
            let host = split_url(&url).map_or(url.clone(), |u| u.1);
            return Err(format!("The download was refused: {host} is not a place Kindlemark downloads from."));
        }
        let mut file = std::fs::File::create(part).map_err(|e| format!("The download could not be saved: {e}."))?;
        let mut received = 0u64;
        progress(0, true);
        if is_file(&url) {
            let mut from = std::fs::File::open(&url).map_err(|e| format!("The file {url} could not be read: {e}."))?;
            let mut buf = vec![0u8; 1 << 16];
            loop {
                if CANCEL.load(Ordering::SeqCst) {
                    return Err(canceled());
                }
                let n = from.read(&mut buf).map_err(|e| format!("The file {url} could not be read: {e}."))?;
                if n == 0 {
                    break;
                }
                received += n as u64;
                if received > size {
                    return Err("The download is larger than the release says it should be.".into());
                }
                file.write_all(&buf[..n]).map_err(|e| format!("The download could not be saved: {e}."))?;
                progress(received, false);
            }
            progress(received, true);
            return file.sync_all().map_err(|e| format!("The download could not be saved: {e}."));
        }
        let reply = request(&url, "Accept: application/octet-stream\r\n", "The download failed", |reply, chunk| {
            if reply.status != 200 {
                return Ok(());
            }
            if CANCEL.load(Ordering::SeqCst) {
                return Err(canceled());
            }
            received += chunk.len() as u64;
            if received > size {
                return Err("The download is larger than the release says it should be.".into());
            }
            file.write_all(chunk).map_err(|e| format!("The download could not be saved: {e}."))?;
            progress(received, false);
            Ok(())
        })
        .map_err(|e| e.text)?;
        match reply.status {
            200 => {
                progress(received, true);
                return file.sync_all().map_err(|e| format!("The download could not be saved: {e}."));
            }
            301 | 302 | 303 | 307 | 308 => url = follow(&url, &reply.location).ok_or("The download failed: the server sent it somewhere that is not an address.")?,
            s => return Err(format!("The download failed: the server answered with error {s}.")),
        }
        if CANCEL.load(Ordering::SeqCst) {
            return Err(canceled());
        }
    }
    Err("The download failed: the server kept sending it somewhere else.".into())
}

/// "1.2" and "1.2.0.0" are the same version.
fn version_parts(v: &str) -> Vec<u64> {
    let mut p: Vec<u64> = v.trim().trim_start_matches(['v', 'V']).split('.').map(|x| x.parse().unwrap_or(0)).collect();
    while p.last() == Some(&0) {
        p.pop();
    }
    p
}

/// Every check a downloaded program file must pass before it may be installed.
fn verify(path: &Path, size: u64, sha256: &str, version: &str) -> Result<(), String> {
    let cfg = config();
    let len = std::fs::metadata(path).map_err(|e| format!("The downloaded file could not be read: {e}."))?.len();
    if len != size {
        return Err(format!("The downloaded file is {len} bytes, and the release says {size}."));
    }
    if sha256.len() != 64 || !sha256_file(path)?.eq_ignore_ascii_case(sha256) {
        return Err("The downloaded file does not match the release's SHA-256 checksum.".into());
    }
    pe_x64(path)?;
    let (product, file_version) = file_version(path).ok_or("The downloaded file does not say which program and version it is.")?;
    if product != "Kindlemark" {
        return Err(format!("The downloaded file is not Kindlemark (it says it is \"{product}\")."));
    }
    if version_parts(&file_version) != version_parts(version) {
        return Err(format!("The downloaded file is version {file_version}, and the release says {version}."));
    }
    if cfg.test && cfg.allow_unsigned {
        log::warn("The signature of the downloaded file was not checked (--update-allow-unsigned).");
        return Ok(());
    }
    let signer = signer(path).map_err(|why| format!("The downloaded file's signature is not valid: {why}"))?;
    if let Some(own) = std::env::current_exe().ok().and_then(|me| crate::update::signer(&me).ok()) {
        if own != signer {
            return Err(format!("The downloaded file is signed by someone else ({signer}) than this program ({own})."));
        }
    }
    Ok(())
}

/// A 64-bit Windows program (not a DLL).
fn pe_x64(path: &Path) -> Result<(), String> {
    let bad = || "The downloaded file is not a 64-bit Windows program.".to_string();
    let mut head = vec![0u8; 4096];
    let n = std::fs::File::open(path).and_then(|mut f| f.read(&mut head)).map_err(|_| bad())?;
    let head = &head[..n];
    if head.len() < 0x40 || &head[..2] != b"MZ" {
        return Err(bad());
    }
    let pe = u32::from_le_bytes([head[0x3c], head[0x3d], head[0x3e], head[0x3f]]) as usize;
    if pe + 26 > head.len() || &head[pe..pe + 4] != b"PE\0\0" {
        return Err(bad());
    }
    let machine = u16::from_le_bytes([head[pe + 4], head[pe + 5]]);
    let characteristics = u16::from_le_bytes([head[pe + 22], head[pe + 23]]);
    let magic = u16::from_le_bytes([head[pe + 24], head[pe + 25]]);
    // AMD64, executable image, not a DLL, PE32+
    if machine != 0x8664 || characteristics & 0x0002 == 0 || characteristics & 0x2000 != 0 || magic != 0x20b {
        return Err(bad());
    }
    Ok(())
}

/// A program file's ProductName and product version ("1.2.0"), from its version resource.
pub fn file_version(path: &Path) -> Option<(String, String)> {
    use windows_sys::Win32::Storage::FileSystem::{GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW, VS_FIXEDFILEINFO};
    unsafe {
        let w = wide_path(path);
        let mut handle = 0u32;
        let size = GetFileVersionInfoSizeW(w.as_ptr(), &mut handle);
        if size == 0 {
            return None;
        }
        let mut buf = vec![0u8; size as usize];
        if GetFileVersionInfoW(w.as_ptr(), 0, size, buf.as_mut_ptr() as *mut c_void) == 0 {
            return None;
        }
        let (mut p, mut len): (*mut c_void, u32) = (null_mut(), 0);
        if VerQueryValueW(buf.as_ptr() as *const c_void, wide("\\").as_ptr(), &mut p, &mut len) == 0 || p.is_null() || (len as usize) < std::mem::size_of::<VS_FIXEDFILEINFO>() {
            return None;
        }
        let f = &*(p as *const VS_FIXEDFILEINFO);
        let mut parts = vec![f.dwProductVersionMS >> 16, f.dwProductVersionMS & 0xffff, f.dwProductVersionLS >> 16, f.dwProductVersionLS & 0xffff];
        if parts[3] == 0 {
            parts.pop();
        }
        let version = parts.iter().map(|x| x.to_string()).collect::<Vec<_>>().join(".");
        if VerQueryValueW(buf.as_ptr() as *const c_void, wide("\\VarFileInfo\\Translation").as_ptr(), &mut p, &mut len) == 0 || p.is_null() || len < 4 {
            return None;
        }
        let t = std::slice::from_raw_parts(p as *const u16, 2);
        let key = format!("\\StringFileInfo\\{:04x}{:04x}\\ProductName", t[0], t[1]);
        if VerQueryValueW(buf.as_ptr() as *const c_void, wide(&key).as_ptr(), &mut p, &mut len) == 0 || p.is_null() {
            return None;
        }
        let name = std::slice::from_raw_parts(p as *const u16, len as usize);
        let name = String::from_utf16_lossy(name).trim_end_matches('\0').to_string();
        Some((name, version))
    }
}

/// Checks a file's Authenticode signature with Windows (WinVerifyTrust) and gives the signer's subject.
pub fn signer(path: &Path) -> Result<String, String> {
    match signer_with(path, true) {
        // The certificate authority's revocation list could not be reached: the signature itself is still checked.
        Err((0x80092012 | 0x80092013, _)) => {
            log::warn("The list of withdrawn certificates could not be reached; the signature was checked without it.");
            signer_with(path, false).map_err(|e| e.1)
        }
        other => other.map_err(|e| e.1),
    }
}

fn signer_with(path: &Path, revocation: bool) -> Result<String, (u32, String)> {
    use windows_sys::Win32::Security::{
        Cryptography::{CertGetNameStringW, CERT_NAME_RDN_TYPE, CERT_X500_NAME_STR},
        WinTrust::*,
    };
    unsafe {
        let w = wide_path(path);
        let mut file: WINTRUST_FILE_INFO = std::mem::zeroed();
        file.cbStruct = std::mem::size_of::<WINTRUST_FILE_INFO>() as u32;
        file.pcwszFilePath = w.as_ptr();
        let mut data: WINTRUST_DATA = std::mem::zeroed();
        data.cbStruct = std::mem::size_of::<WINTRUST_DATA>() as u32;
        data.dwUIChoice = WTD_UI_NONE;
        data.fdwRevocationChecks = if revocation { WTD_REVOKE_WHOLECHAIN } else { WTD_REVOKE_NONE };
        data.dwUnionChoice = WTD_CHOICE_FILE;
        data.Anonymous.pFile = &mut file;
        data.dwStateAction = WTD_STATEACTION_VERIFY;
        data.dwProvFlags = if revocation { WTD_REVOCATION_CHECK_CHAIN_EXCLUDE_ROOT } else { WTD_REVOCATION_CHECK_NONE };
        let mut action = WINTRUST_ACTION_GENERIC_VERIFY_V2;
        let status = WinVerifyTrust(null_mut(), &mut action, &mut data as *mut WINTRUST_DATA as *mut c_void);
        let mut subject = String::new();
        if status == 0 {
            let prov = WTHelperProvDataFromStateData(data.hWVTStateData);
            let sgnr = if prov.is_null() { null_mut() } else { WTHelperGetProvSignerFromChain(prov, 0, 0, 0) };
            let cert = if sgnr.is_null() { null_mut() } else { WTHelperGetProvCertFromChain(sgnr, 0) };
            if !cert.is_null() && !(*cert).pCert.is_null() {
                let kind: u32 = CERT_X500_NAME_STR;
                let n = CertGetNameStringW((*cert).pCert, CERT_NAME_RDN_TYPE, 0, &kind as *const u32 as *const c_void, null_mut(), 0);
                let mut buf = vec![0u16; n as usize];
                CertGetNameStringW((*cert).pCert, CERT_NAME_RDN_TYPE, 0, &kind as *const u32 as *const c_void, buf.as_mut_ptr(), n);
                subject = String::from_utf16_lossy(&buf).trim_end_matches('\0').to_string();
            }
        }
        data.dwStateAction = WTD_STATEACTION_CLOSE;
        WinVerifyTrust(null_mut(), &mut action, &mut data as *mut WINTRUST_DATA as *mut c_void);
        let status = status as u32;
        let why = match status {
            0 if !subject.is_empty() => return Ok(subject),
            0 => "Windows could not read who signed it.".to_string(),
            0x800B0100 => "it is not signed.".into(),
            0x80096010 => "the file was changed after it was signed.".into(),
            0x800B0109 | 0x800B010A => "Windows does not trust the certificate it was signed with.".into(),
            0x800B0101 => "the certificate it was signed with has expired.".into(),
            0x800B010C | 0x80092010 => "the certificate it was signed with was withdrawn.".into(),
            s => format!("Windows refused it (code {s:#010x})."),
        };
        Err((status, why))
    }
}

// ---------- install: hand over to the new program file ----------

fn exe_dir() -> Result<(PathBuf, PathBuf), String> {
    let me = std::env::current_exe().map_err(|e| format!("Kindlemark could not find its own program file: {e}."))?;
    let dir = me.parent().ok_or("Kindlemark could not find its own folder.")?.to_path_buf();
    Ok((me, dir))
}

/// Copies the checked file next to this program as Kindlemark.new.exe and starts it to do the swap.
/// On success the caller closes the app. Called on the main thread; takes well under a second.
pub fn install() -> Result<(), String> {
    let Some((file, sha, version)) = READY.lock().unwrap().clone() else {
        return Err("There is no downloaded update ready to install.".into());
    };
    if !sha256_file(&file)?.eq_ignore_ascii_case(&sha) {
        let _ = std::fs::remove_file(&file);
        *READY.lock().unwrap() = None;
        return Err("The downloaded update changed after it was checked, so it was thrown away. Download it again.".into());
    }
    let (me, dir) = exe_dir()?;
    if is_update_name(&me) {
        return Err(format!("Kindlemark is running from {}, a copy that updates keep for themselves. Start Kindlemark.exe and update from there.", me.file_name().unwrap_or_default().to_string_lossy()));
    }
    let staged = dir.join(NEW_NAME);
    let _ = std::fs::remove_file(&staged);
    std::fs::copy(&file, &staged).map_err(|e| format!("Kindlemark cannot write to its own folder ({}): {e}. Move Kindlemark.exe to a folder you can write to, or download the new version by hand.", dir.display()))?;
    if !sha256_file(&staged).is_ok_and(|s| s.eq_ignore_ascii_case(&sha)) {
        let _ = std::fs::remove_file(&staged);
        return Err("The update could not be copied next to Kindlemark intact.".into());
    }
    let mut cmd = std::process::Command::new(&staged);
    cmd.arg("--apply-update").arg(std::process::id().to_string()).arg(&me);
    if !config().relaunch.is_empty() {
        cmd.arg("--").args(&config().relaunch);
    }
    match cmd.spawn() {
        Ok(_) => {
            log::info(&format!("Installing update {version}: {} was started to swap the program file.", staged.display()));
            Ok(())
        }
        Err(e) => {
            let _ = std::fs::remove_file(&staged);
            Err(format!("The update could not be started: {e}."))
        }
    }
}

/// The two file names an update uses next to the program: neither may be the program that is being updated.
fn is_update_name(path: &Path) -> bool {
    path.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.eq_ignore_ascii_case(NEW_NAME) || n.eq_ignore_ascii_case(OLD_NAME))
}

fn retry<T>(mut op: impl FnMut() -> std::io::Result<T>) -> std::io::Result<T> {
    let mut last = None;
    for _ in 0..25 {
        match op() {
            Ok(v) => return Ok(v),
            Err(e) => last = Some(e),
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    Err(last.unwrap())
}

fn wait_for_exit(pid: u32) -> bool {
    use windows_sys::Win32::System::Threading::{OpenProcess, WaitForSingleObject};
    const SYNCHRONIZE: u32 = 0x0010_0000;
    unsafe {
        let h = OpenProcess(SYNCHRONIZE, 0, pid);
        if h.is_null() {
            return true; // already gone
        }
        let r = WaitForSingleObject(h, 60_000);
        CloseHandle(h);
        r == 0
    }
}

/// `--apply-update <pid> <target>`: this program file (Kindlemark.new.exe) takes the place of `target`.
/// Runs with no window. `relaunch` are the arguments to start the app with afterwards.
pub fn apply(pid: u32, target: &Path, relaunch: &[String]) -> i32 {
    let start = |extra: &[&str]| std::process::Command::new(target).args(extra).args(relaunch).spawn();
    let (me, dir) = match exe_dir() {
        Ok(v) => v,
        Err(e) => {
            log::error(&e);
            return 1;
        }
    };
    if target.parent() != Some(dir.as_path()) || me == target || is_update_name(target) || !target.extension().is_some_and(|e| e.eq_ignore_ascii_case("exe")) {
        log::error(&format!("Refused to update {}: it is not a program file next to {}.", target.display(), me.display()));
        return 1;
    }
    let backup = dir.join(OLD_NAME);
    let from = file_version(target).map_or_else(|| "an earlier version".to_string(), |v| v.1);
    log::info(&format!("Updating {} from {from} to {}.", target.display(), env!("CARGO_PKG_VERSION")));
    let fail = |why: String, restore: bool| -> i32 {
        log::error(&format!("The update failed: {why}"));
        if restore && backup.exists() {
            // put the old program file back where it was
            let _ = retry(|| {
                if target.exists() && std::fs::rename(target, dir.join("Kindlemark.failed.exe")).is_err() {
                    std::fs::remove_file(target)?;
                }
                std::fs::rename(&backup, target)
            });
        }
        if let Err(e) = start(&["--update-failed", &why]) {
            log::error(&format!("Kindlemark could not be started again: {e}"));
        }
        1
    };
    if !wait_for_exit(pid) {
        return fail("Kindlemark did not close, so its program file could not be replaced.".into(), false);
    }
    // exactly one backup is kept: the version that was just running
    if backup.exists() {
        if let Err(e) = retry(|| std::fs::remove_file(&backup)) {
            return fail(format!("The older backup {} could not be removed: {e}.", backup.display()), false);
        }
    }
    if let Err(e) = retry(|| std::fs::rename(target, &backup)) {
        return fail(format!("The old program file could not be moved aside: {e}."), false);
    }
    // For tests of the way back: behave as if the new file could not be put in place.
    if std::env::var_os("KINDLEMARK_TEST_UPDATE_FAILS").is_some() {
        return fail("The new program file could not be put in place (a test asked for this failure).".into(), true);
    }
    // A running program file can be renamed. Where that is not possible, copy it.
    if std::fs::rename(&me, target).is_err() {
        if let Err(e) = std::fs::copy(&me, target) {
            return fail(format!("The new program file could not be put in place: {e}."), true);
        }
    }
    match start(&["--updated-from", &from]) {
        Ok(_) => {
            log::info("The update is in place and Kindlemark was started again.");
            0
        }
        Err(e) => {
            // the new file is in place but does not start: step back to the old one
            if std::fs::rename(target, &me).is_err() {
                let _ = std::fs::remove_file(target);
            }
            fail(format!("The new version could not be started: {e}."), true)
        }
    }
}

/// Ten seconds into a healthy run: removes what an update left behind. The one backup (Kindlemark.old.exe) stays.
pub fn tidy() {
    if BUSY.load(Ordering::SeqCst) || READY.lock().unwrap().is_some() {
        return;
    }
    std::thread::spawn(|| {
        if let Ok((me, dir)) = exe_dir() {
            for name in [NEW_NAME, "Kindlemark.failed.exe"] {
                let p = dir.join(name);
                if p != me && p.exists() {
                    match std::fs::remove_file(&p) {
                        Ok(()) => log::info(&format!("Removed {} left by an update.", p.display())),
                        Err(e) => log::warn(&format!("{} could not be removed: {e}", p.display())),
                    }
                }
            }
        }
        if let Ok(list) = std::fs::read_dir(staging_dir()) {
            for entry in list.flatten() {
                let p = entry.path();
                let name = entry.file_name().to_string_lossy().to_string();
                if name.starts_with("Kindlemark-") && (name.ends_with(".exe") || name.ends_with(".part")) && !BUSY.load(Ordering::SeqCst) && READY.lock().unwrap().is_none() {
                    let _ = std::fs::remove_file(&p);
                }
            }
        }
    });
}

pub fn ready() -> bool {
    READY.lock().unwrap().is_some()
}
