import { SelectPrompt, TextPrompt, isCancel } from '@clack/core';
import color from 'picocolors';
import learnlib from "@siemsiem/learnlib";
import list from "../list.json"

const l = new learnlib(list.list.listItems)
var UAG = '';

/**
 * Render a simple bordered card around given lines.
 * content: array of lines to show (will be wrapped/padded)
 * width: minimum inner width of the card
 */
function makeCard(content: string[], width = 56, padding = 1) {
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
function renderOptions(options: { value: string; label: string }[], cursor?: number) {
    return options.map((option, index) => {
        const isFocused = (cursor ?? 0) === index;
        if (isFocused) {
            return `${color.cyan('❯')} ${color.bgCyan(color.black(option.label))} \n`;
        } else {
            return `  ${color.gray(option.label)}\n`;
        }
    }).join('');
}

async function ask() {
    console.clear()
    const prompt = new TextPrompt({
        validate: (val) => (val && String(val).trim().length > 0) ? undefined : 'Je moet antwoorden',
        render() {
            const value = this.value ?? '';
            const cursor = this.cursor ?? 0;
            const error = this.error;

            let output = '\n';

            output += l.getState().currentItem.vraag + '\n\n';

            // Small hint line
            // output += `${color.dim('Typ je antwoord en druk Enter om te bevestigen.')}\n\n`;

            // Show placeholder when empty, otherwise show input with a visible cursor
            const hasValue = String(value ?? '').length > 0;
            const visibleInput = hasValue
                ? value.slice(0, cursor) + color.bgCyan(' ') + value.slice(cursor)
                : color.dim('<jouw antwoord hier>');

            output += `${color.cyan(visibleInput)} \n`;

            if (error) {
                output += `  ${color.red(`⚠️  ${error}`)}\n`;
            }

            return makeCard(output.split("\n"));
        }
    })
    const uhauhf = await prompt.prompt();
    if (isCancel(uhauhf)) {
        console.log(color.yellow('\nSession aborted.'));
        process.exit(0);
    }
    return uhauhf as string
}
async function validate(uAntwoord: string) {
    UAG = uAntwoord
    const isGoed = l.checkAnswer(l.getState().currentItem.antwoord, UAG);
    if (isGoed) {
        await correct();
        l.answer(UAG);
    } else {
        await incorrect();
    };
}
async function incorrect() {
    console.clear()
    const prompt = new SelectPrompt({
        options: [{ value: 'next', label: 'Volgende' }, { value: 'goed', label: 'Reken goed' }],
        render() {
            let output = '';

            output += `\n${color.bgRed(color.black('FOUT!'))}\n\n`;
            output += `${color.gray('Vraag:')}     ${color.bold(l.getState().currentItem.vraag)}\n`;
            output += `${color.gray('Antwoord:')}     ${color.bold(l.getState().currentItem.antwoord)}\n`;
            output += `${color.gray('Jouw antwoord:')} ${color.red(UAG || l.getState().currentItem.vraag)}\n\n`;

            output += renderOptions(this.options, this.cursor);

            return makeCard(output.split("\n"));
        },
    })

    const aoiafo = await prompt.prompt()

    if (isCancel(aoiafo)) {
        console.log(color.yellow('\nSession aborted.'));
        process.exit(0);
    }

    if (aoiafo == "goed") {
        l.answer(UAG, true);
        await correct();
    } else {
        l.answer(UAG)
    }
}

async function correct() {
    console.clear()
    const prompt = new SelectPrompt({
        options: [{ value: 'next', label: 'Volgende' }],
        render() {
            let output = '\n';

            output += `${color.bgGreen(color.black('Correct!'))}\n\n`;

            // 2. Clear recap of the card data
            output += `${color.gray('Vraag:')}     ${color.bold(l.getState().currentItem.vraag)}\n`;
            output += `${color.gray('Antwoord:')}     ${color.bold(l.getState().currentItem.antwoord)}\n`;
            output += `${color.gray('Jouw antwoord:')} ${color.green(UAG || l.getState().currentItem.vraag)}\n\n`;

            output += renderOptions(this.options, this.cursor);

            return makeCard(output.split("\n"));
        },
    })

    const result = await prompt.prompt();
    if (isCancel(result)) {
        console.log(color.yellow('\nSession aborted.'));
        process.exit(0);
    }
}
async function klaar() {
    console.clear()
    const prompt = new SelectPrompt({
        options: [{ value: 'next', label: 'Reshuffle' }, { value: 'exit', label: 'Exit' }],
        render() {
            let output = '\n';

            output += `${color.bgGreen(color.black('Klaar!'))}\n${color.dim("Wat nu?")}\n\n`;

            output += renderOptions(this.options, this.cursor);

            return makeCard(output.split("\n"));
        },
    })

    const result = await prompt.prompt();
    if (isCancel(result)) {
        console.log(color.yellow('\nSession aborted.'));
        process.exit(0);
    }
    if (result == "next") {
        l.reshuffle();
    } else if (result == "exit") {
        console.clear();
        console.log(color.blue("Zie je later!"))
        process.exit(0)
    }
}
while (true) {
    while (l.getState().wachtrij.length != 0) {
        await validate(await ask())
    }
    await klaar()
}