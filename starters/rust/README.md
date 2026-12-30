# Headshots only

Run these commands from `starters/rust` in the SDK checkout.

```sh
rustup target add wasm32-wasip2
sh verify.sh
mkdir -p dist
cp mod.toml dist/
cp target/wasm32-wasip2/release/headshot.wasm dist/server.wasm
aimval-mod-cli pack dist headshot.avmod
```

Keep only `mod.toml` and `server.wasm` in `dist`. The tests check the command, damage rule and compiled component interfaces. The verifier builds the release component in `target/` before running the tests against it.

Body shots deal zero damage until an authorized player uses `!headshot` or `/headshot`. The console command is `av_headshot`. Each invocation toggles the rule. Grant `headshot.toggle` only to players who can change the rule.

The bindings come from `../../wit/aimval`. The guest uses `no_std` to keep WASI out of the component. The host checks command permissions before dispatch.

See the [moderator command SDK reference](../../moderation/README.md) for built-in staff commands, safe chat text helpers, host capability flags, and reserved bang aliases. The headshot mod's own `!headshot` alias is unchanged.
