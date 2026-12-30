import { readFileSync } from 'node:fs';

const raw = JSON.parse(readFileSync(new URL('./moderator-commands.json', import.meta.url), 'utf8'));
const immutable = value => {
    if (value && typeof value === 'object') {
        Object.values(value).forEach(immutable);
        Object.freeze(value);
    }
    return value;
};
export const moderatorCommandCatalog = immutable(raw);

// Metadata is not authority. Use the authenticated active host's reported mask
// only, and let in-game !commands provide the definitive role/phase availability.
export function describeModeratorCommands(host = {}) {
    const { commandMask, mode, matchChat } = host ?? {};
    const maskKnown = Number.isInteger(commandMask) && commandMask >= 0 &&
        commandMask <= moderatorCommandCatalog.maxCommandMask;
    const normalizedMode = typeof mode === 'string' && mode.startsWith('duels-') ? 'duels' : mode;
    const mask = maskKnown ? commandMask : 0;
    return {
        maskKnown,
        commands: moderatorCommandCatalog.commands.filter(command =>
            (!command.capability || (mask & command.capability) !== 0) &&
            (!command.modes || command.modes.includes(normalizedMode)) &&
            (!command.matchOnly || matchChat === true))
    };
}

const reservedBangAliases = new Set(moderatorCommandCatalog.commands.flatMap(command => command.aliases));

// Host reserves exactly these authoritative bang aliases, not slash or av_ names.
export function isReservedModeratorChatAlias(value) {
    if (typeof value !== 'string') return false;
    const alias = value.trim();
    return /^![a-zA-Z0-9_]+$/u.test(alias) && reservedBangAliases.has(alias.toLowerCase());
}

const byName = new Map(moderatorCommandCatalog.commands.flatMap(command =>
    [command.name, ...command.aliases].map(name => [name, command])));
const length = text => Array.from(text).length;
const safeText = (value, label, maximum) => {
    if (typeof value !== 'string' || !value.trim() ||
        /[\p{C}\u2028\u2029]/u.test(value) || length(value.trim()) > maximum) {
        throw new RangeError('Invalid ' + label);
    }
    return value.trim();
};
const playerRef = value => {
    const player = safeText(value, 'player reference', 24);
    if (player.includes('"')) throw new RangeError('Use #session for a name containing quotes');
    if (player.startsWith('#') && !/^#[0-9]+$/u.test(player))
        throw new RangeError('Invalid #session reference');
    return /\s/u.test(player) ? '"' + player + '"' : player;
};

const muteDuration = (value, param) => {
    const input = safeText(value, param.name, 6).toLowerCase();
    const match = /^(\d{1,5})([smh])$/u.exec(input);
    const seconds = match && Number(match[1]) * { s: 1, m: 60, h: 3600 }[match[2]];
    if (!seconds || seconds < param.minimumSeconds || seconds > param.maximumSeconds)
        throw new RangeError('Mute duration must be 1m–24h');
    return input;
};

// This generates ordinary chat text only. It does not send, authenticate,
// grant permissions or perform a privileged command through the guest ABI.
export function formatModeratorCommand(name, args = {}) {
    if (typeof name !== 'string' || !args || typeof args !== 'object' || Array.isArray(args))
        throw new TypeError('Invalid command or arguments');
    const command = byName.get(name.trim().toLowerCase());
    if (!command) throw new RangeError('Unsupported moderator command');
    if (Object.keys(args).some(key => !command.parameters.some(param => param.name === key)))
        throw new TypeError('Unexpected argument');
    const output = [command.aliases[0]];
    for (const param of command.parameters) {
        let value = Object.hasOwn(args, param.name) ? args[param.name] : undefined;
        // Explicit default separates a mute reason beginning with digits from a duration.
        if (param.format === 'mute-duration' && value === undefined && Object.hasOwn(args, 'reason') && args.reason !== undefined)
            value = param.default;
        if (value === undefined) {
            if (param.required) throw new TypeError('Missing ' + param.name);
            continue;
        }
        output.push(param.format === 'player-reference' ? playerRef(value) :
            param.format === 'mute-duration' ? muteDuration(value, param) :
                safeText(value, param.name, param.maxCharacters ?? 100));
    }
    const text = output.join(' ');
    if (length(text) > 500) throw new RangeError('Moderator command exceeds the chat limit');
    return text;
}
