//! Fonts and text: the bundled faces, per-character fallback to Windows fonts, shaping (HarfBuzz rules via
//! rustybuzz, so kerning and ligatures match browsers) and the metrics `measureText` reports.

use std::{collections::HashMap, rc::Rc};

use rustybuzz::ttf_parser;
use skia_safe::{
    font::Edging,
    font_arguments::{variation_position::Coordinate, VariationPosition},
    font_style::{Slant, Weight, Width},
    Data, Font, FontArguments, FontHinting, FontMgr, FontStyle, FourByteTag, GlyphId, Point, Rect, TextBlob,
    TextBlobBuilder, Typeface,
};

pub static ALEGREYA_400: &[u8] = include_bytes!("../fonts/AlegreyaSans-Regular.ttf");
static ALEGREYA_500: &[u8] = include_bytes!("../fonts/AlegreyaSans-Medium.ttf");
pub static ALEGREYA_700: &[u8] = include_bytes!("../fonts/AlegreyaSans-Bold.ttf");
static ALEGREYA_800: &[u8] = include_bytes!("../fonts/AlegreyaSans-ExtraBold.ttf");
static GRENZE_VAR: &[u8] = include_bytes!("../fonts/GrenzeGotisch[wght].ttf");

struct Bundled {
    family: &'static str,
    /// The weight of a static face, or the range of a variable one.
    weight: (f32, f32),
    data: &'static [u8],
    typeface: Typeface,
}

pub struct Face {
    pub typeface: Typeface,
    rb: Option<rustybuzz::Face<'static>>,
    upem: f32,
    embolden: bool,
    skew: bool,
    /// OS/2 typographic ascender and descender in font units (descender positive), when the font has them.
    typo: Option<(f32, f32)>,
}

struct Spec {
    chain: Vec<usize>,
    size: f32,
    weight: u16,
    italic: bool,
}

pub struct Shaped {
    pub blob: Option<TextBlob>,
    pub width: f32,
    /// Ink bounds relative to the start of the text on the alphabetic baseline.
    pub ink: Rect,
}

/// What `measureText` needs besides the shaped run, all relative to the alphabetic baseline.
#[derive(Clone, Copy, Default)]
pub struct Metrics {
    pub ascent: f32,
    pub descent: f32,
    pub em_ascent: f32,
    pub em_descent: f32,
    pub hanging: f32,
}

pub struct Fonts {
    mgr: FontMgr,
    bundled: Vec<Bundled>,
    faces: Vec<Face>,
    face_keys: HashMap<String, Option<usize>>,
    specs: Vec<Spec>,
    spec_keys: HashMap<String, u32>,
    char_fallback: HashMap<(u32, u16, bool), Option<usize>>,
    shaped: HashMap<(u32, String), Rc<Shaped>>,
    metrics: HashMap<u32, Metrics>,
}

const WGHT: u32 = u32::from_be_bytes(*b"wght");

fn generic(name: &str) -> Option<&'static str> {
    Some(match name {
        "sans-serif" => "Arial",
        "serif" => "Times New Roman",
        "monospace" | "ui-monospace" => "Consolas",
        "cursive" => "Comic Sans MS",
        "fantasy" => "Impact",
        "system-ui" | "ui-sans-serif" | "-apple-system" | "blinkmacsystemfont" => "Segoe UI",
        "ui-serif" => "Cambria",
        "emoji" => "Segoe UI Emoji",
        "math" => "Cambria Math",
        _ => return None,
    })
}

/// Characters that stay with the font of the character before them.
fn joins_previous(c: char) -> bool {
    matches!(c as u32, 0x200C | 0x200D | 0xFE00..=0xFE0F | 0x20E3 | 0x0300..=0x036F | 0x1F3FB..=0x1F3FF | 0xE0020..=0xE007F)
}

impl Fonts {
    pub fn new() -> Self {
        let mgr = FontMgr::new();
        let mut bundled = Vec::new();
        for (family, weight, data) in [
            ("alegreya sans", (400.0, 400.0), ALEGREYA_400),
            ("alegreya sans", (500.0, 500.0), ALEGREYA_500),
            ("alegreya sans", (700.0, 700.0), ALEGREYA_700),
            ("alegreya sans", (800.0, 800.0), ALEGREYA_800),
            ("grenze gotisch", (100.0, 900.0), GRENZE_VAR),
        ] {
            match mgr.new_from_data(Data::new_copy(data), None) {
                Some(typeface) => bundled.push(Bundled { family, weight, data, typeface }),
                None => crate::log::warn(&format!("A bundled font ({family}) could not be loaded.")),
            }
        }
        Fonts {
            mgr,
            bundled,
            faces: Vec::new(),
            face_keys: HashMap::new(),
            specs: Vec::new(),
            spec_keys: HashMap::new(),
            char_fallback: HashMap::new(),
            shaped: HashMap::new(),
            metrics: HashMap::new(),
        }
    }

    fn add_face(&mut self, typeface: Typeface, data: Option<(&'static [u8], u32)>, wght: Option<f32>, weight: u16, italic: bool) -> usize {
        let data = data.or_else(|| typeface.to_font_bytes().map(|(v, i)| (&*Box::leak(v.into_boxed_slice()), i)));
        let mut rb = data.and_then(|(d, i)| rustybuzz::Face::from_slice(d, i));
        if let (Some(face), Some(w)) = (rb.as_mut(), wght) {
            face.set_variation(ttf_parser::Tag(WGHT), w);
        }
        let upem = rb.as_ref().map(|f| f.units_per_em() as f32).or(typeface.units_per_em().map(|u| u as f32)).unwrap_or(1000.0);
        let typo = rb.as_ref().and_then(|f| {
            let os2 = f.tables().os2?;
            Some((os2.typographic_ascender() as f32, -(os2.typographic_descender() as f32)))
        });
        // What the font file itself says it is. Windows answers a request for a bold or slanted face it does not
        // have with the plain one, labeled as asked; Chrome then thickens or slants the glyphs itself (bold from
        // weight 600 up, when the file is lighter than 600).
        let style = typeface.font_style();
        let real_weight = rb.as_ref().map(|f| f.weight().to_number() as i32).unwrap_or(*style.weight());
        let real_slant = rb.as_ref().map(|f| f.is_italic() || f.is_oblique()).unwrap_or(style.slant() != Slant::Upright);
        let embolden = wght.is_none() && weight >= 600 && real_weight < 600;
        let skew = italic && !real_slant;
        self.faces.push(Face { typeface, rb, upem, embolden, skew, typo });
        self.faces.len() - 1
    }

    /// A face for one family name at a weight and slant, bundled first, then installed fonts.
    fn family_face(&mut self, name: &str, weight: u16, italic: bool) -> Option<usize> {
        let lower = name.trim().to_lowercase();
        let key = format!("{lower}|{weight}|{italic}");
        if let Some(hit) = self.face_keys.get(&key) {
            return *hit;
        }
        let w = weight as f32;
        let mut found = None;
        let candidates: Vec<usize> = (0..self.bundled.len()).filter(|&i| self.bundled[i].family == lower).collect();
        if !candidates.is_empty() {
            if let Some(&i) = candidates.iter().find(|&&i| self.bundled[i].weight.0 != self.bundled[i].weight.1) {
                // A variable face: make the weight asked for, kept inside what the font offers.
                let b = &self.bundled[i];
                let value = w.clamp(b.weight.0, b.weight.1);
                let coords = [Coordinate { axis: FourByteTag::new(WGHT), value }];
                let args = FontArguments::new().set_variation_design_position(VariationPosition { coordinates: &coords });
                let tf = b.typeface.clone_with_arguments(&args).unwrap_or_else(|| b.typeface.clone());
                let data = b.data;
                found = Some(self.add_face(tf, Some((data, 0)), Some(value), weight, italic));
            } else {
                // CSS font matching over the static weights on offer.
                let ws: Vec<f32> = candidates.iter().map(|&i| self.bundled[i].weight.0).collect();
                let pick = |pred: &dyn Fn(f32) -> bool, nearest_above: bool| -> Option<f32> {
                    let mut v: Vec<f32> = ws.iter().copied().filter(|x| pred(*x)).collect();
                    v.sort_by(|a, b| a.partial_cmp(b).unwrap());
                    if nearest_above { v.first().copied() } else { v.last().copied() }
                };
                let best = if ws.contains(&w) {
                    Some(w)
                } else if (400.0..=500.0).contains(&w) {
                    pick(&|x| x > w && x <= 500.0, true).or(pick(&|x| x < w, false)).or(pick(&|x| x > 500.0, true))
                } else if w < 400.0 {
                    pick(&|x| x < w, false).or(pick(&|x| x > w, true))
                } else {
                    pick(&|x| x > w, true).or(pick(&|x| x < w, false))
                };
                if let Some(best) = best {
                    let i = *candidates.iter().find(|&&i| self.bundled[i].weight.0 == best).unwrap();
                    let (tf, data) = (self.bundled[i].typeface.clone(), self.bundled[i].data);
                    found = Some(self.add_face(tf, Some((data, 0)), None, weight, italic));
                }
            }
        } else {
            let sys = generic(&lower).unwrap_or(name.trim());
            let style = FontStyle::new(Weight::from(weight as i32), Width::NORMAL, if italic { Slant::Italic } else { Slant::Upright });
            if let Some(tf) = self.mgr.match_family_style(sys, style) {
                // DirectWrite answers with a default face for names it does not know: accept only a real match.
                if tf.family_name().eq_ignore_ascii_case(sys) || tf.new_family_name_iterator().any(|n| n.string.eq_ignore_ascii_case(sys)) {
                    // Windows makes up a bold or slanted face when the family has none. Chrome works from the
                    // real face and thickens or slants it itself, which looks different, so ask again for the
                    // face the file really holds.
                    let mut tf = tf;
                    if let Some((w, slanted)) = file_style(&tf) {
                        let got = tf.font_style();
                        if (*got.weight() - w).abs() > 50 || (got.slant() != Slant::Upright) != slanted {
                            let real = FontStyle::new(Weight::from(w), Width::NORMAL, if slanted { Slant::Italic } else { Slant::Upright });
                            if let Some(plain) = self.mgr.match_family_style(sys, real) {
                                tf = plain;
                            }
                        }
                    }
                    found = Some(self.add_face(tf, None, None, weight, italic));
                }
            }
        }
        self.face_keys.insert(key, found);
        found
    }

    /// Registers a font (CSS family list, weight, slant, size in px) and returns its id.
    pub fn resolve(&mut self, families: &str, weight: u16, italic: bool, size: f32) -> u32 {
        let key = format!("{families}|{weight}|{italic}|{size}");
        if let Some(&id) = self.spec_keys.get(&key) {
            return id;
        }
        let mut chain = Vec::new();
        for name in families.split('\n') {
            if let Some(f) = self.family_face(name, weight, italic) {
                if !chain.contains(&f) {
                    chain.push(f);
                }
            }
        }
        if chain.is_empty() {
            // None of the names is a font this PC has: Chrome then writes in its standard font.
            chain.extend(self.family_face("Times New Roman", weight, italic));
        }
        let id = self.specs.len() as u32;
        self.specs.push(Spec { chain, size, weight, italic });
        self.spec_keys.insert(key, id);
        id
    }

    fn sk_font(&self, face: usize, size: f32) -> Font {
        let f = &self.faces[face];
        let mut font = Font::from_typeface(f.typeface.clone(), size);
        // What Chrome asks for on Windows: glyphs placed at fractions of a pixel, the font's own hinting, and
        // LCD-style smoothing, which Skia turns into plain gray smoothing because a canvas has no pixel layout.
        font.set_subpixel(true);
        font.set_edging(Edging::SubpixelAntiAlias);
        font.set_hinting(FontHinting::Normal);
        if f.embolden {
            font.set_embolden(true);
        }
        if f.skew {
            font.set_skew_x(-0.25);
        }
        font
    }

    fn face_for(&mut self, spec: u32, c: char, emoji: bool) -> Option<usize> {
        let (weight, italic) = (self.specs[spec as usize].weight, self.specs[spec as usize].italic);
        let has = |faces: &Vec<Face>, i: usize| faces[i].typeface.unichar_to_glyph(c as i32) != 0;
        if emoji {
            if let Some(e) = self.family_face("Segoe UI Emoji", weight, italic) {
                if has(&self.faces, e) {
                    return Some(e);
                }
            }
        }
        for k in 0..self.specs[spec as usize].chain.len() {
            let i = self.specs[spec as usize].chain[k];
            if has(&self.faces, i) {
                return Some(i);
            }
        }
        if let Some(hit) = self.char_fallback.get(&(c as u32, weight, italic)) {
            return *hit;
        }
        // Not in the fonts that were asked for: the Segoe UI fonts in the order Chrome tries them, then whatever
        // font Windows itself suggests for this character.
        let mut found = None;
        let math = matches!(c as u32, 0x27C0..=0x27EF | 0x2980..=0x2AFF | 0x1D400..=0x1D7FF);
        for name in [if math { "Cambria Math" } else { "Segoe UI" }, "Segoe UI", "Segoe UI Symbol", "Segoe UI Emoji"] {
            if let Some(i) = self.family_face(name, weight, italic) {
                if has(&self.faces, i) {
                    found = Some(i);
                    break;
                }
            }
        }
        if found.is_none() {
            let style = FontStyle::new(Weight::from(weight as i32), Width::NORMAL, if italic { Slant::Italic } else { Slant::Upright });
            found = self.mgr.match_family_style_character("", style, &["en-US"], c as i32).filter(|tf| tf.unichar_to_glyph(c as i32) != 0).map(|tf| {
                let key = format!("{}|{weight}|{italic}", tf.family_name().to_lowercase());
                match self.face_keys.get(&key) {
                    Some(Some(i)) => *i,
                    _ => {
                        let i = self.add_face(tf, None, None, weight, italic);
                        self.face_keys.insert(key, Some(i));
                        i
                    }
                }
            });
        }
        self.char_fallback.insert((c as u32, weight, italic), found);
        found
    }

    pub fn shape(&mut self, spec: u32, text: &str, letter_spacing: f32) -> Rc<Shaped> {
        if spec as usize >= self.specs.len() {
            return Rc::new(Shaped { blob: None, width: 0.0, ink: Rect::new_empty() });
        }
        let cacheable = letter_spacing == 0.0;
        if cacheable {
            if let Some(hit) = self.shaped.get(&(spec, text.to_string())) {
                return hit.clone();
            }
        }
        let size = self.specs[spec as usize].size;
        let primary = self.specs[spec as usize].chain.first().copied();
        // Split into runs that share a face.
        let mut runs: Vec<(Option<usize>, usize, usize)> = Vec::new();
        let chars: Vec<(usize, char)> = text.char_indices().collect();
        for (k, &(at, c)) in chars.iter().enumerate() {
            let end = at + c.len_utf8();
            let face = if joins_previous(c) && !runs.is_empty() {
                runs.last().unwrap().0
            } else {
                let emoji = chars.get(k + 1).is_some_and(|n| n.1 == '\u{fe0f}') || matches!(c as u32, 0x1F000..=0x1FAFF);
                self.face_for(spec, c, emoji).or(primary)
            };
            match runs.last_mut() {
                Some(r) if r.0 == face => r.2 = end,
                _ => runs.push((face, at, end)),
            }
        }
        let mut builder = TextBlobBuilder::new();
        let (mut pen, mut any) = (0.0f32, false);
        let mut ink = Rect::new_empty();
        for (face, a, b) in runs {
            let Some(fi) = face else { continue };
            let font = self.sk_font(fi, size);
            let f = &self.faces[fi];
            let scale = size / f.upem;
            let piece = &text[a..b];
            let (glyphs, pos): (Vec<GlyphId>, Vec<Point>) = if let Some(rb) = f.rb.as_ref() {
                let mut buf = rustybuzz::UnicodeBuffer::new();
                buf.push_str(piece);
                buf.guess_segment_properties();
                let out = rustybuzz::shape(rb, &[], buf);
                let (infos, places) = (out.glyph_infos(), out.glyph_positions());
                let mut glyphs = Vec::with_capacity(infos.len());
                let mut pos = Vec::with_capacity(infos.len());
                for (n, (info, p)) in infos.iter().zip(places).enumerate() {
                    glyphs.push(info.glyph_id as GlyphId);
                    pos.push(Point::new(pen + p.x_offset as f32 * scale, -(p.y_offset as f32) * scale));
                    pen += p.x_advance as f32 * scale;
                    if letter_spacing != 0.0 && infos.get(n + 1).is_none_or(|next| next.cluster != info.cluster) {
                        pen += letter_spacing;
                    }
                }
                (glyphs, pos)
            } else {
                // No font tables to shape with: place the glyphs by their plain advances.
                let glyphs = font.str_to_glyphs_vec(piece);
                let mut widths = vec![0.0; glyphs.len()];
                font.get_widths(&glyphs, &mut widths);
                let pos = widths.iter().map(|w| { let p = Point::new(pen, 0.0); pen += w + letter_spacing; p }).collect();
                (glyphs, pos)
            };
            if glyphs.is_empty() {
                continue;
            }
            let mut bounds = vec![Rect::new_empty(); glyphs.len()];
            font.get_bounds(&glyphs, &mut bounds, None);
            for (r, p) in bounds.iter().zip(&pos) {
                if !r.is_empty() {
                    let r = r.with_offset(*p);
                    ink = if ink.is_empty() { r } else { Rect::join2(ink, r) };
                }
            }
            let (g, p) = builder.alloc_run_pos(&font, glyphs.len(), None);
            g.copy_from_slice(&glyphs);
            p.copy_from_slice(&pos);
            any = true;
        }
        let shaped = Rc::new(Shaped { blob: if any { builder.make() } else { None }, width: pen, ink });
        if cacheable {
            if self.shaped.len() > 6000 {
                self.shaped.clear();
            }
            self.shaped.insert((spec, text.to_string()), shaped.clone());
        }
        shaped
    }

    /// Font-wide metrics of the first face in the list, as Chrome reports them.
    pub fn metrics(&mut self, spec: u32) -> Metrics {
        if let Some(m) = self.metrics.get(&spec) {
            return *m;
        }
        let mut m = Metrics::default();
        if let Some(s) = self.specs.get(spec as usize) {
            if let Some(&fi) = s.chain.first() {
                let font = self.sk_font(fi, s.size);
                let (_, fm) = font.metrics();
                m.ascent = (-fm.ascent).round();
                m.descent = fm.descent.round();
                let (ta, td) = self.faces[fi].typo.filter(|t| t.0 > 0.0 && t.0 + t.1 > 0.0).unwrap_or((m.ascent.max(0.01), m.descent.max(0.0)));
                // The em box: the typographic ascent and descent scaled to add up to the font size, in 1/64 px steps.
                m.em_ascent = (ta * s.size / (ta + td) * 64.0).round() / 64.0;
                m.em_descent = (s.size * 64.0).round() / 64.0 - m.em_ascent;
                m.hanging = m.ascent * 0.8;
            }
        }
        self.metrics.insert(spec, m);
        m
    }
}

/// Weight and slant as the font file's OS/2 table gives them.
fn file_style(tf: &Typeface) -> Option<(i32, bool)> {
    let os2 = tf.copy_table_data(u32::from_be_bytes(*b"OS/2"))?;
    let b = os2.as_bytes();
    if b.len() < 64 {
        return None;
    }
    let weight = u16::from_be_bytes([b[4], b[5]]) as i32;
    let selection = u16::from_be_bytes([b[62], b[63]]);
    Some((weight, selection & 0x201 != 0))
}
