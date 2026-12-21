// Adds the merge that was just pushed to the version log in js/chrome.js (between the CHANGELOG-START and
// CHANGELOG-END markers). Run by .github/workflows/changelog.yml on every push to main.
// The version comes from js/app.js; the text is the commit title; the date is the commit date.
'use strict';
const fs = require('fs');
const cp = require('child_process');

const [subject, date, sha] = cp.execSync('git log -1 --format=%s%n%cs%n%H', { encoding: 'utf8' }).trim().split('\n');
const version = fs.readFileSync('js/app.js', 'utf8').match(/version: '([^']+)'/)[1];
const file = 'js/chrome.js';
let src = fs.readFileSync(file, 'utf8');

const startMark = '// CHANGELOG-START', endMark = '// CHANGELOG-END', arrayStart = '  var CHANGELOG = [\n';
const s = src.indexOf(startMark), e = src.indexOf(endMark), a = src.indexOf(arrayStart, s);
if (s < 0 || e < 0 || a < 0 || a > e) throw new Error('CHANGELOG markers not found in ' + file);

const short = sha.slice(0, 7);
if (src.slice(s, e).includes('(' + short + ')')) { console.log('already logged ' + short); process.exit(0); }

const entry = version + ' · ' + date + ' · ' + subject + ' (' + short + ')';
const at = a + arrayStart.length;
src = src.slice(0, at) + '    ' + JSON.stringify(entry) + ',\n' + src.slice(at);
fs.writeFileSync(file, src);
console.log('added ' + entry);
