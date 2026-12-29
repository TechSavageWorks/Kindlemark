//! Sound: buffers handed over by the minimal AudioContext in the shim are mixed into the default output.

use std::sync::{
    atomic::{AtomicU64, Ordering},
    Arc, Mutex,
};

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};

struct Voice {
    id: u32,
    data: Arc<Vec<Vec<f32>>>,
    /// Source frames advanced per output frame.
    step: f64,
    pos: f64,
    /// Output frames still to wait before it starts.
    wait: u64,
    gain: f32,
    looped: bool,
}

#[derive(Default)]
struct Mixer {
    voices: Vec<Voice>,
}

pub struct Audio {
    _stream: cpal::Stream,
    mixer: Arc<Mutex<Mixer>>,
    frames: Arc<AtomicU64>,
    pub rate: u32,
    next: u32,
}

fn mix(mixer: &Mutex<Mixer>, frames: &AtomicU64, channels: usize, out: &mut [f32]) {
    out.fill(0.0);
    let n = out.len() / channels.max(1);
    if let Ok(mut m) = mixer.lock() {
        for v in m.voices.iter_mut() {
            let len = v.data.first().map_or(0, |c| c.len());
            for f in 0..n {
                if v.wait > 0 {
                    v.wait -= 1;
                    continue;
                }
                if v.pos >= len as f64 {
                    if v.looped && len > 0 { v.pos %= len as f64 } else { break }
                }
                let (i, t) = (v.pos as usize, (v.pos.fract()) as f32);
                for ch in 0..channels {
                    let src = &v.data[ch.min(v.data.len() - 1)];
                    let a = src[i];
                    let b = if i + 1 < len { src[i + 1] } else if v.looped { src[0] } else { 0.0 };
                    out[f * channels + ch] += (a + (b - a) * t) * v.gain;
                }
                v.pos += v.step;
            }
        }
        m.voices.retain(|v| v.looped || v.wait > 0 || v.pos < v.data.first().map_or(0, |c| c.len()) as f64);
    }
    for s in out.iter_mut() {
        *s = s.clamp(-1.0, 1.0);
    }
    frames.fetch_add(n as u64, Ordering::Relaxed);
}

impl Audio {
    pub fn open() -> Option<Audio> {
        let device = cpal::default_host().default_output_device()?;
        let supported = device.default_output_config().ok()?;
        let (rate, channels, format) = (supported.sample_rate().0, supported.channels() as usize, supported.sample_format());
        let config: cpal::StreamConfig = supported.into();
        let mixer = Arc::new(Mutex::new(Mixer::default()));
        let frames = Arc::new(AtomicU64::new(0));
        let (m, fr) = (mixer.clone(), frames.clone());
        let fail = |e| crate::log::warn(&format!("Sound output error: {e}"));
        let stream = match format {
            cpal::SampleFormat::F32 => device.build_output_stream(&config, move |out: &mut [f32], _: &cpal::OutputCallbackInfo| mix(&m, &fr, channels, out), fail, None),
            cpal::SampleFormat::I16 => {
                let mut tmp: Vec<f32> = Vec::new();
                device.build_output_stream(
                    &config,
                    move |out: &mut [i16], _: &cpal::OutputCallbackInfo| {
                        tmp.resize(out.len(), 0.0);
                        mix(&m, &fr, channels, &mut tmp);
                        for (o, s) in out.iter_mut().zip(&tmp) {
                            *o = (s * 32767.0) as i16;
                        }
                    },
                    fail,
                    None,
                )
            }
            cpal::SampleFormat::U16 => {
                let mut tmp: Vec<f32> = Vec::new();
                device.build_output_stream(
                    &config,
                    move |out: &mut [u16], _: &cpal::OutputCallbackInfo| {
                        tmp.resize(out.len(), 0.0);
                        mix(&m, &fr, channels, &mut tmp);
                        for (o, s) in out.iter_mut().zip(&tmp) {
                            *o = ((s * 0.5 + 0.5) * 65535.0) as u16;
                        }
                    },
                    fail,
                    None,
                )
            }
            _ => return None,
        }
        .ok()?;
        stream.play().ok()?;
        Some(Audio { _stream: stream, mixer, frames, rate, next: 1 })
    }

    pub fn time(&self) -> f64 {
        self.frames.load(Ordering::Relaxed) as f64 / self.rate as f64
    }

    pub fn play(&mut self, data: Vec<Vec<f32>>, src_rate: f64, delay: f64, gain: f32, looped: bool, offset: f64) -> u32 {
        let id = self.next;
        self.next += 1;
        if data.is_empty() || data[0].is_empty() || !(src_rate > 0.0) {
            return id;
        }
        let voice = Voice { id, data: Arc::new(data), step: src_rate / self.rate as f64, pos: (offset * src_rate).max(0.0), wait: (delay.max(0.0) * self.rate as f64) as u64, gain, looped };
        if let Ok(mut m) = self.mixer.lock() {
            if m.voices.len() < 64 {
                m.voices.push(voice);
            }
        }
        id
    }

    pub fn stop(&mut self, id: u32) {
        if let Ok(mut m) = self.mixer.lock() {
            m.voices.retain(|v| v.id != id);
        }
    }

    pub fn gain(&mut self, id: u32, gain: f32) {
        if let Ok(mut m) = self.mixer.lock() {
            if let Some(v) = m.voices.iter_mut().find(|v| v.id == id) {
                v.gain = gain;
            }
        }
    }
}
