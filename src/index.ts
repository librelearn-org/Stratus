import { SelectPrompt, TextPrompt, isCancel } from '@clack/core';
import color from 'picocolors';
import learnlib from "@siemsiem/learnlib";
import { readdir, readFile, stat } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { makeCard, renderOptions } from "./helpers.ts"

function clearScreen() {
    console.clear();
}

async function promptSelect(message: string, options: { value: string; label: string }[], description?: string) {
    clearScreen();

    const prompt = new SelectPrompt({
        options,
        render() {
            const output = [
                '',
                color.bold(message),
                ...(description ? [color.gray(String(description))] : []),
                '',
                ...renderOptions(this.options, this.cursor).split('\n'),
                '',
            ];

            return makeCard(output as string[]);
        },
    });

    const result = await prompt.prompt();
    if (isCancel(result)) {
        console.log(color.yellow('\nSession aborted.'));
        process.exit(0);
    }

    return result as string;
}

async function promptFolderAndChooseFile() {
    console.clear();

    const folderPath = resolve(process.cwd(), 'lijsten');

    try {
        const stats = await stat(folderPath);
        if (!stats.isDirectory()) {
            console.log(color.red('\nOpgegeven pad is geen map: ' + folderPath));
            process.exit(1);
        }
    } catch (err) {
        console.log(color.red('\nMap niet gevonden: ' + folderPath));
        process.exit(1);
    }

    const files = await readdir(folderPath);
    const candidateFiles = files.filter(f => f.endsWith('.json') || f.endsWith('.studygo'));

    if (candidateFiles.length === 0) {
        console.log(color.red('\nGeen JSON of .studygo bestanden gevonden in: ' + folderPath));
        process.exit(1);
    }

    const options = candidateFiles.map(f => ({ value: f, label: f }));

    const chosen = await promptSelect('Kies een bestand uit ./lijsten', options, folderPath);
    const content = await readFile(join(folderPath, chosen), 'utf8');

    if (chosen.endsWith('.studygo')) {
        return parseStudyGo(String(content));
    }

    return JSON.parse(content);
}

function parseStudyGo(content: string) {
    // Very small parser for StudyGo format: alternating line pairs (vraag, antwoord).
    // Ignore empty lines and trim whitespace.
    const lines = String(content)
        .replace(/\r/g, '')
        .split('\n')
        .map(l => l.trim())
        .filter(l => l.length > 0);

    const listItems: { vraag: string; antwoord: string }[] = [];
    for (let i = 0; i < lines.length; i += 2) {
        const vraag = lines[i] ?? '';
        const antwoord = lines[i + 1] ?? '';
        listItems.push({ vraag, antwoord });
    }

    return { list: { listItems } };
}

async function loadConfigOrDefault() {
    try {
        const content = await readFile(resolve(process.cwd(), 'learn.config.json'), 'utf8');
        return JSON.parse(content);
    } catch {
        return {};
    }
}

type LearnRange = {
    start: number;
    end: number;
}

function parseLearnRange(input: string, totalItems: number) {
    const normalized = input.trim().replace(/\s+/g, '');
    const match = normalized.match(/^(\d+)-(\d+)$/);

    if (!match) {
        return 'Gebruik een range zoals 1-10';
    }

    const start = Number(match[1]);
    const end = Number(match[2]);

    if (start < 1 || end < 1) {
        return 'De range moet beginnen bij 1 of hoger';
    }

    if (start > end) {
        return 'Het begin van de range moet kleiner zijn dan het einde';
    }

    if (end > totalItems) {
        return `De range mag niet groter zijn dan ${totalItems}`;
    }

    return { start, end } satisfies LearnRange;
}

async function askLearnRange(totalItems: number) {
    console.clear();
    const prompt = new TextPrompt({
        validate: (val) => {
            const result = parseLearnRange(String(val ?? ''), totalItems);
            return typeof result === 'string' ? result : undefined;
        },
        render() {
            const value = this.value ?? '';
            const cursor = this.cursor ?? 0;
            const error = this.error;

            let output = '\n';

            output += `Welke range wil je leren?\n`;
            output += `${color.dim(`Gebruik een range zoals 1-10. Er zijn ${totalItems} items.`)}\n\n`;

            const hasValue = String(value ?? '').length > 0;
            const visibleInput = hasValue
                ? value.slice(0, cursor) + color.bgCyan(' ') + value.slice(cursor)
                : color.dim('<bijv. 1-10>');

            output += `${color.cyan(visibleInput)} \n`;

            if (error) {
                output += `  ${color.red(`⚠️  ${error}`)}\n`;
            }

            return makeCard(output.split("\n"));
        }
    })

    const response = await prompt.prompt();
    if (isCancel(response)) {
        console.log(color.yellow('\nSession aborted.'));
        process.exit(0);
    }

    const result = parseLearnRange(String(response), totalItems);
    if (typeof result === 'string') {
        console.log(color.yellow('\nSession aborted.'));
        process.exit(0);
    }

    return result;
}

async function askStartMenu() {
    return await promptSelect('Klaar om te starten?', [
        { value: 'start', label: 'Start' },
        { value: 'shuffle', label: 'Shuffle en start' },
    ], 'Je kan de volgorde nu al randomizen.');
}

const list = await promptFolderAndChooseFile();
const cf = await loadConfigOrDefault();

const learnRange = await askLearnRange(list.list.listItems.length);
const selectedItems = list.list.listItems.slice(learnRange.start - 1, learnRange.end);
const l = new learnlib(selectedItems, cf)

const startAction = await askStartMenu();
if (startAction === 'shuffle') {
    l.reshuffle();
}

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
        await correct();
        l.answer(UAG, true);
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