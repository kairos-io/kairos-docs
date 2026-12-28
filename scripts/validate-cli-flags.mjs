#!/usr/bin/env node

// Checks that every kairos-init flag the documentation spells is a flag the
// binary registers. A name the binary does not know makes kairos-init exit 1,
// and most of these commands are meant to be pasted into a Dockerfile RUN
// line, where that fails the whole image build.
//
// The flag set is read from kairos-init's own source, so this check cannot
// drift the way a second copy of the list would. The current pages are checked
// against the kairos default branch, and each released tree against the kairos
// tag it documents.

import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

export const FLAG_SOURCE = 'kairos-io/kairos kairos-init/main.go';

// Directories holding the documentation of the kairos default branch.
const DOC_DIRS = [
  'docs',
  'getting-started',
  'quickstart',
  'operator-docs',
  'hadron-docs',
];

// Released copies, one directory per kairos tag: version-v4.9.3 and so on.
const VERSIONED_DIR = 'versioned_docs';

// Flag names that read as kairos-init's own rather than as any CLI's. One of
// these on a line is what tells us a list of flags in prose is about
// kairos-init and not about some other binary.
const DISTINCTIVE_FLAGS = new Set([
  'fips',
  'skip-step',
  'stage-extensions',
  'trusted',
]);

// Flag names cobra gives every command for free.
const BUILT_IN_FLAGS = ['help'];

// A flag name as cobra spells it: lower case, dash separated, with $NAME
// standing in for a value filled at registration time.
const FLAG_NAME = /^[a-z][a-z0-9-]*(?:\$[A-Z]+[a-z0-9-]*)*$/;

// Reads the flag names out of the cobra registrations. Every form in use
// (Var, VarP, BoolVar, StringVarP, String, StringSliceVarP) puts the flag name
// in a string literal, but not always in the same position, so take the first
// literal on the call that is shaped like a flag name. A registration whose
// name comes from a variable has no such literal and is skipped: those are the
// per provider flags, which the "provider-$NAME-..." registrations below them
// already describe.
//
// Calls that read or modify a flag somebody else registered, such as
// Changed("root") or GetString("root"), are not registrations and are skipped.
//
// Returns one set per command, because a subcommand has flags of its own:
// "check" takes --trusted-boot, which every other command rejects. The key is
// the subcommand name, and '' is kairos-init itself.
export function extractFlagNames(source) {
  const commands = new Map([['', new Set(BUILT_IN_FLAGS)]]);
  const callRegex =
    /(\w+)\.(?:Persistent)?Flags\(\)\.(?!(?:Changed|Lookup|Get|Set|Mark))\w+\(([^\n]*)/g;

  for (const [, receiver, args] of source.matchAll(callRegex)) {
    const name = [...args.matchAll(/"([^"]*)"/g)]
      .map((literal) => literal[1])
      .find((value) => value.length > 1 && FLAG_NAME.test(value));
    if (!name) {
      continue;
    }
    const command = receiver.match(/^(?!root)(\w+)Cmd$/)?.[1] ?? '';
    if (!commands.has(command)) {
      commands.set(command, new Set(BUILT_IN_FLAGS));
    }
    commands.get(command).add(name);
  }

  if (commands.get('').size <= BUILT_IN_FLAGS.length) {
    throw new Error(
      `No cobra flag registrations found in ${FLAG_SOURCE}. The CLI was ` +
        'probably restructured, so this check needs updating.',
    );
  }

  return commands;
}

// A registration such as "provider-$NAME-version" stands for a family of
// flags whose middle segment is the provider name.
export function isKnownFlag(flag, knownNames) {
  if (knownNames.has(flag)) {
    return true;
  }

  for (const name of knownNames) {
    if (!name.includes('$')) {
      continue;
    }
    const pattern = new RegExp(
      `^${name.split(/\$[A-Z]+/).map(escapeForRegex).join('.+')}$`,
    );
    if (pattern.test(flag)) {
      return true;
    }
  }

  return false;
}

function escapeForRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Joins shell line continuations so that a flag on the second line of a
// multi-line RUN is still seen as part of the same command.
export function logicalLines(content) {
  const out = [];
  let buffer = '';
  let bufferStart = 0;

  content.split('\n').forEach((raw, index) => {
    const continues = /\\\s*$/.test(raw);
    const text = continues ? raw.replace(/\s*\\\s*$/, '') : raw;

    if (buffer === '') {
      bufferStart = index + 1;
    }
    buffer += buffer === '' ? text : ` ${text}`;

    if (!continues) {
      out.push({line: bufferStart, text: buffer});
      buffer = '';
    }
  });

  if (buffer !== '') {
    out.push({line: bufferStart, text: buffer});
  }

  return out;
}

// A flag whose name is partly a shell variable, such as
// --provider-"${PROVIDER_NAME}"-version or --provider-&lt;NAME&gt;-version, is
// spelled by the reader's own substitution and cannot be checked against a
// fixed list.
function longFlagsIn(text) {
  return [...text.matchAll(/--([a-zA-Z][a-zA-Z0-9-]*)(.?)/g)]
    .filter(([, , next]) => !['"', "'", '$', '{', '<', '&'].includes(next))
    .map(([, flag]) => flag);
}

// Where a kairos-init command ends: at a shell operator, at the end of its
// inline code, or at the next kairos-init, since a RUN line can also name the
// binary in its --mount arguments.
const COMMAND_END = /[|>;`]|&&|\s\S*kairos-init(?=\s)/;

// The flags a line of text gives to kairos-init, each with the subcommand it
// is given to ('' for kairos-init itself). Two shapes, and a line can hold
// both. In a command, everything from the kairos-init token to the end of that
// command is its own. In a sentence, a flag is written in inline code, and the
// sentence is about kairos-init when it names it or when one of the flags is a
// name no other documented binary has.
export function flagsUsedOn(text) {
  const used = [];
  let sentenceCommand = '';

  for (const [, rest] of text.matchAll(
    /(?:^|[\s`'"/])kairos-init(?=(\s.*))/g,
  )) {
    const tail = rest.split(COMMAND_END)[0];
    const command = tail.match(/^\s+([a-z][a-z-]*)/)?.[1] ?? '';
    if (command === 'check') {
      sentenceCommand = command;
    }
    used.push(...longFlagsIn(tail).map((flag) => ({flag, command})));
  }

  const quoted = [...text.matchAll(/`(--[^`]*)`/g)].flatMap(([, code]) =>
    longFlagsIn(code),
  );
  if (
    /(?:^|[\s`'"(])kairos-init(?![\w/-])/.test(text) ||
    quoted.some((flag) => DISTINCTIVE_FLAGS.has(flag))
  ) {
    used.push(...quoted.map((flag) => ({flag, command: sentenceCommand})));
  }

  return used;
}

// The flags in the first cell of a table row, with or without backticks:
// "| -p / --provider | ...".
function flagsInFirstCell(text) {
  const cell = text.match(/^\s*\|\s*(`?-[^|]*)\|/);
  return cell ? longFlagsIn(cell[1]) : [];
}

// A misspelled flag cannot say whose it is, so a row on its own is not enough:
// a reference table belongs to kairos-init when any of its rows documents a
// flag only kairos-init has.
export function flagsInTables(lines) {
  const used = [];
  let table = [];

  for (const {line, text} of [...lines, {line: 0, text: ''}]) {
    if (/^\s*\|/.test(text)) {
      table.push(...flagsInFirstCell(text).map((flag) => ({line, flag})));
      continue;
    }
    if (table.some(({flag}) => DISTINCTIVE_FLAGS.has(flag))) {
      used.push(...table.map((entry) => ({...entry, command: ''})));
    }
    table = [];
  }

  return used;
}

export function findUnknownFlags(files, commands, readFile) {
  const problems = [];

  for (const file of files) {
    const lines = logicalLines(readFile(file));
    const used = [
      ...lines.flatMap(({line, text}) =>
        flagsUsedOn(text).map((entry) => ({line, ...entry})),
      ),
      ...flagsInTables(lines),
    ].sort((a, b) => a.line - b.line);

    const seen = new Set();
    for (const {line, flag, command} of used) {
      const known = commands.get(command) ?? commands.get('');
      const key = `${line} ${flag}`;
      if (!isKnownFlag(flag, known) && !seen.has(key)) {
        seen.add(key);
        problems.push({file, line, flag});
      }
    }
  }

  return problems;
}

function listDocFiles(root, dirs) {
  const files = [];

  for (const dir of dirs) {
    const base = path.join(root, dir);
    if (!fs.existsSync(base)) {
      continue;
    }
    for (const entry of fs.readdirSync(base, {
      recursive: true,
      withFileTypes: true,
    })) {
      if (entry.isFile() && /\.mdx?$/.test(entry.name)) {
        files.push(path.relative(root, path.join(entry.parentPath, entry.name)));
      }
    }
  }

  return files.sort();
}

// Every documentation tree with the kairos ref whose kairos-init it describes.
// An empty ref is the default branch.
export function docTrees(versionedDirs) {
  return [
    {ref: '', dirs: DOC_DIRS},
    ...versionedDirs
      .filter((name) => /^version-v\d/.test(name))
      .sort()
      .map((name) => ({
        ref: name.slice('version-'.length),
        dirs: [path.join(VERSIONED_DIR, name)],
      })),
  ];
}

function readFlagSource(ref) {
  const query = ref ? `?ref=${encodeURIComponent(ref)}` : '';
  return execFileSync(
    'gh',
    [
      'api',
      `repos/kairos-io/kairos/contents/kairos-init/main.go${query}`,
      '-H',
      'Accept: application/vnd.github.raw',
    ],
    {encoding: 'utf8', maxBuffer: 10 * 1024 * 1024},
  );
}

function main() {
  const root = process.cwd();
  const versionedBase = path.join(root, VERSIONED_DIR);
  const versionedDirs = fs.existsSync(versionedBase)
    ? fs.readdirSync(versionedBase)
    : [];
  let failed = false;

  for (const {ref, dirs} of docTrees(versionedDirs)) {
    const commands = extractFlagNames(readFlagSource(ref));
    const files = listDocFiles(root, dirs);
    const problems = findUnknownFlags(files, commands, (file) =>
      fs.readFileSync(path.join(root, file), 'utf8'),
    );
    const release = ref || 'the default branch';

    if (problems.length === 0) {
      console.log(
        `Checked ${files.length} pages against kairos-init on ${release}. No unknown flags.`,
      );
      continue;
    }

    failed = true;
    console.error(`kairos-init flags that ${release} does not register:\n`);
    for (const {file, line, flag} of problems) {
      console.error(`  ${file}:${line}: --${flag}`);
    }
    for (const [command, names] of commands) {
      console.error(
        `\n${`kairos-init ${command}`.trim()} registers: ${[...names]
          .sort()
          .map((name) => `--${name}`)
          .join(', ')}`,
      );
    }
  }

  if (failed) {
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
