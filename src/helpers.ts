
import color from 'picocolors';

/**
 * Render a simple bordered card around given lines.
 * content: array of lines to show (will be wrapped/padded)
 * width: minimum inner width of the card
 */
export function makeCard(content: string[], width = 56, padding = 1) {
    const lines = content.map((v) => { return `  ` + v });

    // remove ANSI sequences for correct visible length calculation
    const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

    const inner = Math.max(width, ...lines.map(s => stripAnsi(s).length));

    const horiz = '─'.repeat(inner + padding * 2);
    const top = color.cyan(`╭${horiz}╮`);
    const bottom = color.cyan(`╰${horiz}╯`);

    const body = lines.map(line => {
        const visibleLen = stripAnsi(line).length;
        const spaces = ' '.repeat(Math.max(0, inner - visibleLen));

        // apply bold only to the actual text, keep trailing spaces unstyled
        const textPart = color.bold(line) + spaces;
        return color.cyan('│') + ' '.repeat(padding) + textPart + ' '.repeat(padding) + color.cyan('│');
    }).join('\n');

    return [top, body, bottom].join('\n');
}

// Render the list of options for SelectPrompt renderers
export function renderOptions(options: { value: string; label: string }[], cursor?: number) {
    return options.map((option, index) => {
        const isFocused = (cursor ?? 0) === index;
        if (isFocused) {
            return `${color.cyan('❯')} ${color.bgCyan(color.black(option.label))} \n`;
        } else {
            return `  ${color.gray(option.label)}\n`;
        }
    }).join('');
}