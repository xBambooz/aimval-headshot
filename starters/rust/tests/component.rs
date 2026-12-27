use wit_component::{DecodedWasm, decode};

#[test]
fn check_release_component() {
    let bytes = std::fs::read("target/wasm32-wasip2/release/headshot.wasm")
        .expect("Run cargo build --release --target wasm32-wasip2 first");
    let DecodedWasm::Component(resolve, id) = decode(&bytes).unwrap() else {
        panic!("expected an executable component")
    };
    let world = &resolve.worlds[id];
    for (items, expected) in [
        (&world.imports, &["bus", "commands", "handles", "types"][..]),
        (&world.exports, &["lifecycle", "server-events"][..]),
    ] {
        let mut names: Vec<_> = items
            .keys()
            .map(|key| resolve.name_world_key(key))
            .collect();
        names.sort();
        assert_eq!(
            names,
            expected
                .iter()
                .map(|name| format!("aimval:core/{name}@0.1.0"))
                .collect::<Vec<_>>()
        );
    }
}
