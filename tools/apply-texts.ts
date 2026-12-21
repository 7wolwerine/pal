// Writes the text edits from an issue the in-game text editor sent into the game's source.
//
//   node tools/apply-texts.ts <issue number>      reads the issue from GitHub (gh api)
//   node tools/apply-texts.ts <file.md>           reads the issue body from a file
//
// Each edit names the text it changes and the words it expects there. An edit whose words the
// file no longer has is not applied and is listed instead, so nothing is ever overwritten blind.
// Exits non-zero when anything was left out.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { applyEdits, editsFromIssue } from './texts.ts';

const arg = process.argv[2];
if (!arg) {
  console.error('použití: node tools/apply-texts.ts <číslo issue | soubor.md>');
  process.exit(2);
}

const body = /^\d+$/.test(arg)
  ? execFileSync('gh', ['api', `repos/7wolwerine/pal/issues/${arg}`, '--jq', '.body'], { encoding: 'utf8' })
  : readFileSync(arg, 'utf8');
const edits = editsFromIssue(body);
if (edits.length === 0) {
  console.error('V issue nejsou žádná data úprav (blok ```json).');
  process.exit(1);
}

let applied = 0;
let already = 0;
const problems: string[] = [];
for (const file of [...new Set(edits.map((e) => e.file))]) {
  if (!existsSync(file)) {
    problems.push(`${file}: soubor neexistuje`);
    continue;
  }
  const result = applyEdits(file, readFileSync(file, 'utf8'), edits);
  if (result.applied > 0) writeFileSync(file, result.code);
  applied += result.applied;
  already += result.already;
  problems.push(...result.problems);
  console.log(`${file}: zapracováno ${result.applied}${result.already ? `, už v souboru ${result.already}` : ''}`);
}
console.log(`Celkem zapracováno ${applied} z ${edits.length}${already ? `, ${already} už bylo v souborech` : ''}.`);
if (problems.length > 0) {
  console.log('\nNezapracováno:');
  for (const p of problems) console.log(`- ${p}`);
  process.exit(1);
}
