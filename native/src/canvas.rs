//! The Canvas 2D state machine. It reads the command stream recorded by the JS shim and draws with Skia,
//! following what Chrome does (Chrome's canvas is Skia too, so most calls map one to one).

use std::{
    cell::{Cell, RefCell},
    collections::HashMap,
    rc::Rc,
};

use skia_safe::{
    canvas::{SaveLayerRec, SrcRectConstraint},
    color_filters, gpu,
    gradient::{shaders as gradient_shaders, Colors, Gradient, Interpolation},
    image_filters,
    paint::{Cap, Join, Style as PaintStyle},
    path::AddPathMode,
    runtime_effect::{uniform::Type as UType, ChildPtr},
    surfaces, AlphaType, BlendMode, Canvas, ClipOp, Color4f, ColorMatrix, ColorType, Contains, CubicResampler, Data, FilterMode,
    IPoint, IRect, Image, ImageFilter, ImageInfo, Matrix, MipmapMode, Paint, Path, PathBuilder, PathEffect,
    PathFillType, PathVerb, PixelGeometry, Pixmap, Point, RRect, Rect, RuntimeEffect, SamplingOptions, Shader, Surface,
    SurfaceProps, SurfacePropsFlags, TileMode, Vector, M44,
};

use crate::{ops::op::*, text::Fonts};

#[derive(Clone)]
enum Style {
    Color(Color4f),
    /// A gradient. `None` is a gradient that paints nothing (no stops, or a degenerate shape).
    Shader(Option<Shader>),
    Pattern(Rc<Pattern>),
}

pub struct Pattern {
    image: Option<Image>,
    tiles: (TileMode, TileMode),
    matrix: Cell<Matrix>,
    built: RefCell<Option<(bool, Matrix, Shader)>>,
}

impl Pattern {
    fn shader(&self, smooth: bool) -> Option<Shader> {
        let m = self.matrix.get();
        if let Some((s, mm, sh)) = self.built.borrow().as_ref() {
            if *s == smooth && *mm == m {
                return Some(sh.clone());
            }
        }
        let sampling = SamplingOptions::new(if smooth { FilterMode::Linear } else { FilterMode::Nearest }, MipmapMode::None);
        let sh = self.image.as_ref()?.to_shader(Some(self.tiles), sampling, Some(&m))?;
        *self.built.borrow_mut() = Some((smooth, m, sh.clone()));
        Some(sh)
    }
}

#[derive(Clone)]
struct State {
    ctm: Matrix,
    fill: Style,
    stroke: Style,
    line_width: f32,
    cap: Cap,
    join: Join,
    miter: f32,
    dash: Vec<f32>,
    dash_offset: f32,
    alpha: f32,
    blend: usize,
    smoothing: bool,
    quality: u8,
    shadow_color: Color4f,
    shadow_blur: f32,
    shadow_off: (f32, f32),
    filter: Option<ImageFilter>,
    font: u32,
    align: u8,
    baseline: u8,
    letter_spacing: f32,
}

impl Default for State {
    fn default() -> Self {
        State {
            ctm: Matrix::new_identity(),
            fill: Style::Color(Color4f::new(0.0, 0.0, 0.0, 1.0)),
            stroke: Style::Color(Color4f::new(0.0, 0.0, 0.0, 1.0)),
            line_width: 1.0,
            cap: Cap::Butt,
            join: Join::Miter,
            miter: 10.0,
            dash: Vec::new(),
            dash_offset: 0.0,
            alpha: 1.0,
            blend: 0,
            smoothing: true,
            quality: 0,
            shadow_color: Color4f::new(0.0, 0.0, 0.0, 0.0),
            shadow_blur: 0.0,
            shadow_off: (0.0, 0.0),
            filter: None,
            font: 0,
            align: 0,
            baseline: 0,
            letter_spacing: 0.0,
        }
    }
}

/// globalCompositeOperation, in the order of the shim's table: Skia mode, and whether the whole clip
/// is composited (the modes where pixels outside the drawn shape change too).
const BLENDS: [(BlendMode, bool); 27] = [
    (BlendMode::SrcOver, false),
    (BlendMode::SrcIn, true),
    (BlendMode::SrcOut, true),
    (BlendMode::SrcATop, false),
    (BlendMode::DstOver, false),
    (BlendMode::DstIn, true),
    (BlendMode::DstOut, false),
    (BlendMode::DstATop, true),
    (BlendMode::Plus, false),
    (BlendMode::Src, false), // copy: handled by clearing first
    (BlendMode::Xor, false),
    (BlendMode::Multiply, false),
    (BlendMode::Screen, false),
    (BlendMode::Overlay, false),
    (BlendMode::Darken, false),
    (BlendMode::Lighten, false),
    (BlendMode::ColorDodge, false),
    (BlendMode::ColorBurn, false),
    (BlendMode::HardLight, false),
    (BlendMode::SoftLight, false),
    (BlendMode::Difference, false),
    (BlendMode::Exclusion, false),
    (BlendMode::Hue, false),
    (BlendMode::Saturation, false),
    (BlendMode::Color, false),
    (BlendMode::Luminosity, false),
    (BlendMode::Plus, false),
];
const COPY: usize = 9;

/// Chrome draws a path that is only one line, or only one arc, with a dedicated call; the edges come out
/// slightly differently from the general path code, so the same is done here.
#[derive(Clone, Copy, PartialEq)]
enum Simple {
    Empty,
    Start(Point),
    Line(Point, Point),
    /// Bounding box of the circle, start and sweep in degrees.
    Arc(Rect, f32, f32),
    Other,
}

pub struct CanvasObj {
    pub w: i32,
    pub h: i32,
    pub surface: Option<Surface>,
    snap: Option<Image>,
    mips: bool,
    st: State,
    stack: Vec<State>,
    path: PathBuilder,
    path_ctm: Matrix,
    simple: Simple,
    /// Drawn on since the host last looked (the host uses this to decide whether to present).
    pub dirty: bool,
}

pub struct ShaderFx {
    effect: RuntimeEffect,
    /// (byte offset, slots, is integer) for every uniform, in declaration order.
    layout: Vec<(usize, usize, bool)>,
    pub info: Vec<(String, usize)>,
    pub children: Vec<String>,
    pub slots: usize,
}

#[derive(Clone, Copy)]
pub struct Stats {
    pub ops: u64,
    pub flushes: u64,
    pub canvases: usize,
    pub bytes: i64,
    /// Seconds spent carrying out drawing commands (before the graphics card does its part).
    pub draw_secs: f64,
    /// With --profile: how often each command ran and how long it took in all, by opcode.
    pub op_count: [u32; 128],
    pub op_secs: [f64; 128],
}

impl Default for Stats {
    fn default() -> Self {
        Stats { ops: 0, flushes: 0, canvases: 0, bytes: 0, draw_secs: 0.0, op_count: [0; 128], op_secs: [0.0; 128] }
    }
}

pub struct Gfx {
    pub gr: Option<gpu::DirectContext>,
    canvases: HashMap<u32, Box<CanvasObj>>,
    cur: Option<Box<CanvasObj>>,
    cur_id: u32,
    patterns: HashMap<u32, Rc<Pattern>>,
    shaders: HashMap<u32, ShaderFx>,
    next_shader: u32,
    svg: Vec<Path>,
    pub fonts: Fonts,
    p2d: Path,
    p2d_stack: Vec<(PathBuilder, Matrix)>,
    /// Bytes of canvas memory made or freed since the host last told V8.
    pub mem_delta: i64,
    /// Bytes held by the canvases that exist now, and the figure the cache limit was last set from.
    pub live_bytes: i64,
    limit_from: i64,
    pub stats: Stats,
    pub profile: bool,
}

fn rgba(v: f64) -> Color4f {
    let c = v as u32;
    Color4f::new((c >> 24) as f32 / 255.0, ((c >> 16) & 255) as f32 / 255.0, ((c >> 8) & 255) as f32 / 255.0, (c & 255) as f32 / 255.0)
}

fn matrix6(a: &[f64]) -> Matrix {
    Matrix::new_all(a[0] as f32, a[2] as f32, a[4] as f32, a[1] as f32, a[3] as f32, a[5] as f32, 0.0, 0.0, 1.0)
}

fn finite(a: &[f64]) -> bool {
    a.iter().all(|v| v.is_finite())
}

fn rect_xywh(a: &[f64]) -> Rect {
    let (x, y, w, h) = (a[0] as f32, a[1] as f32, a[2] as f32, a[3] as f32);
    Rect::from_ltrb(x.min(x + w), y.min(y + h), x.max(x + w), y.max(y + h))
}

/// How glyph edges are weighted, as Chrome on Windows does it (it makes dark text a little heavier).
fn text_props() -> SurfaceProps {
    let flags = if MSAA.load(std::sync::atomic::Ordering::Relaxed) { SurfacePropsFlags::DYNAMIC_MSAA } else { SurfacePropsFlags::default() };
    SurfaceProps::new_with_text_properties(flags, PixelGeometry::Unknown, 0.5, 2.2)
}

/// Whether canvases on the graphics card smooth the edges of paths by multisampling (four samples a pixel,
/// used only while a canvas is drawing a shape that needs it). Rectangles, lines and pictures in such a pass
/// are then smoothed the same way. This is how Chrome draws paths, and big many-part paths are several times
/// faster than with Skia's other way (working the coverage out on the processor). `--no-msaa` turns it off.
/// Graphics memory Skia may keep: a fixed allowance, plus three times the pixels of the canvases that exist.
/// A canvas costs more than its pixels on the graphics card (smaller copies for scaling down, and a
/// four-sample buffer while shapes are drawn on it); measured on the game that comes to about 3.3 times.
/// A limit below what one frame needs makes Skia throw buffers away and remake them every frame, which
/// doubled the frame time when tried with a flat 256 MB.
pub const CACHE_ALLOWANCE: i64 = 256 << 20;
const CACHE_PER_CANVAS_BYTE: i64 = 3;

pub static MSAA: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(true);

fn make_surface(gr: &mut Option<gpu::DirectContext>, w: i32, h: i32, mips: bool) -> Option<Surface> {
    if w <= 0 || h <= 0 {
        return None;
    }
    let props = text_props();
    let info = ImageInfo::new((w, h), ColorType::RGBA8888, AlphaType::Premul, None);
    if let Some(gr) = gr.as_mut() {
        if let Some(s) = gpu::surfaces::render_target(gr, gpu::Budgeted::Yes, &info, None, gpu::SurfaceOrigin::TopLeft, Some(&props), mips, false) {
            return Some(s);
        }
    }
    surfaces::raster(&info, None, Some(&props))
}

// ---------- paths ----------

const TWO_PI: f32 = std::f32::consts::PI * 2.0;

fn nearly(a: f32, b: f32) -> bool {
    (a - b).abs() <= 1.0 / 4096.0
}

fn add_ellipse(b: &mut PathBuilder, cx: f32, cy: f32, rx: f32, ry: f32, start: f32, end: f32) {
    let oval = Rect::from_ltrb(cx - rx, cy - ry, cx + rx, cy + ry);
    let (sd, sw) = (start.to_degrees(), (end - start).to_degrees());
    if nearly(sw, 360.0) {
        b.arc_to(oval, sd, 180.0, false);
        b.arc_to(oval, sd + 180.0, 180.0, false);
    } else if nearly(sw, -360.0) {
        b.arc_to(oval, sd, -180.0, false);
        b.arc_to(oval, sd - 180.0, -180.0, false);
    } else {
        b.arc_to(oval, sd, sw, false);
    }
}

fn line_or_move(b: &mut PathBuilder, p: Point) {
    if b.is_empty() {
        b.move_to(p);
    } else {
        b.line_to(p);
    }
}

/// The start angle brought into [0, 2pi) and the end angle that goes with it, as Chrome works them out.
fn arc_angles(a0: f32, a1: f32, ccw: bool) -> (f32, f32) {
    let mut s = a0 % TWO_PI;
    if s < 0.0 {
        s += TWO_PI;
        if s >= TWO_PI {
            s -= TWO_PI;
        }
    }
    let e0 = a1 + (s - a0);
    let e = if !ccw && e0 - s >= TWO_PI {
        s + TWO_PI
    } else if ccw && s - e0 >= TWO_PI {
        s - TWO_PI
    } else if !ccw && s > e0 {
        s + (TWO_PI - (s - e0) % TWO_PI)
    } else if ccw && s < e0 {
        s - (TWO_PI - (e0 - s) % TWO_PI)
    } else {
        e0
    };
    (s, e)
}

/// arc() and ellipse(), with Chrome's handling of the angles.
#[allow(clippy::too_many_arguments)]
fn ellipse(b: &mut PathBuilder, x: f32, y: f32, rx: f32, ry: f32, rot: f32, a0: f32, a1: f32, ccw: bool) {
    let at = |ang: f32| {
        let (px, py) = (rx * ang.cos(), ry * ang.sin());
        Point::new(x + px * rot.cos() - py * rot.sin(), y + px * rot.sin() + py * rot.cos())
    };
    if rx == 0.0 || ry == 0.0 || a0 == a1 {
        line_or_move(b, at(a0));
        if a0 != a1 && (rx != 0.0 || ry != 0.0) {
            b.line_to(at(a1));
        }
        return;
    }
    let (s, e) = arc_angles(a0, a1, ccw);
    if rot == 0.0 {
        add_ellipse(b, x, y, rx, ry, s, e);
        return;
    }
    let mut turn = Matrix::new_identity();
    turn.set_rotate(rot.to_degrees(), Some(Point::new(x, y)));
    let mut local = PathBuilder::new();
    if let (Some(last), Some(back)) = (b.get_last_pt(), turn.invert()) {
        if !b.is_empty() {
            local.move_to(back.map_point(last));
        }
    }
    add_ellipse(&mut local, x, y, rx, ry, s, e);
    let mode = if b.is_empty() { AddPathMode::Append } else { AddPathMode::Extend };
    b.add_path_with_transform(&local.detach(), &turn, mode);
}

/// One path-building command, for the context's current path or a Path2D.
fn path_op(b: &mut PathBuilder, code: u32, a: &[f64], svg: &[Path]) {
    if code != P_SVG && !finite(a) {
        return;
    }
    let f = |i: usize| a[i] as f32;
    match code {
        CLOSE_PATH => {
            // Closing a subpath that is only its starting point draws nothing in Chrome, whatever the line cap.
            if !b.is_empty() && b.verbs().last() != Some(&PathVerb::Move) {
                b.close();
            }
        }
        MOVE_TO => {
            b.move_to((f(0), f(1)));
        }
        // Like Chrome, a segment that ends where it starts (and whose control points are there too) adds nothing.
        LINE_TO => {
            let p = Point::new(f(0), f(1));
            if b.is_empty() || b.get_last_pt() != Some(p) {
                line_or_move(b, p);
            }
        }
        QUAD_TO => {
            let (c, p) = (Point::new(f(0), f(1)), Point::new(f(2), f(3)));
            if b.is_empty() {
                b.move_to(c);
            }
            if b.get_last_pt() != Some(p) || c != p {
                b.quad_to(c, p);
            }
        }
        CUBIC_TO => {
            let (c1, c2, p) = (Point::new(f(0), f(1)), Point::new(f(2), f(3)), Point::new(f(4), f(5)));
            if b.is_empty() {
                b.move_to(c1);
            }
            if b.get_last_pt() != Some(p) || c1 != p || c2 != p {
                b.cubic_to(c1, c2, p);
            }
        }
        ARC => ellipse(b, f(0), f(1), f(2), f(2), 0.0, f(3), f(4), a[5] != 0.0),
        ELLIPSE => ellipse(b, f(0), f(1), f(2), f(3), f(4), f(5), f(6), a[7] != 0.0),
        ARC_TO => {
            if b.is_empty() {
                b.move_to((f(0), f(1)));
            }
            b.arc_to_tangent((f(0), f(1)), (f(2), f(3)), f(4));
        }
        RECT => {
            let (x, y, w, h) = (f(0), f(1), f(2), f(3));
            b.move_to((x, y)).line_to((x + w, y)).line_to((x + w, y + h)).line_to((x, y + h)).close();
        }
        ROUND_RECT => {
            let rect = Rect::from_xywh(f(0), f(1), f(2), f(3));
            let radii = [Vector::new(f(4), f(5)), Vector::new(f(6), f(7)), Vector::new(f(8), f(9)), Vector::new(f(10), f(11))];
            if radii.iter().all(|r| r.x == 0.0 && r.y == 0.0) {
                let (x, y, w, h) = (f(0), f(1), f(2), f(3));
                b.move_to((x, y)).line_to((x + w, y)).line_to((x + w, y + h)).line_to((x, y + h)).close();
            } else {
                b.add_rrect(RRect::new_rect_radii(rect, &radii), None, None);
            }
            b.move_to((f(0), f(1)));
        }
        P_SVG => {
            if let Some(p) = svg.get(a[0] as usize) {
                b.add_path(p, AddPathMode::Append);
            }
        }
        _ => {}
    }
}

/// How many numbers follow an opcode, or None when the opcode is not known.
fn arg_count(code: u32, c: &[f64], i: usize) -> Option<usize> {
    let at = |k: usize| c.get(i + k).map(|v| *v as usize);
    Some(match code {
        NONE | SAVE | RESTORE | RESET | BEGIN_PATH | CLOSE_PATH | P_POP | P2D_BEGIN | P2D_END | STROKE | STROKE_P => 0,
        TARGET | FREE | PATTERN_FREE | SHADER_FREE | FILL_COLOR | STROKE_COLOR | FILL_PATTERN | STROKE_PATTERN | LINE_WIDTH | LINE_CAP
        | LINE_JOIN | MITER | DASH_OFFSET | ALPHA | BLEND | SMOOTHING | QUALITY | SHADOW_COLOR | SHADOW_BLUR | FONT | TEXT_ALIGN
        | TEXT_BASELINE | LETTER_SPACING | P_SVG | FILL | CLIP | FILL_P | CLIP_P => 1,
        SHADOW_OFF | MOVE_TO | LINE_TO => 2,
        CREATE | PATTERN_NEW => 3,
        QUAD_TO | RECT | FILL_RECT | STROKE_RECT | CLEAR_RECT | FILL_TEXT | STROKE_TEXT => 4,
        ARC_TO => 5,
        SET_TRANSFORM | CUBIC_TO | ARC | P_PUSH => 6,
        PATTERN_XFORM => 7,
        ELLIPSE => 8,
        DRAW_IMAGE => 9,
        ROUND_RECT => 12,
        DASH | FILTER => 1 + at(0)?,
        FILL_GRAD | STROKE_GRAD => 8 + 2 * at(7)?,
        FILL_SHADER => {
            let kids = at(5)?;
            7 + 3 * kids + at(6 + 3 * kids)?
        }
        _ => return None,
    })
}

impl CanvasObj {
    fn new(gr: &mut Option<gpu::DirectContext>, w: i32, h: i32) -> Self {
        CanvasObj {
            w,
            h,
            surface: make_surface(gr, w, h, false),
            snap: None,
            mips: false,
            st: State::default(),
            stack: Vec::new(),
            path: PathBuilder::new(),
            path_ctm: Matrix::new_identity(),
            simple: Simple::Empty,
            dirty: true,
        }
    }

    fn bytes(&self) -> i64 {
        if self.surface.is_some() { self.w as i64 * self.h as i64 * 4 } else { 0 }
    }

    fn reset(&mut self) {
        self.st = State::default();
        self.stack.clear();
        self.path.reset();
        self.path_ctm = Matrix::new_identity();
        self.simple = Simple::Empty;
        if let Some(s) = self.surface.as_mut() {
            let c = s.canvas();
            c.restore_to_count(1);
            c.reset_matrix();
        }
    }

    fn clear_all(&mut self) {
        self.snap = None;
        self.dirty = true;
        if let Some(s) = self.surface.as_mut() {
            s.canvas().clear(Color4f::new(0.0, 0.0, 0.0, 0.0));
        }
    }

    pub fn snapshot(&mut self) -> Option<Image> {
        if self.snap.is_none() {
            self.snap = Some(self.surface.as_mut()?.image_snapshot());
        }
        self.snap.clone()
    }

    /// Gives the canvas a mipmapped texture, so drawing it smaller with smoothing does not copy it every time.
    fn want_mips(&mut self, gr: &mut Option<gpu::DirectContext>) {
        if self.mips || gr.is_none() {
            return;
        }
        self.mips = true;
        let Some(img) = self.snapshot() else { return };
        if !img.is_texture_backed() {
            return;
        }
        let Some(mut fresh) = make_surface(gr, self.w, self.h, true) else { return };
        let mut p = Paint::default();
        p.set_blend_mode(BlendMode::Src);
        fresh.canvas().draw_image(&img, (0, 0), Some(&p));
        // carry the transform and clip over is not possible, so this is only done between draws on a clean stack
        let c = fresh.canvas();
        for _ in 0..self.stack.len() {
            c.save();
        }
        c.set_matrix(&M44::from(self.st.ctm));
        self.surface = Some(fresh);
        self.snap = None;
    }

    /// Keeps the current path where it is on the canvas when the transform has changed since it was built.
    fn sync_path(&mut self) -> bool {
        if self.path_ctm != self.st.ctm {
            let Some(inv) = self.st.ctm.invert() else { return false };
            if !self.path.is_empty() {
                self.path.transform(&Matrix::concat(&inv, &self.path_ctm));
                self.simple = Simple::Other;
            }
            self.path_ctm = self.st.ctm;
        }
        true
    }

    fn paint_for(&self, style: &Style, stroke: bool) -> Option<Paint> {
        let st = &self.st;
        let mut p = Paint::default();
        p.set_anti_alias(true);
        match style {
            Style::Color(c) => {
                p.set_color4f(Color4f::new(c.r, c.g, c.b, c.a * st.alpha), None);
            }
            Style::Shader(s) => {
                p.set_shader(s.clone()?);
                p.set_alpha_f(st.alpha);
            }
            Style::Pattern(pt) => {
                p.set_shader(pt.shader(st.smoothing)?);
                p.set_alpha_f(st.alpha);
            }
        }
        if stroke {
            p.set_style(PaintStyle::Stroke);
            p.set_stroke_width(st.line_width);
            p.set_stroke_cap(st.cap);
            p.set_stroke_join(st.join);
            p.set_stroke_miter(st.miter);
            if !st.dash.is_empty() {
                p.set_path_effect(PathEffect::dash(&st.dash, st.dash_offset));
            }
        }
        Some(p)
    }

    /// Draws with the state's compositing: shadow, filter, globalCompositeOperation.
    fn composite(&mut self, mut paint: Paint, draw: impl Fn(&Canvas, &Paint)) {
        let Some(surface) = self.surface.as_mut() else { return };
        self.snap = None;
        self.dirty = true;
        let st = &self.st;
        let canvas = surface.canvas();
        let (mode, full) = BLENDS[st.blend];
        let ctm = M44::from(st.ctm);
        let shadow = st.shadow_color.a > 0.0 && (st.shadow_blur > 0.0 || st.shadow_off.0 != 0.0 || st.shadow_off.1 != 0.0);
        let layer = |filter: Option<ImageFilter>| {
            let mut lp = Paint::default();
            lp.set_blend_mode(if st.blend == COPY { BlendMode::SrcOver } else { mode });
            lp.set_image_filter(filter);
            canvas.save();
            canvas.reset_matrix();
            canvas.save_layer(&SaveLayerRec::default().paint(&lp));
            canvas.set_matrix(&ctm);
            draw(canvas, &paint);
            canvas.restore();
            canvas.restore();
        };
        if st.blend == COPY {
            let mut clear = Paint::default();
            clear.set_blend_mode(BlendMode::Clear);
            canvas.draw_paint(&clear);
        }
        if shadow {
            let sigma = st.shadow_blur / 2.0;
            layer(image_filters::drop_shadow_only(st.shadow_off, (sigma, sigma), st.shadow_color, None, st.filter.clone(), None));
        }
        if full || st.filter.is_some() {
            layer(st.filter.clone());
        } else {
            if st.blend != COPY {
                paint.set_blend_mode(mode);
            }
            draw(canvas, &paint);
        }
    }

    fn fill_path(&mut self, path: &Path) {
        if let Some(p) = self.paint_for(&self.st.fill, false) {
            self.composite(p, |c, p| {
                c.draw_path(path, p);
            });
        }
    }

    fn stroke_path(&mut self, path: &Path) {
        if let Some(p) = self.paint_for(&self.st.stroke, true) {
            self.composite(p, |c, p| {
                c.draw_path(path, p);
            });
        }
    }

    fn clip_path(&mut self, path: &Path) {
        if let Some(s) = self.surface.as_mut() {
            s.canvas().clip_path(path, ClipOp::Intersect, true);
        }
    }

    fn sampling(&self, shrinking: bool) -> SamplingOptions {
        if !self.st.smoothing {
            return SamplingOptions::new(FilterMode::Nearest, MipmapMode::None);
        }
        match (self.st.quality, shrinking) {
            (0, _) => SamplingOptions::new(FilterMode::Linear, MipmapMode::None),
            (1, true) => SamplingOptions::new(FilterMode::Linear, MipmapMode::Nearest),
            (1, false) => SamplingOptions::new(FilterMode::Linear, MipmapMode::None),
            (_, true) => SamplingOptions::new(FilterMode::Linear, MipmapMode::Linear),
            (_, false) => SamplingOptions::from(CubicResampler::mitchell()),
        }
    }

    fn draw_image(&mut self, img: &Image, a: &[f64], sampling: SamplingOptions) {
        let (mut src, mut dst) = (rect_xywh(&a[0..4]), rect_xywh(&a[4..8]));
        let bounds = Rect::from_wh(img.width() as f32, img.height() as f32);
        if src.is_empty() || dst.is_empty() {
            return;
        }
        if !bounds.contains(src) {
            // clip the source to the image and the destination in the same proportion
            let clipped = Rect::from_ltrb(src.left.max(0.0), src.top.max(0.0), src.right.min(bounds.right), src.bottom.min(bounds.bottom));
            if clipped.is_empty() {
                return;
            }
            let (kx, ky) = (dst.width() / src.width(), dst.height() / src.height());
            dst = Rect::from_ltrb(
                dst.left + (clipped.left - src.left) * kx,
                dst.top + (clipped.top - src.top) * ky,
                dst.right - (src.right - clipped.right) * kx,
                dst.bottom - (src.bottom - clipped.bottom) * ky,
            );
            src = clipped;
        }
        // Chrome only smooths the edges of a picture when it is turned or skewed, or thinner than a pixel.
        let m = &self.st.ctm;
        let (kx, ky) = if m.skew_x() != 0.0 || m.skew_y() != 0.0 { (m.skew_y(), m.skew_x()) } else { (m.scale_x(), m.scale_y()) };
        let aa = !m.rect_stays_rect() || dst.width() * kx.abs() < 1.0 || dst.height() * ky.abs() < 1.0;
        // An unsmoothed picture whose left or top edge falls exactly on the middle of a pixel column or row:
        // Chrome starts at the next one. A hair's shift makes the graphics card agree; nothing else moves.
        let mut dst = dst;
        if !aa && m.skew_x() == 0.0 && m.skew_y() == 0.0 && m.scale_x() != 0.0 && m.scale_y() != 0.0 {
            let tie = |v: f32| ((v - v.floor()) - 0.5).abs() < 1e-4;
            let (x, y) = (dst.left * m.scale_x() + m.translate_x(), dst.top * m.scale_y() + m.translate_y());
            dst.offset((if tie(x) { 0.002 / m.scale_x() } else { 0.0 }, if tie(y) { 0.002 / m.scale_y() } else { 0.0 }));
        }
        let mut p = Paint::default();
        p.set_anti_alias(aa);
        p.set_alpha_f(self.st.alpha);
        self.composite(p, |c, p| {
            c.draw_image_rect_with_sampling_options(img, Some((&src, SrcRectConstraint::Strict)), dst, sampling, p);
        });
    }

    fn text(&mut self, fonts: &mut Fonts, stroke: bool, text: &str, x: f32, y: f32, max_w: f32) {
        let shaped = fonts.shape(self.st.font, text, self.st.letter_spacing);
        let Some(blob) = shaped.blob.as_ref() else { return };
        let m = fonts.metrics(self.st.font);
        let (mut width, mut squeeze) = (shaped.width, 1.0);
        if max_w >= 0.0 && width > max_w {
            squeeze = max_w / width;
            width = max_w;
        }
        let ax = match self.st.align {
            1 | 3 => width,
            4 => width / 2.0,
            _ => 0.0,
        };
        let by = match self.st.baseline {
            1 => m.em_ascent,
            2 => m.hanging,
            3 => (m.em_ascent - m.em_descent) / 2.0,
            4 => -m.descent,
            5 => -m.em_descent,
            _ => 0.0,
        };
        let (px, py) = (x - ax, y + by);
        let style = if stroke { self.st.stroke.clone() } else { self.st.fill.clone() };
        let pattern = matches!(style, Style::Pattern(_));
        let pad = if stroke { self.st.line_width * self.st.miter.max(1.0) + 2.0 } else { 2.0 };
        let ink = shaped.ink.with_outset((pad, pad));
        if let Some(p) = self.paint_for(&style, stroke) {
            self.composite(p, |c, p| {
                // Squeezed text (maxWidth) is drawn from its own origin, scaled; other text where it stands, so
                // that a gradient or pattern keeps its place on the canvas.
                let (at, ink) = if squeeze != 1.0 {
                    c.save();
                    c.translate((px, py));
                    c.scale((squeeze, 1.0));
                    ((0.0, 0.0), ink)
                } else {
                    ((px, py), ink.with_offset((px, py)))
                };
                if pattern {
                    // Chrome weights the edges of pattern-filled glyphs as it does for black text, so the
                    // glyphs are drawn black and the pattern is then poured into them.
                    let mut over = Paint::default();
                    over.set_blend_mode(p.blend_mode_or(BlendMode::SrcOver));
                    over.set_alpha_f(p.alpha_f());
                    over.set_image_filter(p.image_filter());
                    c.save_layer(&SaveLayerRec::default().bounds(&ink).paint(&over));
                    let mut glyphs = p.clone();
                    glyphs.set_shader(None);
                    glyphs.set_image_filter(None);
                    glyphs.set_blend_mode(BlendMode::SrcOver);
                    glyphs.set_color4f(Color4f::new(0.0, 0.0, 0.0, 1.0), None);
                    c.draw_text_blob(blob, at, &glyphs);
                    let mut fill = Paint::default();
                    fill.set_shader(p.shader());
                    fill.set_blend_mode(BlendMode::SrcIn);
                    c.draw_rect(ink, &fill);
                    c.restore();
                } else {
                    c.draw_text_blob(blob, at, p);
                }
                if squeeze != 1.0 {
                    c.restore();
                }
            });
        }
    }
}

fn gradient(a: &[f64]) -> Option<Shader> {
    let kind = a[0] as u32;
    let p = |i: usize| a[1 + i] as f32;
    let n = a[7] as usize;
    if n == 0 {
        return None;
    }
    let mut stops: Vec<(f32, Color4f)> = (0..n).map(|k| (a[8 + 2 * k] as f32, rgba(a[9 + 2 * k]))).collect();
    stops.sort_by(|x, y| x.0.partial_cmp(&y.0).unwrap_or(std::cmp::Ordering::Equal));
    let colors: Vec<Color4f> = stops.iter().map(|s| s.1).collect();
    let pos: Vec<f32> = stops.iter().map(|s| s.0).collect();
    if n == 1 {
        return Some(skia_safe::shaders::color(colors[0].to_color()));
    }
    let grad = Gradient::new(Colors::new(&colors, Some(&pos), TileMode::Clamp, None), Interpolation::default());
    match kind {
        0 => {
            if p(0) == p(2) && p(1) == p(3) {
                return None;
            }
            gradient_shaders::linear_gradient(((p(0), p(1)), (p(2), p(3))), &grad, None)
        }
        1 => {
            if p(0) == p(3) && p(1) == p(4) && p(2) == p(5) {
                return None;
            }
            gradient_shaders::two_point_conical_gradient(((p(0), p(1)), p(2)), ((p(3), p(4)), p(5)), &grad, None)
        }
        _ => {
            let mut turn = Matrix::new_identity();
            turn.set_rotate(p(0).to_degrees(), Some(Point::new(p(1), p(2))));
            gradient_shaders::sweep_gradient((p(1), p(2)), (0.0, 360.0), &grad, Some(&turn))
        }
    }
}

/// The CSS filter list the shim parsed, as one Skia image filter (lengths are in canvas pixels).
fn css_filter(a: &[f64]) -> Option<ImageFilter> {
    let mut out: Option<ImageFilter> = None;
    let mut i = 0;
    let cm = |m: [f32; 20], input: Option<ImageFilter>| image_filters::color_filter(color_filters::matrix_row_major(&m, None), input, None);
    while i < a.len() {
        let kind = a[i] as u32;
        let v = a.get(i + 1).copied().unwrap_or(0.0) as f32;
        i += 2;
        out = match kind {
            1 => {
                if v > 0.0 { image_filters::blur((v, v), TileMode::Decal, out, None) } else { out }
            }
            2 => cm([v, 0.0, 0.0, 0.0, 0.0, 0.0, v, 0.0, 0.0, 0.0, 0.0, 0.0, v, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0], out),
            3 => {
                let o = 0.5 - 0.5 * v;
                cm([v, 0.0, 0.0, 0.0, o, 0.0, v, 0.0, 0.0, o, 0.0, 0.0, v, 0.0, o, 0.0, 0.0, 0.0, 1.0, 0.0], out)
            }
            4 => {
                let k = 1.0 - v;
                cm(
                    [
                        0.2126 + 0.7874 * k, 0.7152 - 0.7152 * k, 0.0722 - 0.0722 * k, 0.0, 0.0,
                        0.2126 - 0.2126 * k, 0.7152 + 0.2848 * k, 0.0722 - 0.0722 * k, 0.0, 0.0,
                        0.2126 - 0.2126 * k, 0.7152 - 0.7152 * k, 0.0722 + 0.9278 * k, 0.0, 0.0,
                        0.0, 0.0, 0.0, 1.0, 0.0,
                    ],
                    out,
                )
            }
            5 => {
                let (c, s) = (v.to_radians().cos(), v.to_radians().sin());
                cm(
                    [
                        0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0.0, 0.0,
                        0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283, 0.0, 0.0,
                        0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0.0, 0.0,
                        0.0, 0.0, 0.0, 1.0, 0.0,
                    ],
                    out,
                )
            }
            6 => {
                let k = 1.0 - 2.0 * v;
                cm([k, 0.0, 0.0, 0.0, v, 0.0, k, 0.0, 0.0, v, 0.0, 0.0, k, 0.0, v, 0.0, 0.0, 0.0, 1.0, 0.0], out)
            }
            7 => cm([1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, v, 0.0], out),
            8 => {
                let mut m = ColorMatrix::default();
                m.set_saturation(v);
                image_filters::color_filter(color_filters::matrix(&m, None), out, None)
            }
            9 => {
                let k = 1.0 - v;
                cm(
                    [
                        0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k, 0.0, 0.0,
                        0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k, 0.0, 0.0,
                        0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k, 0.0, 0.0,
                        0.0, 0.0, 0.0, 1.0, 0.0,
                    ],
                    out,
                )
            }
            10 => {
                let (dy, blur, col) = (a[i] as f32, a[i + 1] as f32, rgba(a[i + 2]));
                i += 3;
                image_filters::drop_shadow((v, dy), (blur, blur), col, None, out, None)
            }
            _ => out,
        };
    }
    out
}

impl Gfx {
    pub fn new(gr: Option<gpu::DirectContext>) -> Self {
        Gfx {
            gr,
            canvases: HashMap::new(),
            cur: None,
            cur_id: 0,
            patterns: HashMap::new(),
            shaders: HashMap::new(),
            next_shader: 1,
            svg: Vec::new(),
            fonts: Fonts::new(),
            p2d: Path::new(),
            p2d_stack: Vec::new(),
            mem_delta: 0,
            live_bytes: 0,
            limit_from: -1,
            stats: Stats::default(),
            profile: false,
        }
    }

    fn park(&mut self) {
        if let Some(c) = self.cur.take() {
            self.canvases.insert(self.cur_id, c);
        }
        self.cur_id = 0;
    }

    fn target(&mut self, id: u32) {
        if id == self.cur_id && self.cur.is_some() {
            return;
        }
        self.park();
        self.cur = self.canvases.remove(&id);
        self.cur_id = id;
    }

    /// The canvas with this id, whether or not it is the one being drawn on.
    pub fn canvas_mut(&mut self, id: u32) -> Option<&mut CanvasObj> {
        if id == self.cur_id && self.cur.is_some() {
            return self.cur.as_deref_mut();
        }
        self.canvases.get_mut(&id).map(|b| &mut **b)
    }

    fn image_of(&mut self, id: u32, mips: bool) -> Option<Image> {
        let Gfx { gr, canvases, cur, cur_id, .. } = self;
        let cv = if id == *cur_id && cur.is_some() { cur.as_deref_mut() } else { canvases.get_mut(&id).map(|b| &mut **b) }?;
        if mips {
            cv.want_mips(gr);
        }
        cv.snapshot()
    }

    pub fn svg_path(&mut self, d: &str) -> u32 {
        self.svg.push(Path::from_svg(d).unwrap_or_default());
        self.svg.len() as u32 - 1
    }

    pub fn compile_shader(&mut self, src: &str) -> Result<u32, String> {
        let effect = RuntimeEffect::make_for_shader(src, None)?;
        let (mut layout, mut info, mut slots) = (Vec::new(), Vec::new(), 0);
        for u in effect.uniforms() {
            let (per, int) = match u.ty() {
                UType::Float => (1, false),
                UType::Float2 => (2, false),
                UType::Float3 => (3, false),
                UType::Float4 => (4, false),
                UType::Float2x2 => (4, false),
                UType::Float3x3 => (9, false),
                UType::Float4x4 => (16, false),
                UType::Int => (1, true),
                UType::Int2 => (2, true),
                UType::Int3 => (3, true),
                UType::Int4 => (4, true),
            };
            let n = per * u.count().max(1) as usize;
            layout.push((u.offset(), n, int));
            info.push((u.name().to_string(), n));
            slots += n;
        }
        let children = effect.children().iter().map(|c| c.name().to_string()).collect();
        let id = self.next_shader;
        self.next_shader += 1;
        self.shaders.insert(id, ShaderFx { effect, layout, info, children, slots });
        Ok(id)
    }

    pub fn shader_info(&self, id: u32) -> Option<&ShaderFx> {
        self.shaders.get(&id)
    }

    fn fill_shader(&mut self, a: &[f64]) {
        let id = a[0] as u32;
        let kids = a[5] as usize;
        let Some(fx) = self.shaders.get(&id) else { return };
        let effect = fx.effect.clone();
        let layout = fx.layout.clone();
        let mut bytes = vec![0u8; effect.uniform_size()];
        let vals = &a[7 + 3 * kids..];
        let mut k = 0;
        for (off, n, int) in layout {
            for j in 0..n {
                let v = vals.get(k).copied().unwrap_or(0.0);
                k += 1;
                let raw = if int { (v as i32).to_ne_bytes() } else { (v as f32).to_ne_bytes() };
                if let Some(slot) = bytes.get_mut(off + j * 4..off + j * 4 + 4) {
                    slot.copy_from_slice(&raw);
                }
            }
        }
        let mut children = Vec::with_capacity(kids);
        for c in 0..kids {
            let (cid, linear, rep) = (a[6 + 3 * c] as u32, a[7 + 3 * c] != 0.0, a[8 + 3 * c] as u32);
            let tile = match rep {
                1 => TileMode::Repeat,
                2 => TileMode::Mirror,
                _ => TileMode::Clamp,
            };
            let sampling = SamplingOptions::new(if linear { FilterMode::Linear } else { FilterMode::Nearest }, MipmapMode::None);
            let sh = self.image_of(cid, false).and_then(|img| img.to_shader(Some((tile, tile)), sampling, None)).unwrap_or_else(|| skia_safe::shaders::color(skia_safe::Color::TRANSPARENT));
            children.push(ChildPtr::Shader(sh));
        }
        let Some(shader) = effect.make_shader(Data::new_copy(&bytes), &children, None) else { return };
        let Some(cv) = self.cur.as_mut() else { return };
        if !finite(&a[1..5]) {
            return;
        }
        let rect = rect_xywh(&a[1..5]);
        let mut p = Paint::default();
        p.set_anti_alias(true);
        p.set_shader(shader);
        p.set_alpha_f(cv.st.alpha);
        cv.composite(p, |c, p| {
            c.draw_rect(rect, p);
        });
    }

    /// Runs a block of recorded commands. `text` gives the string for an index used by a text command.
    pub fn run(&mut self, c: &[f64], text: &mut dyn FnMut(usize) -> String) {
        self.stats.flushes += 1;
        let begun = std::time::Instant::now();
        let profile = self.profile;
        let (mut i, n) = (0, c.len());
        while i < n {
            let code = c[i] as u32;
            i += 1;
            let Some(len) = arg_count(code, c, i) else {
                crate::log::warn(&format!("Drawing commands were dropped: unknown opcode {code}."));
                break;
            };
            if i + len > n {
                crate::log::warn("Drawing commands were dropped: a command was cut short.");
                break;
            }
            let a = &c[i..i + len];
            i += len;
            self.stats.ops += 1;
            if profile && code < 128 {
                let t = std::time::Instant::now();
                self.exec(code, a, text);
                self.stats.op_count[code as usize] += 1;
                self.stats.op_secs[code as usize] += t.elapsed().as_secs_f64();
            } else {
                self.exec(code, a, text);
            }
        }
        // Skia's cache counts the canvases themselves, so its limit follows them (see CACHE_ALLOWANCE). Memory then
        // tracks what the page holds, and what is no longer used is given back.
        if self.live_bytes != self.limit_from {
            self.limit_from = self.live_bytes;
            if let Some(gr) = self.gr.as_mut() {
                gr.set_resource_cache_limit((CACHE_ALLOWANCE + CACHE_PER_CANVAS_BYTE * self.live_bytes.max(0)) as usize);
            }
        }
        self.stats.draw_secs += begun.elapsed().as_secs_f64();
    }

    fn exec(&mut self, code: u32, a: &[f64], text: &mut dyn FnMut(usize) -> String) {
        // commands that are not about the current canvas
        match code {
            TARGET => return self.target(a[0] as u32),
            CREATE => {
                let (id, w, h) = (a[0] as u32, a[1] as i32, a[2] as i32);
                self.target(id);
                match self.cur.as_mut() {
                    Some(cv) if cv.w == w && cv.h == h && cv.surface.is_some() => {
                        cv.reset();
                        cv.clear_all();
                    }
                    _ => {
                        if let Some(old) = self.cur.take() {
                            self.mem_delta -= old.bytes();
                            self.live_bytes -= old.bytes();
                        }
                        let cv = Box::new(CanvasObj::new(&mut self.gr, w, h));
                        if cv.surface.is_none() && w > 0 && h > 0 {
                            crate::log::warn(&format!("A {w}x{h} canvas could not be made."));
                        }
                        self.mem_delta += cv.bytes();
                        self.live_bytes += cv.bytes();
                        self.cur = Some(cv);
                        self.cur_id = id;
                        self.cur.as_mut().unwrap().clear_all();
                    }
                }
                return;
            }
            FREE => {
                let id = a[0] as u32;
                if id == self.cur_id {
                    self.park();
                }
                if let Some(old) = self.canvases.remove(&id) {
                    self.mem_delta -= old.bytes();
                    self.live_bytes -= old.bytes();
                }
                return;
            }
            PATTERN_NEW => {
                let (id, src, rep) = (a[0] as u32, a[1] as u32, a[2] as u32);
                let image = self.image_of(src, false);
                let tx = if rep == 0 || rep == 1 { TileMode::Repeat } else { TileMode::Decal };
                let ty = if rep == 0 || rep == 2 { TileMode::Repeat } else { TileMode::Decal };
                self.patterns.insert(id, Rc::new(Pattern { image, tiles: (tx, ty), matrix: Cell::new(Matrix::new_identity()), built: RefCell::new(None) }));
                return;
            }
            PATTERN_FREE => {
                self.patterns.remove(&(a[0] as u32));
                return;
            }
            PATTERN_XFORM => {
                if let Some(p) = self.patterns.get(&(a[0] as u32)) {
                    if finite(a) {
                        p.matrix.set(matrix6(&a[1..7]));
                    }
                }
                return;
            }
            SHADER_FREE => {
                self.shaders.remove(&(a[0] as u32));
                return;
            }
            P2D_BEGIN => {
                self.p2d_stack.clear();
                self.p2d_stack.push((PathBuilder::new(), Matrix::new_identity()));
                return;
            }
            P2D_END => {
                while self.p2d_stack.len() > 1 {
                    self.p2d_pop();
                }
                self.p2d = self.p2d_stack.pop().map(|mut b| b.0.detach()).unwrap_or_default();
                return;
            }
            FILL_SHADER => return self.fill_shader(a),
            _ => {}
        }
        if !self.p2d_stack.is_empty() {
            match code {
                P_PUSH => self.p2d_stack.push((PathBuilder::new(), if finite(a) { matrix6(a) } else { Matrix::new_identity() })),
                P_POP => self.p2d_pop(),
                _ => {
                    let svg = &self.svg;
                    path_op(&mut self.p2d_stack.last_mut().unwrap().0, code, a, svg);
                }
            }
            return;
        }
        if code == DRAW_IMAGE {
            let Some((quality, smoothing, ctm)) = self.cur.as_ref().map(|cv| (cv.st.quality, cv.st.smoothing, cv.st.ctm)) else { return };
            if !finite(a) || a[3] == 0.0 || a[4] == 0.0 {
                return;
            }
            // Is the picture drawn smaller than it is? Then mipmaps are worth having.
            let (kx, ky) = ((a[7] / a[3]).abs() as f32, (a[8] / a[4]).abs() as f32);
            let sx = (ctm.scale_x() * kx).hypot(ctm.skew_y() * kx);
            let sy = (ctm.skew_x() * ky).hypot(ctm.scale_y() * ky);
            let shrinking = smoothing && quality > 0 && sx.min(sy) < 0.99;
            let Some(img) = self.image_of(a[0] as u32, shrinking) else { return };
            let cv = self.cur.as_mut().unwrap();
            let sampling = cv.sampling(shrinking);
            cv.draw_image(&img, &a[1..9], sampling);
            return;
        }
        let Gfx { cur, fonts, patterns, p2d, svg, .. } = self;
        let Some(cv) = cur.as_mut() else { return };
        let f = |i: usize| a[i] as f32;
        match code {
            SAVE => {
                cv.stack.push(cv.st.clone());
                if let Some(s) = cv.surface.as_mut() {
                    s.canvas().save();
                }
            }
            RESTORE => {
                if let Some(s) = cv.stack.pop() {
                    cv.st = s;
                    if let Some(s) = cv.surface.as_mut() {
                        s.canvas().restore();
                    }
                }
            }
            RESET => {
                cv.reset();
                cv.clear_all();
            }
            SET_TRANSFORM => {
                if finite(a) {
                    cv.st.ctm = matrix6(a);
                    if let Some(s) = cv.surface.as_mut() {
                        s.canvas().set_matrix(&M44::from(cv.st.ctm));
                    }
                }
            }
            FILL_COLOR => cv.st.fill = Style::Color(rgba(a[0])),
            STROKE_COLOR => cv.st.stroke = Style::Color(rgba(a[0])),
            FILL_GRAD => cv.st.fill = Style::Shader(gradient(a)),
            STROKE_GRAD => cv.st.stroke = Style::Shader(gradient(a)),
            FILL_PATTERN => {
                if let Some(p) = patterns.get(&(a[0] as u32)) {
                    cv.st.fill = Style::Pattern(p.clone());
                }
            }
            STROKE_PATTERN => {
                if let Some(p) = patterns.get(&(a[0] as u32)) {
                    cv.st.stroke = Style::Pattern(p.clone());
                }
            }
            LINE_WIDTH => cv.st.line_width = f(0),
            LINE_CAP => cv.st.cap = [Cap::Butt, Cap::Round, Cap::Square][(a[0] as usize).min(2)],
            LINE_JOIN => cv.st.join = [Join::Miter, Join::Round, Join::Bevel][(a[0] as usize).min(2)],
            MITER => cv.st.miter = f(0),
            DASH => cv.st.dash = a[1..].iter().map(|v| *v as f32).collect(),
            DASH_OFFSET => cv.st.dash_offset = f(0),
            ALPHA => cv.st.alpha = f(0),
            BLEND => cv.st.blend = (a[0] as usize).min(BLENDS.len() - 1),
            SMOOTHING => cv.st.smoothing = a[0] != 0.0,
            QUALITY => cv.st.quality = a[0] as u8,
            SHADOW_COLOR => cv.st.shadow_color = rgba(a[0]),
            SHADOW_BLUR => cv.st.shadow_blur = f(0),
            SHADOW_OFF => cv.st.shadow_off = (f(0), f(1)),
            FILTER => cv.st.filter = css_filter(&a[1..]),
            FONT => cv.st.font = a[0] as u32,
            TEXT_ALIGN => cv.st.align = a[0] as u8,
            TEXT_BASELINE => cv.st.baseline = a[0] as u8,
            LETTER_SPACING => cv.st.letter_spacing = f(0),
            BEGIN_PATH => {
                cv.path.reset();
                cv.path_ctm = cv.st.ctm;
                cv.simple = Simple::Empty;
            }
            CLOSE_PATH | MOVE_TO | LINE_TO | QUAD_TO | CUBIC_TO | ARC | ARC_TO | ELLIPSE | RECT | ROUND_RECT => {
                if cv.sync_path() && finite(a) {
                    cv.simple = match (code, cv.simple) {
                        (CLOSE_PATH, Simple::Empty) => Simple::Empty,
                        (MOVE_TO, Simple::Empty | Simple::Start(_)) | (LINE_TO, Simple::Empty) => Simple::Start(Point::new(f(0), f(1))),
                        (LINE_TO, Simple::Start(p)) => {
                            let q = Point::new(f(0), f(1));
                            if p == q { Simple::Start(p) } else { Simple::Line(p, q) }
                        }
                        (ARC, Simple::Empty) if a[2] != 0.0 && a[3] != a[4] => {
                            let (s, e) = arc_angles(f(3), f(4), a[5] != 0.0);
                            Simple::Arc(Rect::from_ltrb(f(0) - f(2), f(1) - f(2), f(0) + f(2), f(1) + f(2)), s.to_degrees(), (e - s).to_degrees())
                        }
                        (ARC, Simple::Empty) => Simple::Start(Point::new(f(0) + f(2) * f(3).cos(), f(1) + f(2) * f(3).sin())),
                        _ => Simple::Other,
                    };
                    path_op(&mut cv.path, code, a, svg);
                }
            }
            FILL | CLIP => {
                if cv.sync_path() {
                    match cv.simple {
                        Simple::Arc(oval, start, sweep) if code == FILL => {
                            if let Some(p) = cv.paint_for(&cv.st.fill, false) {
                                cv.composite(p, |c, p| {
                                    c.draw_arc(oval, start, sweep, false, p);
                                });
                            }
                        }
                        _ => {
                            cv.path.set_fill_type(if a[0] != 0.0 { PathFillType::EvenOdd } else { PathFillType::Winding });
                            let path = cv.path.snapshot();
                            if code == FILL { cv.fill_path(&path) } else { cv.clip_path(&path) }
                        }
                    }
                }
            }
            STROKE => {
                if cv.sync_path() {
                    match (cv.simple, cv.paint_for(&cv.st.stroke, true)) {
                        (Simple::Line(p, q), Some(paint)) => cv.composite(paint, |c, paint| {
                            c.draw_line(p, q, paint);
                        }),
                        (Simple::Arc(oval, start, sweep), Some(paint)) => cv.composite(paint, |c, paint| {
                            c.draw_arc(oval, start, sweep, false, paint);
                        }),
                        _ => {
                            let path = cv.path.snapshot();
                            cv.stroke_path(&path);
                        }
                    }
                }
            }
            FILL_P | CLIP_P => {
                let path = p2d.with_fill_type(if a[0] != 0.0 { PathFillType::EvenOdd } else { PathFillType::Winding });
                if code == FILL_P { cv.fill_path(&path) } else { cv.clip_path(&path) }
            }
            STROKE_P => {
                let path = p2d.clone();
                cv.stroke_path(&path);
            }
            FILL_RECT => {
                if finite(a) && a[2] != 0.0 && a[3] != 0.0 {
                    let r = rect_xywh(a);
                    if let Some(p) = cv.paint_for(&cv.st.fill, false) {
                        cv.composite(p, |c, p| {
                            c.draw_rect(r, p);
                        });
                    }
                }
            }
            STROKE_RECT => {
                if finite(a) && (a[2] != 0.0 || a[3] != 0.0) {
                    let r = rect_xywh(a);
                    if let Some(p) = cv.paint_for(&cv.st.stroke, true) {
                        if (r.width() > 0.0) != (r.height() > 0.0) {
                            // A rectangle with no width or no height is a line there and back: its ends are the
                            // line join (round, or else flat), never the line cap.
                            let mut p = p;
                            p.set_stroke_cap(if cv.st.join == Join::Round { Cap::Round } else { Cap::Butt });
                            cv.composite(p, |c, p| {
                                c.draw_line((r.left, r.top), (r.right, r.bottom), p);
                            });
                        } else {
                            cv.composite(p, |c, p| {
                                c.draw_rect(r, p);
                            });
                        }
                    }
                }
            }
            CLEAR_RECT => {
                if finite(a) {
                    let r = rect_xywh(a);
                    if let Some(s) = cv.surface.as_mut() {
                        let mut p = Paint::default();
                        p.set_blend_mode(BlendMode::Clear);
                        p.set_anti_alias(true);
                        s.canvas().draw_rect(r, &p);
                        cv.snap = None;
                        cv.dirty = true;
                    }
                }
            }
            FILL_TEXT | STROKE_TEXT => {
                if finite(&a[1..3]) {
                    let s = text(a[0] as usize);
                    cv.text(fonts, code == STROKE_TEXT, &s, f(1), f(2), f(3));
                }
            }
            _ => {}
        }
    }

    fn p2d_pop(&mut self) {
        if self.p2d_stack.len() < 2 {
            return;
        }
        let (mut b, m) = self.p2d_stack.pop().unwrap();
        let path = b.detach();
        self.p2d_stack.last_mut().unwrap().0.add_path_with_transform(&path, &m, AddPathMode::Append);
    }

    // ---------- calls that give something back (the shim flushes before them) ----------

    /// RGBA, not premultiplied, `w * h * 4` bytes; pixels outside the canvas are transparent black.
    pub fn get_image_data(&mut self, id: u32, x: i32, y: i32, w: i32, h: i32) -> Vec<u8> {
        let mut out = vec![0u8; w.max(0) as usize * h.max(0) as usize * 4];
        if let Some(s) = self.canvas_mut(id).and_then(|cv| cv.surface.as_mut()) {
            let info = ImageInfo::new((w, h), ColorType::RGBA8888, AlphaType::Unpremul, None);
            s.read_pixels(&info, &mut out, w as usize * 4, IPoint::new(x, y));
        }
        out
    }

    #[allow(clippy::too_many_arguments)]
    pub fn put_image_data(&mut self, id: u32, data: &mut [u8], w: i32, h: i32, dx: i32, dy: i32, sx: i32, sy: i32, sw: i32, sh: i32) {
        let Some(cv) = self.canvas_mut(id) else { return };
        if sw <= 0 || sh <= 0 || sx < 0 || sy < 0 || sx + sw > w || sy + sh > h || data.len() < w as usize * h as usize * 4 {
            return;
        }
        let Some(s) = cv.surface.as_mut() else { return };
        let info = ImageInfo::new((sw, sh), ColorType::RGBA8888, AlphaType::Unpremul, None);
        let start = (sy as usize * w as usize + sx as usize) * 4;
        if let Some(pm) = Pixmap::new(&info, &mut data[start..], w as usize * 4) {
            s.write_pixels_from_pixmap(&pm, IPoint::new(dx + sx, dy + sy));
        }
        cv.snap = None;
        cv.dirty = true;
    }

    /// The canvas as RGBA pixels (not premultiplied) with its size.
    pub fn pixels(&mut self, id: u32) -> Option<(Vec<u8>, i32, i32)> {
        let (w, h) = self.canvas_mut(id).map(|cv| (cv.w, cv.h))?;
        if w <= 0 || h <= 0 {
            return None;
        }
        Some((self.get_image_data(id, 0, 0, w, h), w, h))
    }

    pub fn encode_png(&mut self, id: u32) -> Option<Vec<u8>> {
        let (mut px, w, h) = self.pixels(id)?;
        let info = ImageInfo::new((w, h), ColorType::RGBA8888, AlphaType::Unpremul, None);
        let pm = Pixmap::new(&info, &mut px, w as usize * 4)?;
        let mut out = Vec::new();
        skia_safe::png_encoder::encode(&pm, &mut out, &Default::default()).then_some(out)
    }

    pub fn point_in(&mut self, id: u32, p2d: bool, x: f32, y: f32, even_odd: bool, stroke: bool) -> bool {
        if !x.is_finite() || !y.is_finite() {
            return false;
        }
        let user = self.p2d.clone();
        let Some(cv) = self.canvas_mut(id) else { return false };
        let Some(inv) = cv.st.ctm.invert() else { return false };
        let path = if p2d {
            user
        } else {
            if !cv.sync_path() {
                return false;
            }
            cv.path.snapshot()
        };
        let pt = inv.map_point((x, y));
        if stroke {
            let Some(p) = cv.paint_for(&Style::Color(Color4f::new(0.0, 0.0, 0.0, 1.0)), true) else { return false };
            let mut out = PathBuilder::new();
            skia_safe::path_utils::fill_path_with_paint(&path, &p, &mut out, None, None);
            return out.detach().contains(pt);
        }
        path.with_fill_type(if even_odd { PathFillType::EvenOdd } else { PathFillType::Winding }).contains(pt)
    }

    pub fn canvas_count(&self) -> usize {
        self.canvases.len() + self.cur.is_some() as usize
    }

    /// Sends everything drawn so far to the graphics card.
    pub fn submit(&mut self) {
        if let Some(gr) = self.gr.as_mut() {
            gr.flush_and_submit();
        }
    }

    pub fn screen_rect(&mut self) -> Option<IRect> {
        self.canvas_mut(1).map(|c| IRect::from_wh(c.w, c.h))
    }
}
