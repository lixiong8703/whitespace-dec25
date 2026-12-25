# Whitespace Squeezer — fastest Node 22 normalizer

[![make.fun](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36.svg)](https://make.fun/c/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/lixiong8703/whitespace-dec25/rank.svg)](https://make.fun/c/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/lixiong8703/whitespace-dec25/reward.svg)](https://make.fun/c/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)

Entry for the make.fun bounty
[u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36](https://make.fun/c/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36):
collapse every run of spaces/tabs to a single space, trim each line, keep the
line structure byte-for-byte, as fast as possible in Node 22. Least CPU time
over the hidden tests wins.

## Contract

- `main.ts` at the repo root, run as `node main.ts`, standard library only.
- Reads the single file in `/input` (`<id>.in`), writes `/output/<id>.out`.
  `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` override the directories for
  local grading.
- Only space (0x20) and tab (0x09) are blanks; only LF (0x0A) ends a line.
  BOM, NBSP and the other Unicode spaces, U+2028/U+2029, VT and FF are
  ordinary text and pass through untouched. Empty input produces an empty
  output file; no newline is ever added or removed.

## Algorithm

One pass over the input `Buffer`, compacting it **in place** — the write
index never passes the read index, so there is no output allocation and no
decode/encode round-trip (the scan is on raw bytes, so multi-byte UTF-8,
BOM and Unicode spaces need no special handling).

A three-state machine tracks the position within the current line:

- state 0 — at line start: leading blanks are dropped;
- state 1 — inside line content: bytes are copied verbatim;
- state 2 — a blank run after content: its single space is written
  *eagerly* at the first blank and retracted (`w--`) if an LF or EOF
  arrives before more content.

Eager writing keeps the hot path (content bytes) free of any pending-space
check. The pass is strictly linear: a 200,000-blank run costs one state
test per byte and writes at most one byte, where anchored regexes such as
`/[ \t]+$/gm` rescan long runs quadratically.

## Measured method comparison

Local machine (shared, heavily loaded; Node v24 locally vs the grader's
22.23.4 — relative order only). Warm in-process timings, min of 10 after
warm-up, on the kit practice file (2.8 MB) and a synthetic mixed file
(8.8 MB: prose, TSV, padded tables, blank lines, code indent, Unicode
spaces, two 200k blank runs):

| method | practice min | mixed min |
|---|---|---|
| **byte pass, in place (this entry's family)** | **15–18 ms** | **95–99 ms** |
| latin1 string, two regex passes (reference style) | ~32 ms | 300–627 ms |
| latin1 string, plain regex per run | ~102–181 ms | 600–1187 ms |
| SWAR segment copy (`buf.copy` per word) | 41–204 ms | 210–297 ms |
| regex-exec segment copy | ~123 ms | ~397 ms |
| `Buffer.indexOf` ×3 segment copy | quadratic when a byte value is absent for a long stretch (rescans to EOF per segment) — discarded | |

Cold single-run process CPU (user+sys via `wait4` rusage, 15 interleaved
rounds, includes Node start + read + write; null entry = read + write
empty, measured in an earlier interleaved session on the same machine):

| program | practice min / median | mixed 8.8 MB min / median |
|---|---|---|
| null entry | 111.7 / 127.8 ms | 118.0 / 128.2 ms |
| byte pass, pending-space check | 144.8 / 163.5 ms | 170.5 / 182.4 ms |
| **byte pass, eager space (shipped)** | **137.5 / 166.5 ms** | **160.1 / 169.8 ms** |

Variants that did not help cold: word-inner-loop + run-skip, `b > 32`
branch first, `Uint8Array` view indexing, manual fd I/O
(`openSync`/`readSync`/`writeSync`), removing the env-var directory
override (its cost is unmeasurable next to Node start).

Correctness: all 6 public examples byte-identical to the kit reference,
plus edge cases (empty file, blank-only lines, no/multiple trailing LF,
BOM, NBSP/U+2028 beside blanks, VT/FF, 200k runs, determinism) and a
50 MB synthetic stress run.

## License

MIT — see `LICENSE`.
