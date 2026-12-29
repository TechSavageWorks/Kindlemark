//! Opcodes of the drawing command stream, and the kinds of host events.
//! The JS shim reads both tables from the host at start, so the two sides cannot drift apart.

macro_rules! table {
    ($list:ident, $($name:ident),* $(,)?) => {
        #[allow(non_camel_case_types, clippy::upper_case_acronyms)]
        #[repr(u32)]
        #[derive(Clone, Copy, Debug, PartialEq, Eq)]
        enum __Order { $($name),* }
        $(pub const $name: u32 = __Order::$name as u32;)*
        pub const $list: &[(&str, u32)] = &[$((stringify!($name), $name)),*];
    };
}

pub mod op {
    table!(
        OPS,
        NONE,
        TARGET,
        CREATE,
        FREE,
        PATTERN_NEW,
        PATTERN_FREE,
        PATTERN_XFORM,
        SHADER_FREE,
        SAVE,
        RESTORE,
        RESET,
        SET_TRANSFORM,
        FILL_COLOR,
        STROKE_COLOR,
        FILL_GRAD,
        STROKE_GRAD,
        FILL_PATTERN,
        STROKE_PATTERN,
        LINE_WIDTH,
        LINE_CAP,
        LINE_JOIN,
        MITER,
        DASH,
        DASH_OFFSET,
        ALPHA,
        BLEND,
        SMOOTHING,
        QUALITY,
        SHADOW_COLOR,
        SHADOW_BLUR,
        SHADOW_OFF,
        FILTER,
        FONT,
        TEXT_ALIGN,
        TEXT_BASELINE,
        LETTER_SPACING,
        BEGIN_PATH,
        CLOSE_PATH,
        MOVE_TO,
        LINE_TO,
        QUAD_TO,
        CUBIC_TO,
        ARC,
        ARC_TO,
        ELLIPSE,
        RECT,
        ROUND_RECT,
        P_SVG,
        P_PUSH,
        P_POP,
        P2D_BEGIN,
        P2D_END,
        FILL,
        STROKE,
        CLIP,
        FILL_P,
        STROKE_P,
        CLIP_P,
        FILL_RECT,
        STROKE_RECT,
        CLEAR_RECT,
        FILL_TEXT,
        STROKE_TEXT,
        DRAW_IMAGE,
        FILL_SHADER,
    );
}

pub mod ev {
    table!(
        EVENTS,
        NOP,
        RESIZE,
        MOUSE_MOVE,
        MOUSE_BUTTON,
        MOUSE_LEAVE,
        WHEEL,
        KEY,
        TOUCH,
        FOCUS,
        VISIBILITY,
        CLOSE,
        TIMER,
        FRAME_BEGIN,
        FRAME_STEP,
        FRAME_END,
        SETTINGS,
        UPDATE,
    );
}
