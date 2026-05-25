import { SelectPrompt, TextPrompt, isCancel } from '@clack/core';
import color from 'picocolors';
import learnlib from "@siemsiem/learnlib";
import list from "../list.json"
import { makeCard,renderOptions } from "./helpers"
import cf from "../learn.config.json"

const l = new learnlib(list.list.listItems, cf)
var UAG = '';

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