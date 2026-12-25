// Whitespace Squeezer — fastest Node 22 normalizer (make.fun entry).
//
// Reads the single file in /input (<id>.in) and writes /output/<id>.out.
// MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR override the directories for local
// grading (the container sets them to /input and /output).
//
// Only space (0x20) and tab (0x09) are blanks; only LF (0x0A) ends a line.
// Every other byte — BOM, NBSP and the other Unicode spaces, U+2028/U+2029,
// VT, FF, multi-byte UTF-8 — is ordinary text and passes through untouched,
// because the scan works on raw bytes and never decodes the file.
//
// Algorithm: one pass over the input Buffer, compacting it in place
// (the write index never passes the read index, so no output allocation).
// A three-state machine tracks the position within the current line:
//   state 0: at line start (leading blanks are dropped)
//   state 1: inside line content
//   state 2: a blank run after content; its single space has already been
//            written eagerly and is retracted (w--) if the line or the
//            file ends before more content arrives.
// Eagerly writing the space keeps the hot path (content bytes) free of any
// pending-space check: content bytes are simply copied. The pass is linear
// even for a 200,000-blank run — a run costs one state test per byte and
// writes at most one byte, unlike anchored regexes that rescan long runs.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const name = readdirSync(inputDir)[0];
const buf = readFileSync(inputDir + '/' + name);
const n = buf.length;

let w = 0;
let state = 0;
for (let i = 0; i < n; i++) {
  const b = buf[i];
  if (b === 32 || b === 9) {
    // Blank: first blank of a run after content writes the single space;
    // leading blanks (state 0) and the rest of a run (state 2) write none.
    if (state === 1) {
      buf[w++] = 32;
      state = 2;
    }
  } else if (b === 10) {
    // LF: retract the eager space if the line ended in blanks, keep the LF.
    if (state === 2) w--;
    buf[w++] = 10;
    state = 0;
  } else {
    // Ordinary content byte: letters, digits, punctuation, VT/FF, and every
    // byte of a multi-byte UTF-8 sequence (BOM, NBSP, U+2028, emoji, ...).
    buf[w++] = b;
    state = 1;
  }
}
// A trailing blank run at end of file leaves its eager space behind: drop it.
if (state === 2) w--;

writeFileSync(outputDir + '/' + name.slice(0, -3) + '.out', buf.subarray(0, w));
