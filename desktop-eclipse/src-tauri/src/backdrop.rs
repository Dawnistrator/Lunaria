use std::mem::size_of;

use mcu_material_color::{DynamicScheme, Hct, MaterialDynamicColors, SchemeTonalSpot};
use serde::{Deserialize, Serialize};
use tauri::WebviewWindow;
use window_vibrancy::{clear_acrylic, clear_mica};
use windows::Win32::Foundation::HWND;
use windows::Win32::Graphics::Dwm::{
    DWMWA_USE_IMMERSIVE_DARK_MODE, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND,
    DwmExtendFrameIntoClientArea, DwmSetWindowAttribute,
};
use windows::Win32::UI::Controls::MARGINS;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct EclipsePalette {
    pub ambient_primary: String,
    pub ambient_secondary: String,
    pub accent: String,
    pub accent_fill: String,
}

impl Default for EclipsePalette {
    fn default() -> Self {
        Self {
            ambient_primary: "#1E2B5C".to_owned(),
            ambient_secondary: "#131B3B".to_owned(),
            accent: "#9AB0FF".to_owned(),
            accent_fill: "#32428A".to_owned(),
        }
    }
}

fn argb_to_hex_rgb(argb: u32) -> String {
    format!(
        "#{:02X}{:02X}{:02X}",
        (argb >> 16) & 0xFF,
        (argb >> 8) & 0xFF,
        argb & 0xFF
    )
}

/// Generates a dark glass Material HCT palette from an optional album cover seed ARGB.
pub fn extract_eclipse_palette(seed_argb: Option<u32>) -> EclipsePalette {
    let Some(seed) = seed_argb else {
        return EclipsePalette::default();
    };
    let base = Hct::from_int(seed);
    if base.chroma() < 8.0 {
        return EclipsePalette::default();
    }

    let scheme_spot = SchemeTonalSpot::new(base, true, 0.0);
    let scheme: &DynamicScheme = &scheme_spot;

    let ambient_primary = Hct::from(base.hue(), base.chroma().clamp(22.0, 52.0), 18.0).to_int();
    let ambient_secondary = Hct::from(base.hue(), base.chroma().clamp(16.0, 42.0), 11.0).to_int();
    let accent = MaterialDynamicColors::primary().get_argb(scheme);
    let accent_fill = MaterialDynamicColors::primary_container().get_argb(scheme);

    EclipsePalette {
        ambient_primary: argb_to_hex_rgb(ambient_primary),
        ambient_secondary: argb_to_hex_rgb(ambient_secondary),
        accent: argb_to_hex_rgb(accent),
        accent_fill: argb_to_hex_rgb(accent_fill),
    }
}

/// Keeps the native window opaque with the Windows dark titlebar and rounded corners.
pub fn apply_window_backdrop(window: &WebviewWindow) {
    let Ok(raw_hwnd) = window.hwnd() else {
        return;
    };
    let hwnd = HWND(raw_hwnd.0 as _);

    unsafe {
        let dark_mode: u32 = 1;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_USE_IMMERSIVE_DARK_MODE,
            (&raw const dark_mode).cast(),
            size_of::<u32>() as u32,
        );

        let corner_pref = DWMWCP_ROUND.0 as u32;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            (&raw const corner_pref).cast(),
            size_of::<u32>() as u32,
        );

        let margins = MARGINS {
            cxLeftWidth: 0,
            cxRightWidth: 0,
            cyTopHeight: 0,
            cyBottomHeight: 0,
        };
        let _ = DwmExtendFrameIntoClientArea(hwnd, &raw const margins);
    }

    let _ = clear_acrylic(window);
    let _ = clear_mica(window);
}
