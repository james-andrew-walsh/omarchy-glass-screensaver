//! ttfx in a browser: start an effect over some text, step it, read the grid.
//!
//! Plain C exports and one shared buffer, so there is no binding generator. JavaScript writes
//! `effect \n text` into the input buffer, calls `start`, then `step` once per tick. Each step
//! fills the cell buffer: eight 32-bit values per character on screen (see `CELL`).
use clap::Parser;
use ttfx::cli::Cli;
use ttfx::engine::ctx::{Clock, EngineCtx};
use ttfx::engine::effect::Effect;
use ttfx::engine::terminal::TerminalConfig;
use ttfx::utils::rng::Rng;

/// column, row (from the top), sub-cell x, sub-cell y (up), symbol, rgb, layer, id
const CELL: usize = 8;

struct Run { ctx: EngineCtx, effect: Box<dyn Effect>, cells: Vec<u32> }
static mut RUN: Option<Run> = None;
static mut INPUT: Vec<u8> = Vec::new();

#[allow(static_mut_refs)]
#[no_mangle]
pub extern "C" fn input(len: usize) -> *mut u8 {
    unsafe { INPUT = vec![0; len]; INPUT.as_mut_ptr() }
}

/// 0 when the effect is running, 1 when the name or the text was refused.
#[allow(static_mut_refs)]
#[no_mangle]
pub extern "C" fn start(seed: u32, fps: u32, cols: u32, rows: u32) -> u32 {
    let raw = unsafe { String::from_utf8_lossy(&INPUT).into_owned() };
    let Some((command, text)) = raw.split_once('\n') else { return 1 };
    let args = std::iter::once("ttfx").chain(command.split_whitespace());
    let Ok(cli) = Cli::try_parse_from(args) else { return 1 };
    let config = TerminalConfig {
        frame_rate: fps as i64,
        canvas_width: cols as i64,
        canvas_height: rows as i64,
        ignore_terminal_dimensions: true,
        ..cli.terminal_config()
    };
    let Some(effect) = cli.effect else { return 1 };
    let clock = Clock::virtual_with_frame_rate(fps as i64);
    let Ok(mut ctx) = EngineCtx::new(text, config, Rng::seeded(seed as u64), clock) else { return 1 };
    let mut effect = effect.build_effect();
    if effect.build(&mut ctx).is_err() { return 1 }
    unsafe { RUN = Some(Run { ctx, effect, cells: Vec::new() }) };
    0
}

/// Advance one frame. The number of cells written, or -1 once the effect has finished (the
/// last grid stays readable).
#[allow(static_mut_refs)]
#[no_mangle]
pub extern "C" fn step() -> i32 {
    let Some(run) = (unsafe { RUN.as_mut() }) else { return -1 };
    if run.effect.next_frame(&mut run.ctx).is_none() { return -1 }
    let term = &run.ctx.terminal;
    run.cells.clear();
    for ch in &term.arena {
        if !ch.is_visible { continue }
        let at = ch.motion.current_coord;
        let (row, col) = (at.row + term.canvas_row_offset, at.column + term.canvas_column_offset);
        if row < term.visible_bottom || row > term.visible_top || col < term.visible_left || col > term.visible_right { continue }
        let v = &ch.animation.current_character_visual;
        let symbol = v.symbol.chars().next().map_or(0, |c| c as u32);
        if symbol <= 32 { continue }
        let rgb = v.colors.as_ref().and_then(|c| c.fg_color.as_ref()).map_or(0xffff_ffff, |c| {
            let (r, g, b) = c.rgb_ints();
            (r as u32) << 16 | (g as u32) << 8 | b as u32
        });
        let (sx, sy) = ch.motion.sub_cell();
        run.cells.extend_from_slice(&[
            (col - 1) as u32, (term.visible_top - row) as u32,
            (sx as f32).to_bits(), (sy as f32).to_bits(),
            symbol, rgb, ch.layer as u32, ch.character_id,
        ]);
    }
    (run.cells.len() / CELL) as i32
}

#[allow(static_mut_refs)]
#[no_mangle]
pub extern "C" fn cells() -> *const u32 {
    unsafe { RUN.as_ref().map_or(std::ptr::null(), |r| r.cells.as_ptr()) }
}
