import {test} from 'node:test';
import assert from 'node:assert/strict';

import {
  docTrees,
  extractFlagNames,
  findUnknownFlags,
  flagsInTables,
  flagsUsedOn,
  isKnownFlag,
  logicalLines,
} from './validate-cli-flags.mjs';

// The registration forms kairos-init actually uses, including the two whose
// flag name is a variable rather than a literal.
const FIXTURE_SOURCE = `
	rootCmd.Flags().String(flagName, "", fmt.Sprintf("Version for provider %s", provider))
	rootCmd.Flags().String("provider-$NAME-version", "", "Version for provider $NAME set by --provider/-p flag")
	rootCmd.Flags().VarP(stageFlag, "stage", "s", fmt.Sprintf("set the stage to run (%s)", strings.Join(stageFlag.Allowed, ", ")))
	rootCmd.Flags().StringSliceVarP(&providers, "provider", "p", []string{}, "Provider plugin (repeatable)")
	rootCmd.Flags().BoolVar(&config.DefaultConfig.Fips, "fips", false, "use fips kairos binary versions")
	rootCmd.Flags().Var(skipStepsFlag, "skip-step", "Skip one or more steps, for example: --skip-step initrd,workarounds")
	cmd.Flags().StringVarP(&trusted, "trusted", "t", "false", "init the system for Trusted Boot")
	checkCmd.Flags().BoolVar(&checkOpts.TrustedBoot, "trusted-boot", false, "check for a Trusted Boot (UKI) image")
	if f := cmd.Flags().Lookup(flagName); f != nil {
	if cmd.Flags().Changed("root") {
	root, err := cmd.Flags().GetString("root")
`;

const COMMANDS = extractFlagNames(FIXTURE_SOURCE);
const KNOWN = COMMANDS.get('');

const names = (text) => flagsUsedOn(text).map(({flag}) => flag);
const unknown = (page) =>
  findUnknownFlags(['page.md'], COMMANDS, () => page).map(({flag}) => flag);

test('reads a flag name out of every registration form', () => {
  assert.deepEqual(
    [...KNOWN].sort(),
    [
      'fips',
      'help',
      'provider',
      'provider-$NAME-version',
      'skip-step',
      'stage',
      'trusted',
    ],
  );
});

test('does not mistake a usage string for a flag name', () => {
  assert.equal(KNOWN.has('Version for provider %s'), false);
});

test('does not mistake a lookup for a registration', () => {
  assert.equal(KNOWN.has('root'), false);
  assert.deepEqual(unknown('kairos-init --root /x'), ['root']);
});

test('a $NAME registration stands for the whole family', () => {
  assert.equal(isKnownFlag('provider-k3s-version', KNOWN), true);
  assert.equal(isKnownFlag('provider-k0s-version', KNOWN), true);
  assert.equal(isKnownFlag('provider-k3s-config', KNOWN), false);
});

test('reads the flags of a command', () => {
  assert.deepEqual(
    names('kairos-init --skip-step cisHardening --version v0.0.1'),
    ['skip-step', 'version'],
  );
});

test('leaves the flags of the command that invokes kairos-init alone', () => {
  assert.deepEqual(
    names(
      'RUN --mount=type=bind,src=/kairos-init,dst=/kairos-init /kairos-init --fips',
    ),
    ['fips'],
  );
});

test('stops at the end of the kairos-init command', () => {
  assert.deepEqual(names('kairos-init --fips | tee --output log'), [
    'fips',
  ]);
});

test('skips a flag whose name the reader substitutes', () => {
  assert.deepEqual(
    names('kairos-init --provider-"${NAME}"-version v1.0.0'),
    [],
  );
});

test('reads a sentence that lists kairos-init flags', () => {
  assert.deepEqual(
    names('`--fips`, `--trusted-boot` and `--skip-step` all work.'),
    ['fips', 'trusted-boot', 'skip-step'],
  );
});

test('leaves a sentence that names no kairos-init flag alone', () => {
  assert.deepEqual(names('Pass `--output` to write the ISO.'), []);
});

test('counts a continued command as one line, reported at its first', () => {
  assert.deepEqual(logicalLines('a \\\nb\nc'), [
    {line: 1, text: 'a b'},
    {line: 3, text: 'c'},
  ]);
});

test('reports an unknown flag with the page and the line it is on', () => {
  const pages = {
    'docs/security/cis.md': 'Skip it:\n\nkairos-init --skip-steps cisHardening\n',
    'docs/reference/factory.md': 'kairos-init --skip-step cisHardening\n',
  };

  assert.deepEqual(
    findUnknownFlags(Object.keys(pages), COMMANDS, (file) => pages[file]),
    [{file: 'docs/security/cis.md', line: 3, flag: 'skip-steps'}],
  );
});

test('keeps the flags of a subcommand to that subcommand', () => {
  assert.deepEqual(unknown('kairos-init check --trusted-boot'), []);
  assert.deepEqual(unknown('Run `kairos-init check` with `--trusted-boot`.'), []);
  assert.deepEqual(unknown('kairos-init --trusted-boot'), ['trusted-boot']);
  assert.deepEqual(
    unknown('kairos-init check --trusted-boot && kairos-init --trusted-boot'),
    ['trusted-boot'],
  );
});

test('reads every kairos-init command on a line', () => {
  assert.deepEqual(names('kairos-init --fips && /kairos-init --stage init'), [
    'fips',
    'stage',
  ]);
});

test('reads inline code on a line that names kairos-init', () => {
  assert.deepEqual(names('kairos-init provides the `--skip-steps` flag.'), [
    'skip-steps',
  ]);
  assert.deepEqual(
    names(
      'Run `kairos-init steps-info`, for example: `--skip-steps install,kernel`.',
    ),
    ['skip-steps'],
  );
});

test('reads both the command and the inline code of one line', () => {
  assert.deepEqual(names('`kairos-init --stage init` also takes `--fips`.'), [
    'stage',
    'fips',
  ]);
});

test('reads the first cell of a kairos-init flag table', () => {
  const table = [
    '| Flag | Explanation |',
    '|---|---|',
    '| -p / --provider | Provider |',
    '| --provider-&lt;NAME&gt;-version | Version |',
    '| `--fips` | FIPS |',
    '| --skip-steps | Skip |',
  ].join('\n');

  assert.deepEqual(
    flagsInTables(logicalLines(table)).map(({line, flag}) => [line, flag]),
    [
      [3, 'provider'],
      [5, 'fips'],
      [6, 'skip-steps'],
    ],
  );
  assert.deepEqual(unknown(table), ['skip-steps']);
});

test('leaves the flag table of another binary alone', () => {
  assert.deepEqual(
    unknown('| --fips | FIPS |\n\n| --builder | Backend |\n| `--url` | URL |'),
    [],
  );
});

test('checks a released tree against the tag it documents', () => {
  assert.deepEqual(
    docTrees(['version-v4.9.3', 'version-v4.7.0', '.DS_Store']).slice(1),
    [
      {ref: 'v4.7.0', dirs: ['versioned_docs/version-v4.7.0']},
      {ref: 'v4.9.3', dirs: ['versioned_docs/version-v4.9.3']},
    ],
  );
});
