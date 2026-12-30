import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moderatorCommandCatalog as catalog, describeModeratorCommands, formatModeratorCommand, isReservedModeratorChatAlias } from './moderator-commands.mjs';

const argsFor = name => ({
    map: { map: 'Ascent' },
    kick: { player: 'Test Player', reason: 'Repeated disruption' },
    warn: { player: 'Test Player', message: 'Please stop' },
    mute: { player: '#2', duration: '10m', reason: 'Repeated disruption' },
    unmute: { player: '#2' },
    tp: { player: 'me', target: '#3' }
})[name] ?? {};

test('catalog aliases are unique and build only ordinary chat text', () => {
    const aliases = catalog.commands.flatMap(command => command.aliases);
    assert.equal(new Set(aliases).size, aliases.length);
    assert.equal(catalog.schemaVersion, 1);
    assert.equal(catalog.sdk, 'aimval:core@0.1.0');
    assert(Object.isFrozen(catalog.commands));
    for (const command of catalog.commands) {
        if (command.capability) assert(Object.values(catalog.capabilities).includes(command.capability));
        for (const alias of command.aliases) {
            assert(isReservedModeratorChatAlias(alias));
            assert(isReservedModeratorChatAlias('  ' + alias.toUpperCase() + '  '));
            assert(!isReservedModeratorChatAlias('/' + alias.slice(1)));
            assert(!isReservedModeratorChatAlias('av_' + alias.slice(1)));
            assert(!isReservedModeratorChatAlias(alias + '_custom'));
            assert.equal(formatModeratorCommand(alias, argsFor(command.name)),
                formatModeratorCommand(command.name, argsFor(command.name)));
        }
    }
    for (const alias of ['!headshot', '!noclip', '!!map', '!map other'])
        assert(!isReservedModeratorChatAlias(alias));
    assert.equal(formatModeratorCommand(' !RR '), '!restart');
    assert.equal(formatModeratorCommand('kick', { player: 'Test Player', reason: 'Repeated disruption' }),
        '!kick "Test Player" Repeated disruption');
    assert.equal(formatModeratorCommand('kick', { player: '#123' }), '!kick #123');
    assert.equal(formatModeratorCommand('mute', { player: '#123', reason: '123 spam' }), '!mute #123 10m 123 spam');
    assert.equal(formatModeratorCommand('mute', { player: '#123', duration: '24H' }), '!mute #123 24h');
    assert.equal(formatModeratorCommand('mute', { player: '#123' }), '!mute #123');
    assert(formatModeratorCommand('warn', { player: 'Test Player', message: 'Please stop' }).startsWith('!warn "Test Player"'));
    assert.equal(formatModeratorCommand('tp', { player: 'me', target: '#3' }), '!tp me #3');
});

test('legacy and invalid masks never imply native action capability', () => {
    for (const commandMask of [undefined, null, -1, '15', 1.5, catalog.maxCommandMask + 1, NaN]) {
        const result = describeModeratorCommands({ commandMask, mode: 'duels' });
        assert.equal(result.maskKnown, false);
        assert(result.commands.every(command => command.capability === 0));
    }
    assert(!describeModeratorCommands({ commandMask: 16, mode: 'practice' }).commands.some(command => command.name === 'tp'));
    assert(!describeModeratorCommands({ commandMask: 16, mode: 'practice', matchChat: false }).commands.some(command => command.name === 'tp'));
    assert(describeModeratorCommands({ commandMask: 16, mode: 'practice', matchChat: true }).commands.some(command => command.name === 'tp'));
    assert(!describeModeratorCommands({ commandMask: 16, mode: 'duels', matchChat: true }).commands.some(command => command.name === 'tp'));
    for (let mask = 0; mask <= catalog.maxCommandMask; ++mask) {
        const result = describeModeratorCommands({ commandMask: mask, mode: 'duels' });
        assert.equal(result.maskKnown, true);
        assert.deepEqual(result.commands.map(command => command.name),
            catalog.commands.filter(command => (!command.capability || (mask & command.capability)) &&
                (!command.modes || command.modes.includes('duels')) && !command.matchOnly).map(command => command.name));
    }
});

test('formatter rejects unknown commands, injected text and invalid arguments', () => {
    assert.throws(() => formatModeratorCommand('unknown'));
    assert.throws(() => formatModeratorCommand('noclip'));
    assert.throws(() => formatModeratorCommand('kick', {}));
    assert.throws(() => formatModeratorCommand('kick', { player: '#bad' }));
    assert.throws(() => formatModeratorCommand('kick', { player: 'Other" User' }));
    assert.throws(() => formatModeratorCommand('kick', { player: 'A\nB' }));
    assert.throws(() => formatModeratorCommand('kick', { player: 'Test', reason: 'x'.repeat(301) }));
    assert.throws(() => formatModeratorCommand('map', { map: 'Ascent\n!restart' }));
    assert.throws(() => formatModeratorCommand('help', { player: 'Test' }));
    for (const duration of ['59s', '25h', 'none', '1.5h', '0m', '86401s'])
        assert.throws(() => formatModeratorCommand('mute', { player: '#1', duration }));
    assert.throws(() => formatModeratorCommand('warn', { player: '#1', message: 'x'.repeat(241) }));
});
