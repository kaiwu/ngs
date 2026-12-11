# Preparing ngs for the next QuickJS release

Reviewed 2026-12-11. Bellard QuickJS master builds with njs 1.0.3 and nginx 1.30.9 on Linux x86-64. The Gleam unit tests passed, and all integration tests passed against that build. The new value layout requires a clean native rebuild on this target. The main open questions concern native writes to immutable buffers and features that need nginx to participate, such as asynchronous atomic waits.

| Component | Revision reviewed |
| --- | --- |
| QuickJS in ngs | `3d5e064`, the 2026-06-04 release |
| Bellard QuickJS master | `1febd3c`, 2026-11-28. The comparison covers 164 commits and 61 changed files. |
| nginx/njs | `d2dc8a98`, both the 1.0.3 tag and upstream master on the review date |
| ngs | `a923ac8`, including the 1.0.3 binding work begun in `abc1f41` |

The latest published QuickJS release is still 2026-06-04. Master carries the same `VERSION` and changelog heading, so use the commit ID to identify this preview. The eventual release may contain further changes. [QuickJS releases](https://bellard.org/quickjs/) · [Full QuickJS comparison](https://github.com/bellard/quickjs/compare/3d5e064e9dd67c70f7962836505a7fa067bf0a4e...1febd3c32a91a246a452428b33020a4a5ebc2c21) · [njs 1.0.3 review](ROADMAP.md#njs-103-release-review)

## What changes for a handler

| Area | Change since the pin | Effect with njs 1.0.3 |
| --- | --- | --- |
| Iteration and promises | `Iterator.zip`, `zipKeyed`, iterator methods `chunks`, `windows`, `includes` and `join`, plus `Array.fromAsync`, `Promise.allKeyed` and `allSettledKeyed`. | HTTP and stream probes found the new built-ins. An HTTP handler zipped two arrays and awaited a keyed promise. Existing bundles still target ES2020. |
| Resource management and errors | `using`, `await using`, `DisposableStack`, `AsyncDisposableStack`, `SuppressedError` and both disposal symbols. `Error.prototype.stack` gains an accessor. | Both nginx contexts exposed `DisposableStack`. An njs resource needs a matching disposal method before a handler can use it with `using`. |
| Binary data | `ArrayBuffer.prototype.immutable`, `sliceToImmutable` and `transferToImmutable`. Resizable buffers and ordinary `transfer` already shipped in June. | An HTTP handler decoded an immutable buffer containing bytes 65 and 66 as `"AB"` through njs `TextDecoder`. Native APIs that fill a caller's buffer need a separate check. |
| Internationalization and dates | Experimental `Intl` and `Temporal`, with bundled CLDR locale data and a time-zone database. The default 64-bit build includes them. Standalone `qjs` and `qjsc` offer `--experimental`. | `typeof Intl` and `typeof Temporal` were both `"undefined"` in HTTP and stream. njs creates a raw context and selects its intrinsics explicitly. |
| Module imports | The QuickJS libc loader accepts `with { type: "text" }` and `with { type: "bytes" }`. Module identity accounts for import attributes. | The CLI imported one file as both a string and an immutable `Uint8Array`. nginx tried to compile the same text file as JavaScript and failed at startup. Its custom loader handles source modules. |
| Atomics | `Atomics.waitAsync` and C hooks for waking and polling waiters. | The function was present in both nginx contexts. Completion of a pending wait remains unverified. njs drains promise jobs, while the standalone QuickJS event loop also arranges wakeups and polls waiters. |

Existing behavior changed too. Iterator helpers close iterators on more early exits, and `for await` awaits the iterator's `return()` on a break. Array copying and sorting, proxy invariants, private fields on non-extensible objects, BigInt comparisons, and RegExp parsing received conformance fixes. An out-of-bounds `DataView` now reports zero for its length and offset. Transferring a resizable buffer past its maximum now raises `TypeError`. The comparison and the integration suite identified no removed JavaScript API used by the Gleam bindings. [QuickJS engine](https://github.com/bellard/quickjs/blob/1febd3c/quickjs.c) · [QuickJS libc loader and event loop](https://github.com/bellard/quickjs/blob/1febd3c/quickjs-libc.c) · [nginx loader and job handling](https://github.com/nginx/njs/blob/d2dc8a98/nginx/ngx_js.c)

## Native integration and likely njs work

**Rebuild the engine and its callers together.** A compiled header probe on Linux x86-64 measured `sizeof(JSValue)` changing from 16 to 8 bytes and the numeric value of `JS_CFUNC_getter` from 8 to 9. QuickJS now packs values using NaN boxing on x86-64, Apple AArch64 and 64-bit RISC-V. Linux AArch64 retains the wider representation. Build the QuickJS archive, njs, nginx and any native QuickJS extensions with matching headers. Regenerate bytecode with that engine as well. Both revisions report bytecode version 5 despite changes to atoms and opcodes. ngs ships bundled JavaScript source, and njs compiles and clones it during nginx initialization and context creation. [Value layout and C API](https://github.com/bellard/quickjs/blob/1febd3c/quickjs.h) · [AArch64 exception](https://github.com/bellard/quickjs/commit/809cf73) · [nginx compile and clone paths](https://github.com/nginx/njs/blob/d2dc8a98/nginx/ngx_js.c)

**Review buffer consumers before exposing immutable buffers in Gleam.** QuickJS fixes `JS_GetTypedArrayBuffer` length reporting after a resize and a duplicate release callback. It adds `JS_GetTypedArrayType`, immutable-buffer queries, and helpers for creating or copying a `Uint8Array`. njs already bounds views against their backing store and has its own buffer ownership rules. Check that read-only consumers accept immutable input and that operations writing into a destination, including `TextEncoder.encodeInto`, filesystem reads and `crypto.getRandomValues`, enforce its mutability. Feature-detect new C helpers when retaining support for older Bellard releases and QuickJS-NG. [View-length fix](https://github.com/bellard/quickjs/commit/56d38b8) · [Release callback fix](https://github.com/bellard/quickjs/commit/813636e) · [njs buffer helpers](https://github.com/nginx/njs/blob/d2dc8a98/src/qjs.c)

**Decide which optional features nginx should expose.** Enabling `Intl` and `Temporal` would require njs to detect `CONFIG_TEMPORAL_INTL` support in the headers and library and register the intrinsics in `qjs_new_context`. Check locale and time-zone behavior, binary size, and class ID allocation alongside njs's fixed IDs starting at 128. QuickJS's implementation uses 128-bit integer arithmetic. Its Makefile disables the feature for `CONFIG_M32`, and some ARM builds explicitly pass `CONFIG_TEMPORAL_INTL=`. Supporting pending atomic waits would require connecting wakeups, timeouts and teardown to nginx's event loop. [QuickJS build settings](https://github.com/bellard/quickjs/blob/1febd3c/Makefile) · [njs context setup](https://github.com/nginx/njs/blob/d2dc8a98/src/qjs.c) · [njs class IDs](https://github.com/nginx/njs/blob/d2dc8a98/src/qjs.h)

**Two public libc helpers were replaced.** `js_module_import_type` replaces `js_module_test_json`, and `js_std_eval_binary_data_module` replaces `js_std_eval_binary_json_module`. njs 1.0.3 calls neither. To support text and byte imports, its loader would need to receive the attributes, create the matching module, and preserve its identity when cloning the context. Other public C additions include iterator and constructor helpers, symbol creation, string conversion and 128-bit BigInt conversion. The preview build required no njs source edits. [QuickJS libc header](https://github.com/bellard/quickjs/blob/1febd3c/quickjs-libc.h) · [njs QuickJS loader](https://github.com/nginx/njs/blob/d2dc8a98/nginx/ngx_js.c)

## Verification and release-day checks

The preview used freshly exported QuickJS, njs and nginx source trees in a temporary directory, built with the repository's nginx makefile on Linux x86-64. `gleam test` passed all **17 tests**. `bun test` passed all **146 integration tests** across 31 files, with 428 assertions. The HTTP and stream probes above also ran against the June pin for comparison. Both builds reported `njs.engine` as `QuickJS` and `njs.version` as `1.0.3`.

The standalone experimental Intl suite has a time-zone-dependent failure at this revision. `TZ=UTC ./qjs --experimental tests/test_intl.js` passed. With `TZ=Asia/Shanghai`, its first date-format assertion returned December 11 for a local December 12 input. Recheck this case before enabling Intl for handlers. [Upstream Intl test](https://github.com/bellard/quickjs/blob/1febd3c/tests/test_intl.js#L71-L77)

When the release is published, compare the final source with `1febd3c` and recheck njs master against `d2dc8a98`. To repeat the integration run, set `stage` to an absolute path and put fresh source trees at `$stage/submodules/{quickjs,njs,nginx}`. Run these commands from the ngs root.

```sh
make -C "$stage" -f "$PWD/nginx.makefile" -j8 nginx
gleam test
NGS_NJS_PREVIEW_BIN="$stage/submodules/nginx/objs/nginx" bun test
```

Repeat the build on each deployment architecture. In both a `js_content` handler and a stream `js_set` callback, check `typeof Iterator.zip`, `typeof Intl` and `typeof Temporal`. The preview returned `"function"`, `"undefined"` and `"undefined"`, respectively. The x86-64 results support keeping the current Gleam signatures. Verify host-dependent features inside nginx before adding bindings for them.
