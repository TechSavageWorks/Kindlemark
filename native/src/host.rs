//! The host state the native functions work on: the window, the graphics context, every canvas, sound,
//! and what the JS side last said about its timers and frames.

use std::{
    cell::RefCell,
    ffi::CString,
    num::NonZeroU32,
    path::PathBuf,
    sync::Arc,
    time::Instant,
};

use glutin::{
    config::{ConfigTemplateBuilder, GlConfig},
    context::{ContextAttributesBuilder, NotCurrentGlContext, PossiblyCurrentContext},
    display::{GetGlDisplay, GlDisplay},
    surface::{GlSurface, Surface as GlutinSurface, SurfaceAttributesBuilder, SwapInterval, WindowSurface},
};
use glutin_winit::DisplayBuilder;
use raw_window_handle::{HasWindowHandle, RawWindowHandle};
use skia_safe::{
    gpu::{self, backend_render_targets, gl::FramebufferInfo, SurfaceOrigin},
    BlendMode, Color, ColorType, FilterMode, MipmapMode, Paint, Rect, SamplingOptions, Surface,
};
use winit::{
    event_loop::ActiveEventLoop,
    window::{Window, WindowAttributes},
};

use crate::{audio::Audio, canvas::Gfx, log, win};

#[derive(Default, Clone)]
pub struct Args {
    pub dev: Option<PathBuf>,
    pub pre: Vec<PathBuf>,
    pub evals: Vec<PathBuf>,
    pub size: Option<(u32, u32)>,
    pub scale: Option<f64>,
    pub hidden: bool,
    pub data: Option<PathBuf>,
    pub log: Option<PathBuf>,
    pub raster: bool,
    pub fast: bool,
    pub calm: bool,
    pub profile: bool,
    pub no_msaa: bool,
    pub sound: bool,
    pub no_vsync: bool,
    pub sync_gpu: bool,
    pub timeout: Option<f64>,
    pub js_flags: Option<String>,
    pub extra: Vec<String>,
    /// --update-feed: where the latest release is asked for instead of GitHub (tests).
    pub update_feed: Option<String>,
    /// --version-as: the version this program says it is (tests).
    pub version_as: Option<String>,
    /// --update-allow-unsigned: with a test feed, accept a program file without a signature (tests).
    pub allow_unsigned: bool,
    /// --apply-update <pid> <target>: this is Kindlemark.new.exe taking the place of <target>.
    pub apply_update: Option<(u32, PathBuf)>,
    /// --updated-from <version>: this start follows an update from that version.
    pub updated_from: Option<String>,
    /// --update-failed <reason>: this start follows an update that could not be installed.
    pub update_failed: Option<String>,
    /// Every argument as given, without the two that report an update's outcome.
    pub relaunch: Vec<String>,
}

pub struct Gl {
    surface: Surface,
    gl_surface: GlutinSurface<WindowSurface>,
    gl_context: PossiblyCurrentContext,
    fb_info: FramebufferInfo,
    samples: usize,
    stencil: usize,
}

#[derive(Default, Clone, Copy)]
pub struct FrameStats {
    pub frames: u64,
    pub presented: u64,
    /// Milliseconds of work per frame (callbacks, drawing, sending to the graphics card), without the wait for the display.
    pub work_sum: f64,
    pub work_max: f64,
    pub present_sum: f64,
    /// Milliseconds spent handing the frame's drawing to the graphics card.
    pub gpu_sum: f64,
}

pub struct Host {
    // Field order is drop order: canvases and the Skia context go before the GL context, and that before the window.
    pub gfx: Gfx,
    pub gl: Option<Gl>,
    pub window: Arc<Window>,
    pub args: Args,
    pub next_timer: f64,
    cleaned: Instant,
    pub silent_voice: u32,
    pub raf_pending: bool,
    pub exit: Option<i32>,
    pub data_dir: PathBuf,
    pub audio: Option<Audio>,
    audio_tried: bool,
    /// devicePixelRatio in effect.
    pub scale: f64,
    /// Client size in physical pixels.
    pub phys: (u32, u32),
    pub stats: FrameStats,
    pub resize_request: Option<(u32, u32)>,
}

thread_local! {
    pub static HOST: RefCell<Option<Host>> = const { RefCell::new(None) };
}

static START: std::sync::OnceLock<Instant> = std::sync::OnceLock::new();

/// Milliseconds since the program started: what `performance.now()` and frame timestamps report.
pub fn now_ms() -> f64 {
    START.get_or_init(Instant::now).elapsed().as_secs_f64() * 1000.0
}

pub fn with<R>(f: impl FnOnce(&mut Host) -> R) -> Option<R> {
    HOST.with(|h| h.borrow_mut().as_mut().map(f))
}

fn hwnd_of(window: &Window) -> isize {
    match window.window_handle().map(|h| h.as_raw()) {
        Ok(RawWindowHandle::Win32(h)) => h.hwnd.get(),
        _ => 0,
    }
}

fn backbuffer(gr: &mut gpu::DirectContext, size: (u32, u32), fb_info: FramebufferInfo, samples: usize, stencil: usize) -> Option<Surface> {
    let target = backend_render_targets::make_gl((size.0.max(1) as i32, size.1.max(1) as i32), samples, stencil, fb_info);
    gpu::surfaces::wrap_backend_render_target(gr, &target, SurfaceOrigin::BottomLeft, ColorType::RGBA8888, None, None)
}

/// Makes the window, and with it an OpenGL context for Skia when the machine has one.
fn create(el: &ActiveEventLoop, attrs: WindowAttributes, args: &Args) -> Result<(Window, Option<(Gl, gpu::DirectContext)>), String> {
    if !args.raster {
        match create_gl(el, attrs.clone(), args) {
            Ok((w, gl, gr)) => return Ok((w, Some((gl, gr)))),
            Err((window, why)) => {
                log::warn(&format!("No graphics card drawing ({why}); drawing on the processor instead."));
                if let Some(w) = window {
                    return Ok((w, None));
                }
            }
        }
    }
    el.create_window(attrs).map(|w| (w, None)).map_err(|e| format!("The window could not be made: {e}"))
}

fn create_gl(el: &ActiveEventLoop, attrs: WindowAttributes, args: &Args) -> Result<(Window, Gl, gpu::DirectContext), (Option<Window>, String)> {
    let template = ConfigTemplateBuilder::new().with_alpha_size(8).with_stencil_size(8);
    let (window, config) = DisplayBuilder::new()
        .with_window_attributes(Some(attrs))
        .build(el, template, |configs| configs.reduce(|a, c| if c.num_samples() < a.num_samples() { c } else { a }).unwrap())
        .map_err(|e| (None, format!("no OpenGL configuration: {e}")))?;
    let Some(window) = window else { return Err((None, "no window".into())) };
    let made = (|| -> Result<(Gl, gpu::DirectContext), String> {
        let raw = window.window_handle().map_err(|e| e.to_string())?.as_raw();
        let display = config.display();
        let ctx = unsafe { display.create_context(&config, &ContextAttributesBuilder::new().build(Some(raw))) }.map_err(|e| format!("no OpenGL context: {e}"))?;
        let size = window.inner_size();
        let sattrs = SurfaceAttributesBuilder::<WindowSurface>::new().build(raw, NonZeroU32::new(size.width.max(1)).unwrap(), NonZeroU32::new(size.height.max(1)).unwrap());
        let gl_surface = unsafe { display.create_window_surface(&config, &sattrs) }.map_err(|e| format!("no OpenGL surface: {e}"))?;
        let gl_context = ctx.make_current(&gl_surface).map_err(|e| format!("the OpenGL context could not be used: {e}"))?;
        let interface = gpu::gl::Interface::new_load_with(|name| {
            if name == "eglGetCurrentDisplay" {
                return std::ptr::null();
            }
            display.get_proc_address(CString::new(name).unwrap().as_c_str())
        })
        .ok_or("Skia could not read the OpenGL functions")?;
        let mut gr = gpu::direct_contexts::make_gl(interface, None).ok_or("Skia could not use the OpenGL context")?;
        // The limit follows the canvases that exist (see Gfx::run); this is the allowance on top of them.
        gr.set_resource_cache_limit(crate::canvas::CACHE_ALLOWANCE as usize);
        let fb_info = FramebufferInfo { fboid: 0, format: gpu::gl::Format::RGBA8.into(), ..Default::default() };
        let (samples, stencil) = (config.num_samples() as usize, config.stencil_size() as usize);
        let surface = backbuffer(&mut gr, (size.width, size.height), fb_info, samples, stencil).ok_or("no drawing surface for the window")?;
        let interval = if args.no_vsync || args.hidden { SwapInterval::DontWait } else { SwapInterval::Wait(NonZeroU32::new(1).unwrap()) };
        if let Err(e) = gl_surface.set_swap_interval(&gl_context, interval) {
            log::warn(&format!("The swap interval could not be set: {e}"));
        }
        Ok((Gl { surface, gl_surface, gl_context, fb_info, samples, stencil }, gr))
    })();
    match made {
        Ok((gl, gr)) => Ok((window, gl, gr)),
        Err(why) => Err((Some(window), why)),
    }
}

impl Host {
    pub fn new(el: &ActiveEventLoop, attrs: WindowAttributes, args: Args, data_dir: PathBuf) -> Result<Host, String> {
        let (window, gl) = create(el, attrs, &args)?;
        let (gl, gr) = match gl {
            Some((gl, gr)) => (Some(gl), Some(gr)),
            None => (None, None),
        };
        let size = window.inner_size();
        let scale = args.scale.unwrap_or(window.scale_factor());
        crate::canvas::MSAA.store(!args.no_msaa, std::sync::atomic::Ordering::Relaxed);
        let mut gfx = Gfx::new(gr);
        gfx.profile = args.profile;
        Ok(Host {
            gfx,
            gl,
            window: Arc::new(window),
            args,
            next_timer: f64::INFINITY,
            cleaned: Instant::now(),
            silent_voice: 0,
            raf_pending: false,
            exit: None,
            data_dir,
            audio: None,
            audio_tried: false,
            scale,
            phys: (size.width, size.height),
            stats: FrameStats::default(),
            resize_request: None,
        })
    }

    pub fn css_size(&self) -> (f64, f64) {
        (self.phys.0 as f64 / self.scale, self.phys.1 as f64 / self.scale)
    }

    pub fn resized(&mut self, w: u32, h: u32) {
        self.phys = (w, h);
        if let (Some(gl), Some(gr)) = (self.gl.as_mut(), self.gfx.gr.as_mut()) {
            gl.gl_surface.resize(&gl.gl_context, NonZeroU32::new(w.max(1)).unwrap(), NonZeroU32::new(h.max(1)).unwrap());
            if let Some(s) = backbuffer(gr, (w, h), gl.fb_info, gl.samples, gl.stencil) {
                gl.surface = s;
            }
        }
    }

    pub fn screen_dirty(&mut self) -> bool {
        self.gfx.canvas_mut(1).is_some_and(|c| c.dirty)
    }

    fn flush_gpu(&mut self) {
        if let Some(gr) = self.gfx.gr.as_mut() {
            if self.args.sync_gpu {
                gr.flush_submit_and_sync_cpu();
            } else {
                gr.flush_and_submit();
            }
        }
    }

    /// Copies the screen canvas to the window's back buffer (graphics card) without showing it yet.
    fn blit(&mut self) -> bool {
        let (pw, ph) = self.phys;
        let img = self.gfx.canvas_mut(1).and_then(|cv| cv.snapshot());
        let Some(gl) = self.gl.as_mut() else { return false };
        let c = gl.surface.canvas();
        c.clear(Color::from_rgb(0x2f, 0x2a, 0x50));
        if let Some(img) = img {
            let same = img.width() as u32 == pw && img.height() as u32 == ph;
            let sampling = SamplingOptions::new(if same { FilterMode::Nearest } else { FilterMode::Linear }, MipmapMode::None);
            let mut p = Paint::default();
            p.set_blend_mode(BlendMode::SrcOver);
            c.draw_image_rect_with_sampling_options(&img, None, Rect::from_wh(pw as f32, ph as f32), sampling, &p);
        }
        true
    }

    fn swap(&mut self) {
        if let Some(gl) = self.gl.as_mut() {
            if let Err(e) = gl.gl_surface.swap_buffers(&gl.gl_context) {
                log::warn(&format!("The frame could not be shown: {e}"));
            }
        } else if let Some(pm) = self.gfx.canvas_mut(1).and_then(|cv| cv.surface.as_mut()).and_then(|s| s.peek_pixels()) {
            if let Some(bytes) = pm.bytes() {
                win::blit(hwnd_of(&self.window), bytes, pm.width(), pm.height(), self.phys.0 as i32, self.phys.1 as i32);
            }
        }
    }

    /// Ends a frame that began at `start`: sends the drawing to the graphics card and, when the screen
    /// canvas changed and the window can be seen, shows it (with vertical sync this waits for the display).
    pub fn end_frame(&mut self, start: Instant, visible: bool) -> bool {
        let dirty = self.screen_dirty();
        let show = dirty && visible && !self.args.hidden && self.phys.0 > 0 && self.phys.1 > 0;
        if let Some(cv) = self.gfx.canvas_mut(1) {
            cv.dirty = false;
        }
        if show {
            self.blit();
        }
        let t = Instant::now();
        self.flush_gpu();
        self.stats.gpu_sum += t.elapsed().as_secs_f64() * 1000.0;
        let work = start.elapsed().as_secs_f64() * 1000.0;
        self.stats.frames += 1;
        self.stats.work_sum += work;
        self.stats.work_max = self.stats.work_max.max(work);
        // Every few seconds, give back graphics memory that nothing has used for a while (textures of canvases
        // that were let go, masks of shapes no longer drawn). Without this the cache only ever grows to its limit.
        if self.cleaned.elapsed().as_secs() >= 3 {
            self.cleaned = Instant::now();
            if let Some(gr) = self.gfx.gr.as_mut() {
                gr.perform_deferred_cleanup(std::time::Duration::from_secs(10), None);
            }
        }
        if show {
            let t = Instant::now();
            self.swap();
            self.stats.presented += 1;
            self.stats.present_sum += t.elapsed().as_secs_f64() * 1000.0;
        }
        show
    }

    /// Shows the window's content now, whether or not anything changed (first show, uncovered window).
    pub fn force_present(&mut self) {
        if self.args.hidden || self.phys.0 == 0 || self.phys.1 == 0 {
            return;
        }
        self.blit();
        self.flush_gpu();
        self.swap();
    }

    pub fn set_fullscreen(&mut self, on: bool) {
        self.window.set_fullscreen(on.then_some(winit::window::Fullscreen::Borderless(None)));
    }

    /// Test runs (--hidden or --eval) make no sound and never open the sound device, unless --sound is given.
    /// The page's AudioContext still behaves as if it were playing.
    pub fn silent(&self) -> bool {
        (self.args.hidden || !self.args.evals.is_empty()) && !self.args.sound
    }

    pub fn audio(&mut self) -> Option<&mut Audio> {
        if self.silent() {
            return None;
        }
        if !self.audio_tried {
            self.audio_tried = true;
            self.audio = Audio::open();
            if self.audio.is_none() {
                log::warn("No sound output is available.");
            }
        }
        self.audio.as_mut()
    }

    /// Lets go of everything that needs the graphics context, in the right order.
    pub fn shutdown(mut self) {
        let gr = self.gfx.gr.take();
        drop(self.gfx);
        if let Some(mut gr) = gr {
            gr.release_resources_and_abandon();
        }
        drop(self.gl);
    }
}
