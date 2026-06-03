import { SelectPrompt, TextPrompt, isCancel } from '@clack/core';
import color from 'picocolors';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { makeCard, renderOptions } from './helpers';

export type LearnConfig = {
    staAlternatieveAntwoordenToe?: boolean; // `antwoord een / antwoord twee` syntax
    multikeuzeWisselAlternatieveAntwoordenAf?: boolean; // wisle bij meerkeuze vragen met de vorige syntax de antwoorden af
    gebruikAlternatieveVragenAfwisselendWanneerBeschikbaar?: boolean; // `vraag1/vraag2` syntax, wissel deze af als deze optie aanstaat. JE MOET HIERVOOR DE CURRENTITEM SYNTAX GEBRUIKEN OM HET OP TE HALEN!! (werkt vanaf 1.1.0)
    gebruikSeed?: string; // anders random
    fuckFransen?: boolean; // handig voor grieks of als je geen zin hebt om het te leren
    // dislectieVrindeleik?: boolean; // maakt `é -> ee` en `è -> e` etc // TODO: dit werkt nog niet!!
    optioneleAntwoordDelen?: boolean; // maakt het dat delen van antwoorden optioneel zijn, dus alles wat in `(...)` staat.
    enkelWoordAlternatieveAntwoorden?: boolean; // `woord/anderwoord` syntax
    griekseLettersLatijnsKans?: number; // 0 -> 100 kans dat griekse letters worden omgezet naar latijnse equivalenten, dus `α -> a` etc. Handig als je grieks leert maar geen zin hebt om te leren typen.
};

type BooleanConfigKey =
    | 'staAlternatieveAntwoordenToe'
    | 'multikeuzeWisselAlternatieveAntwoordenAf'
    | 'gebruikAlternatieveVragenAfwisselendWanneerBeschikbaar'
    | 'fuckFransen'
    | 'optioneleAntwoordDelen'
    | 'enkelWoordAlternatieveAntwoorden';

type ConfigOption = {
    key: BooleanConfigKey;
    label: string;
    description: string;
    defaultValue: boolean;
};

const outputPath = resolve(process.cwd(), 'learn.config.json');

const booleanOptions: ConfigOption[] = [
    {
        key: 'staAlternatieveAntwoordenToe',
        label: 'Alternatieve antwoorden toestaan',
        description: 'Maakt `antwoord een / antwoord twee` syntax bruikbaar.',
        defaultValue: true,
    },
    {
        key: 'multikeuzeWisselAlternatieveAntwoordenAf',
        label: 'Alternatieve antwoorden afwisselen bij meerkeuze',
        description: 'Wisselt varianten af bij meerkeuzevragen met alternatieve antwoorden.',
        defaultValue: true,
    },
    {
        key: 'gebruikAlternatieveVragenAfwisselendWanneerBeschikbaar',
        label: 'Alternatieve vragen afwisselen',
        description: 'Gebruikt `vraag1/vraag2` en wisselt af via `currentItem` wanneer beschikbaar.',
        defaultValue: false,
    },
    {
        key: 'fuckFransen',
        label: 'Franse diakritische tekens normaliseren',
        description: 'Handig voor Grieks of als je geen zin hebt om accenten te leren typen.',
        defaultValue: false,
    },
    {
        key: 'optioneleAntwoordDelen',
        label: 'Optionele antwoorddelen toestaan',
        description: 'Alles tussen haakjes wordt optioneel behandeld.',
        defaultValue: true,
    },
    {
        key: 'enkelWoordAlternatieveAntwoorden',
        label: 'Enkelwoord-alternatieven toestaan',
        description: 'Maakt `woord/anderwoord` syntax bruikbaar.',
        defaultValue: true,
    },
];

function clearScreen() {
    console.clear();
}

function printCard(lines: string[]) {
    console.log(makeCard(lines));
}

function abortIfCancelled<T>(value: T) {
    if (isCancel(value)) {
        console.log(color.yellow('\nSession aborted.'));
        process.exit(0);
    }

    return value;
}

async function promptSelect(message: string, options: { value: string; label: string }[], description?: string) {
    clearScreen();

    const prompt = new SelectPrompt({
        options,
        render() {
            const output = [
                '',
                color.bold(message),
                ...(description ? [color.gray(description)] : []),
                '',
                ...renderOptions(this.options, this.cursor).split('\n'),
                '',
            ];

            return makeCard(output);
        },
    });

    const result = await prompt.prompt();
    return abortIfCancelled(result) as string;
}

async function promptBoolean(title: string, description: string, defaultValue: boolean) {
    const result = await promptSelect(title, [
        { value: 'ja', label: defaultValue ? 'Ja (standaard)' : 'Ja' },
        { value: 'nee', label: defaultValue ? 'Nee' : 'Nee (standaard)' },
    ], description);

    return result === 'ja';
}

async function promptOptionalText(title: string, description: string) {
    clearScreen();

    const prompt = new TextPrompt({
        render() {
            const value = String(this.value ?? '');
            const cursor = this.cursor ?? 0;
            const hasValue = value.length > 0;

            const visibleInput = hasValue
                ? value.slice(0, cursor) + color.bgCyan(' ') + value.slice(cursor)
                : color.dim('<leeg om over te slaan>');

            return makeCard([
                '',
                color.bold(title),
                color.gray(description),
                '',
                color.cyan(visibleInput),
                '',
            ]);
        },
    });

    const result = await prompt.prompt();
    const value = abortIfCancelled(result) as string;
    const trimmed = value.trim();

    return trimmed.length > 0 ? trimmed : undefined;
}

async function promptOptionalNumber(title: string, description: string) {
    clearScreen();

    const prompt = new TextPrompt({
        validate(value) {
            const trimmed = String(value ?? '').trim();

            if (trimmed.length === 0) {
                return undefined;
            }

            const parsed = Number(trimmed);

            if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
                return 'Geef een getal tussen 0 en 100, of laat het leeg.';
            }

            return undefined;
        },
        render() {
            const value = String(this.value ?? '');
            const cursor = this.cursor ?? 0;
            const hasValue = value.length > 0;

            const visibleInput = hasValue
                ? value.slice(0, cursor) + color.bgCyan(' ') + value.slice(cursor)
                : color.dim('<leeg om over te slaan>');

            const lines = [
                '',
                color.bold(title),
                color.gray(description),
                '',
                color.cyan(visibleInput),
            ];

            if (this.error) {
                lines.push('', color.red(`⚠️  ${this.error}`));
            }

            return makeCard(lines);
        },
    });

    const result = await prompt.prompt();
    const value = abortIfCancelled(result) as string;
    const trimmed = value.trim();

    if (trimmed.length === 0) {
        return undefined;
    }

    return Number(trimmed);
}

function buildConfig(values: {
    booleans: Partial<Record<BooleanConfigKey, boolean>>;
    gebruikSeed?: string;
    griekseLettersLatijnsKans?: number;
}): LearnConfig {
    const config: Partial<LearnConfig> = {};

    for (const option of booleanOptions) {
        const value = values.booleans[option.key];
        if (typeof value === 'boolean') {
            config[option.key] = value;
        }
    }

    if (values.gebruikSeed) {
        config.gebruikSeed = values.gebruikSeed;
    }

    if (typeof values.griekseLettersLatijnsKans === 'number') {
        config.griekseLettersLatijnsKans = values.griekseLettersLatijnsKans;
    }

    return config as LearnConfig;
}

function summarizeConfig(config: LearnConfig) {
    const entries = Object.entries(config);

    if (entries.length === 0) {
        return ['Geen opties geselecteerd.'];
    }

    return entries.map(([key, value]) => `${key}: ${JSON.stringify(value)}`);
}

async function writeConfig(config: LearnConfig) {
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
}

async function confirmOverwriteIfNeeded(pathToFile: string) {
    try {
        await readFile(pathToFile, 'utf8');
    } catch {
        return true;
    }

    const overwrite = await promptSelect(`Bestand bestaat al: ${pathToFile}`, [
        { value: 'overwrite', label: 'Overschrijven' },
        { value: 'cancel', label: 'Annuleren' },
    ]);

    return overwrite === 'overwrite';
}

async function main() {
    clearScreen();
    // Ensure the `lijsten` folder exists in project root for storing lists
    await mkdir(resolve(process.cwd(), 'lijsten'), { recursive: true });
    printCard([
        'HyperLearn config generator',
        '',
        'Maak een learn.config.json op basis van jouw voorkeuren.',
        'Vraag per optie in en schrijf daarna het bestand weg.',
    ]);

    const booleans: Partial<Record<keyof LearnConfig, boolean>> = {};

    for (const option of booleanOptions) {
        booleans[option.key] = await promptBoolean(option.label, option.description, option.defaultValue);
    }

    const gebruikSeed = await promptOptionalText(
        'Seed gebruiken',
        'Laat leeg voor willekeurig gedrag, of vul een vaste seed in.'
    );

    const griekseLettersLatijnsKans = await promptOptionalNumber(
        'Griekse letters naar Latijns omzetten',
        'Geef een percentage van 0 tot 100, of laat leeg om dit uit te laten.'
    );

    const config = buildConfig({
        booleans,
        gebruikSeed,
        griekseLettersLatijnsKans,
    });

    clearScreen();
    printCard([
        'Voorbeeldconfiguratie',
        '',
        ...summarizeConfig(config),
        '',
        `Bestand: ${outputPath}`,
    ]);

    const confirm = await promptSelect('Config wegschrijven?', [
        { value: 'save', label: 'Ja, schrijf weg' },
        { value: 'cancel', label: 'Annuleren' },
    ]);

    if (confirm !== 'save') {
        console.log(color.yellow('\nSession aborted.'));
        process.exit(0);
    }

    if (!(await confirmOverwriteIfNeeded(outputPath))) {
        console.log(color.yellow('\nSession aborted.'));
        process.exit(0);
    }

    await writeConfig(config);

    clearScreen();
    printCard([
        'Klaar',
        '',
        `Config geschreven naar ${outputPath}`,
    ]);
}

await main();