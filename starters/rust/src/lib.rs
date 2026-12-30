#![cfg_attr(target_arch = "wasm32", no_std)]

extern crate alloc;
use alloc::{string::String, vec::Vec};
use core::sync::atomic::{AtomicBool, Ordering};

#[cfg(target_arch = "wasm32")]
#[global_allocator]
static ALLOC: dlmalloc::GlobalDlmalloc = dlmalloc::GlobalDlmalloc;

// On wasip2 the standard library normally supplies the canonical ABI allocator.
#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
unsafe extern "C" fn cabi_realloc(ptr: *mut u8, old: usize, align: usize, new: usize) -> *mut u8 {
    use alloc::alloc::{Layout, alloc, handle_alloc_error, realloc};
    let layout = Layout::from_size_align(new, align).unwrap();
    if new == 0 {
        assert_eq!(old, 0);
        return align as *mut u8;
    }
    // The component adapter passes either a fresh request or an allocation of this exact layout.
    let out = if old == 0 {
        unsafe { alloc(layout) }
    } else {
        unsafe { realloc(ptr, Layout::from_size_align(old, align).unwrap(), new) }
    };
    if out.is_null() {
        handle_alloc_error(layout)
    }
    out
}

#[cfg(target_arch = "wasm32")]
#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

#[cfg(not(feature = "external-rule"))]
wit_bindgen::generate!({
    path: "../../wit/aimval",
    world: "server-mod",
    generate_all,
});

#[cfg(feature = "external-rule")]
wit_bindgen::generate!({
    path: "../../wit/aimval",
    inline: "
        package aimval:starter;
        world relay {
            include aimval:core/server-mod@0.1.0;
            import toggle: func(enabled: bool) -> bool;
            import cancel: func(enabled: bool, headshot: bool) -> bool;
        }
    ",
    world: "relay",
    generate_all,
});

use aimval::core::{
    bus::{self, Hook, Outcome},
    commands,
    handles::{EntityHandle, PlayerHandle},
    types::{Fault, Message, Value},
};
use exports::aimval::core::{
    lifecycle,
    server_events::{self, Damage, Decision, Shot},
};

struct Headshot;
static ENABLED: AtomicBool = AtomicBool::new(true);

impl lifecycle::Guest for Headshot {
    fn on_load(_: bool) -> Result<(), Fault> {
        commands::register(
            "av_headshot",
            &["!headshot".into(), "/headshot".into()],
            &[],
            "headshot.toggle",
        )?;
        bus::subscribe(Hook::DamagePre, 0)
    }
    fn on_enable() -> Result<(), Fault> {
        ENABLED.store(true, Ordering::Relaxed);
        Ok(())
    }
    fn on_disable() {}
}

#[cfg(not(feature = "external-rule"))]
fn toggle(enabled: bool) -> bool {
    !enabled
}

#[cfg(not(feature = "external-rule"))]
fn cancel(enabled: bool, headshot: bool) -> bool {
    enabled && !headshot
}

fn damage(headshot: bool, amount: f32) -> Decision {
    if cancel(ENABLED.load(Ordering::Relaxed), headshot) {
        Decision {
            flow: Outcome::Stop,
            amount: 0.0,
        }
    } else {
        Decision {
            flow: Outcome::Continue,
            amount,
        }
    }
}

impl server_events::Guest for Headshot {
    fn on_command(_: Option<PlayerHandle>, command: String, args: Vec<Value>) -> String {
        if !matches!(command.as_str(), "av_headshot" | "!headshot" | "/headshot")
            || !args.is_empty()
        {
            return "Usage: av_headshot".into();
        }
        let enabled = toggle(ENABLED.load(Ordering::Relaxed));
        ENABLED.store(enabled, Ordering::Relaxed);
        if enabled {
            "Headshots only on".into()
        } else {
            "Headshots only off".into()
        }
    }

    fn on_damage_pre(event: Damage) -> Decision {
        damage(event.headshot, event.amount)
    }

    fn on_tick(_: u64) {}
    fn on_timer(_: u32) {}
    fn on_fire(_: Shot) -> Outcome {
        Outcome::Continue
    }
    fn on_alt_fire(_: Shot) -> Outcome {
        Outcome::Continue
    }
    fn on_reload(_: PlayerHandle, _: String) -> Outcome {
        Outcome::Continue
    }
    fn on_pickup_touch(_: PlayerHandle, _: EntityHandle) -> Outcome {
        Outcome::Continue
    }
    fn on_player_interact(_: PlayerHandle, _: EntityHandle) -> Outcome {
        Outcome::Continue
    }
    fn on_join(_: PlayerHandle) {}
    fn on_leave(_: PlayerHandle) {}
    fn on_spawn(_: EntityHandle) {}
    fn on_death(_: EntityHandle, _: Option<PlayerHandle>) {}
    fn on_round_start() {}
    fn on_round_end() {}
    fn on_map_change(_: String) {}
    fn on_entity_update(_: EntityHandle, _: String) {}
    fn on_custom(_: Message) -> Outcome {
        Outcome::Continue
    }
    fn on_packet(_: PlayerHandle, _: Message) {}
}

export!(Headshot);

#[test]
fn command_toggles_body_damage() {
    use server_events::Guest;
    ENABLED.store(true, Ordering::Relaxed);
    assert_eq!(
        Headshot::on_command(None, "unknown".into(), Vec::new()),
        "Usage: av_headshot"
    );
    assert_eq!(
        Headshot::on_command(None, "/headshot".into(), alloc::vec![Value::Text("unexpected".into())]),
        "Usage: av_headshot"
    );
    let blocked = damage(false, 35.0);
    assert_eq!(blocked.flow, Outcome::Stop);
    assert_eq!(blocked.amount, 0.0);
    assert_eq!(damage(true, 140.0).amount, 140.0);
    assert_eq!(
        Headshot::on_command(None, "av_headshot".into(), Vec::new()),
        "Headshots only off"
    );
    assert_eq!(damage(false, 35.0).amount, 35.0);
    assert_eq!(
        Headshot::on_command(None, "!headshot".into(), Vec::new()),
        "Headshots only on"
    );
    assert_eq!(damage(false, 35.0).flow, Outcome::Stop);
    assert_eq!(
        Headshot::on_command(None, "/headshot".into(), Vec::new()),
        "Headshots only off"
    );
    <Headshot as lifecycle::Guest>::on_enable().unwrap();
    assert_eq!(damage(false, 35.0).flow, Outcome::Stop);
}
