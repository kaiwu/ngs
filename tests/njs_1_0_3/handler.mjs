import * as api from '../../build/dev/javascript/ngs/njs/ngx.mjs';
import * as http from '../../build/dev/javascript/ngs/njs/http.mjs';
import * as qs from '../../build/dev/javascript/ngs/njs/querystring.mjs';
import * as crypto from '../../build/dev/javascript/ngs/njs/crypto.mjs';
import * as decoder from '../../build/dev/javascript/ngs/njs/text_decoder.mjs';
import * as shared from '../../build/dev/javascript/ngs/njs/shared_dict.mjs';
import * as headers from '../../build/dev/javascript/ngs/njs/headers.mjs';
import * as request from '../../build/dev/javascript/ngs/njs/request.mjs';
import * as response from '../../build/dev/javascript/ngs/njs/response.mjs';
import * as timers from '../../build/dev/javascript/ngs/njs/timers.mjs';
import * as stream from '../../build/dev/javascript/ngs/njs/stream.mjs';

import * as fs from '../../build/dev/javascript/ngs/njs/fs.mjs';
import * as zlib from '../../build/dev/javascript/ngs/njs/zlib.mjs';
import { key_roundtrip, reply_variable, release_label } from '../../build/dev/javascript/ngs/njs/release_1_0_3.mjs';

function json(r, result) {
    http.return_text(r, 200, JSON.stringify(result));
}

function version(r) {
    json(r, { engine: api.njs_engine(), number: api.njs_version_number() });
}

function args(r) {
    const parsed = http.args(r);
    const raw = http.get_variable(r, 'args');
    const decoded = qs.decode(raw.isOk() ? raw[0] : '');
    json(r, { parsed, decoded, nullPrototype: Object.getPrototypeOf(parsed) === null,
        moduleNullPrototype: Object.getPrototypeOf(decoded) === null });
}

function queryHelpers(r) {
    const query = api.make_query_string({ tag: ['a & b', ''] });
    json(r, api.parse_query_string(query));
}

function dictValues(r) {
    const zone = counters();
    shared.set(zone, 'value-test', new shared.ItemInt(0), 60000);
    const zero = shared.get(zone, 'value-test');
    const replaced = shared.replace(zone, 'value-test', new shared.ItemInt(3));
    const popped = shared.pop(zone, 'value-test');
    json(r, { zero: zero.isOk() && zero[0].i, replaced, popped: popped.isOk() && popped[0].i,
        missing: !shared.get(zone, 'value-test').isOk(), secondPopMissing: !shared.pop(zone, 'value-test').isOk() });
}

function dictCollection(r) {
    const zone = counters();
    shared.clear(zone);
    shared.set(zone, 'sample', new shared.ItemInt(17), 60000);
    const [[key, value]] = shared.items(zone, 1);
    const strings = shared.get_shared_dict('saved')[0];
    shared.set_default(strings, 'text', new shared.ItemString('before'));
    shared.replace(strings, 'text', new shared.ItemString(''));
    const empty = shared.pop(strings, 'text')[0].s;
    json(r, { empty, size: shared.size(zone), free: typeof shared.free_space(zone), key, value: value.i });
}

async function gcm(r) {
    const key = await crypto.import_key('raw', new ArrayBuffer(16), new crypto.AesKey('AES-GCM'), false, ['encrypt']);
    const bytes = s => new TextEncoder().encode(s).buffer;
    const alg = new crypto.AesGcm('AES-GCM', new ArrayBuffer(12), bytes('fixture AAD'), 96);
    const encrypted = await crypto.encrypt(alg, key, bytes('message'));
    json(r, Buffer.from(encrypted).toString('hex'));
}

function optionalHeaders(r) {
    const h = headers.from_array([['X-Empty', '']]);
    const empty = headers.get(h, 'X-Empty');
    const missing = headers.get(h, 'X-Missing');
    json(r, { empty: empty.isOk() && empty[0], missing: !missing.isOk() });
}

async function digest(r) {
    const bytes = new TextEncoder().encode('abc').buffer;
    const hex = await crypto.digest('SHA-256', bytes).then(hash => Buffer.from(hash).toString('hex'));
    const invalid = await crypto.digest('unsupported-digest', bytes).then(() => 'resolved', e => e.name);
    json(r, { hex, invalid });
}

async function emptyHmac(r) {
    const alg = new crypto.HMACKey('HMAC', 'SHA-256', 256);
    const importKey = length => crypto.import_key('raw', new ArrayBuffer(length), alg, false, ['sign']);
    const invalid = await importKey(0).then(() => 'resolved', e => e.name);
    const key = await importKey(32);
    json(r, { invalid, usable: crypto.crypto_key_usages(key) });
}

function decode(r) {
    const d = decoder.new$('utf-8', new decoder.TextDecoderOptions(false));
    const streaming = new decoder.TextDecodeOptions(true);
    const chunk = bytes => decoder.decode(d, new Uint8Array(bytes).buffer, streaming);
    json(r, [chunk([0xef]), chunk([0xbb, 0xbf, 65]), chunk([0xef, 0xbb, 0xbf, 66]),
        chunk([0xe2]), decoder.flush(d), chunk([0xef, 0xbb, 0xbf, 67]), decoder.flush(d)]);
}

function child(r) {
    json(r, { hasParent: http.parent(r).isOk(), label: http.args(r).label });
}

async function reply(r) {
    const res = await http.subrequest(r, '/child', qs.encode({ label: 'a & b' }));
    json(r, { status: http.status(res), sameParent: http.parent(res)[0] === r,
        child: JSON.parse(http.response_text(res)) });
}

async function fetchObjects(r) {
    const original = headers.from_array([['X-Token', 'original']]);
    const req = request.from_url('http://127.0.0.1/example', { method: 'POST', headers: original, body: 'body' });
    const res = response.from_string('response', new response.ResponseOption(201, original, 'Created'));
    headers.set(original, 'X-Token', 'changed');
    json(r, { requestHeader: headers.get(request.headers(req), 'X-Token')[0],
        responseHeader: headers.get(response.headers(res), 'X-Token')[0],
        sameHeaders: response.headers(res) === response.headers(res),
        bodyUsedBefore: response.has_body(res), body: await response.text(res),
        bodyUsedAfter: response.has_body(res), requestBody: await request.text(req) });
}

async function cancelTimer(r) {
    const calls = [];
    const id = timers.set_timeout(() => calls.push('cancelled'), 1, []);
    timers.clear_timeout(id);
    timers.clear_timeout(id);
    await new Promise(resolve => timers.set_timeout(resolve, 10, []));
    calls.push('active');
    json(r, calls);
}

function counters() {
    return shared.get_shared_dict('counters')[0];
}

function seed(r) {
    const zone = counters();
    for (const key of ['clock', 'remove', 'replace', 'add', 'increment']) shared.set(zone, key, new shared.ItemInt(42), 100);
    json(r, shared.get(zone, 'increment')[0].i);
}

function expired(r) {
    json(r, !shared.has(counters(), 'clock'));
}

function update(r) {
    const zone = counters();
    json(r, { deleted: shared.delete$(zone, 'remove'), replaced: shared.replace(zone, 'replace', new shared.ItemInt(1)),
        added: shared.add(zone, 'add', new shared.ItemInt(0), 60000),
        value: shared.get(zone, 'add')[0].i, increment: shared.incr(zone, 'increment', 3, 7, 60000),
        stored: shared.get(zone, 'increment')[0].i });
}

function saved(r) {
    const zone = shared.get_shared_dict('saved')[0];
    const numbers = shared.get_shared_dict('saved_numbers')[0];
    if (http.method(r) === 'POST') {
        shared.set(zone, 'marker', new shared.ItemString('kept'), 30000);
        shared.incr_number(numbers, 'precision', 0.123456789012345, 0.0, 0);
    }
    const ttl = shared.ttl(zone, 'marker');
    json(r, ttl.isOk() ? { value: shared.get(zone, 'marker')[0].s, ttl: ttl[0], precision: shared.get(numbers, 'precision')[0].n } : null);
}

async function fetchTls(r) {
    const res = await api.fetch_url(http.get_variable(r, 'tls_origin')[0]);
    http.return_text(r, response.status(res), await response.text(res));
}

async function streamAccess(s) {
    const vars = stream.variables(s);
    const res = await api.fetch_url(vars.tls_origin);
    vars.message = await response.text(res);
    stream.allow(s);
}

function streamFilter(s) {
    const upload = new stream.UpStringEvent();
    stream.on(s, upload, event => {
        if (!event.s.length) return;
        stream.off(s, upload);
        timers.set_timeout(() => {
            stream.send_downstream_default(s, stream.variables(s).message + '\n');
            stream.send_upstream_default(s, 'GET /stream-origin HTTP/1.0\r\nHost: localhost\r\n\r\n');
        }, 1, []);
    });
}

function queryLimits(r) {
    const input = 'a=1&b=2&c=3';
    const parse = max => qs.parse(input, '&', '=', new qs.MaxKeys(max));
    const custom = qs.parse('key:value', ';', ':', new qs.ParseOptions(s => s.toUpperCase(), 1));
    json(r, { limited: parse(1), unlimited: parse(0), negative: parse(-1), custom,
        encoded: qs.stringify(custom, ';', ':', new qs.StringifyOptions(s => s.toLowerCase())) });
}

function decoderBom(r) {
    const d = decoder.new$('utf-8', new decoder.TextDecoderBomOptions(false, true));
    json(r, { ignoreBOM: decoder.ignore_bom(d), text: decoder.decode(d, new Uint8Array([0xef, 0xbb, 0xbf, 65]).buffer) });
}

async function derive(r) {
    const bytes = s => new TextEncoder().encode(s).buffer;
    const toHex = b => Buffer.from(b).toString('hex');
    const importBase = name => crypto.import_key('raw', bytes('password'), new crypto.DerivationKey(name),
        false, ['deriveBits', 'deriveKey']);
    const pbkdf = await importBase('PBKDF2');
    const hkdf = await importBase('HKDF');
    const params = new crypto.Pbkdf2('PBKDF2', 'SHA-256', bytes('0123456789abcdef'), 2);
    const aes = await crypto.derive_key(params, pbkdf, new crypto.AesKeyLength('AES-GCM', 128), true, ['encrypt']);
    const raw = await crypto.export_key('raw', aes);
    const pair = (await crypto.generate_key(new crypto.EcKey('ECDH', 'P-256'), false, ['deriveBits'])).pair;
    const key = crypto.crypto_key_pair_private_key(pair);
    const peer = crypto.crypto_key_pair_public_key(pair);
    const agreed = await crypto.derive_bits(new crypto.KeyAgreement('ECDH', peer), key, 128);
    json(r, { names: [crypto.crypto_key_algorithm(pbkdf).name, crypto.crypto_key_algorithm(hkdf).name],
        pbkdf: toHex(await crypto.derive_bits(params, pbkdf, 128)), aes: toHex(raw.d),
        hkdf: toHex(await crypto.derive_bits(new crypto.Hkdf('HKDF', 'SHA-256', bytes('salt'), bytes('info')), hkdf, 128)),
        agreed: agreed.byteLength, curve: crypto.crypto_key_algorithm(key).named_curve });
}

async function filesystem(r) {
    const dir = api.prefix() + '/modes';
    fs.mkdir_sync_octal(dir, '700');
    const path = dir + '/data';
    fs.write_file_sync(path, 'a', new fs.WriteFileOctalOption('600', 'wx'));
    await fs.append_file(path, 'b', new fs.WriteFileOctalOption('600', 'a'));
    const handle = await fs.open_octal(path, 'r+', '600');
    const write = await fs.file_handle_write(handle, Buffer.from('c'), 0, 1, 2);
    const read = await fs.file_handle_read(handle, 3, 0);
    await fs.file_handle_close(handle);
    const fileMode = fs.stats_mode(fs.stat_sync(path)[0]) & 0o777;
    const dirMode = fs.stats_mode(fs.stat_sync(dir)[0]) & 0o777;
    const data = await fs.read_file(path, new fs.ReadFileOption('utf8', 'r'));
    const invalid = await fs.open_octal(path, 'r', '8').then(() => 'accepted', e => e.name);
    fs.unlink_sync(path);
    fs.rmdir_sync(dir);
    json(r, { fileMode, dirMode, data, invalid, written: [write.bytes_written, write.buffer.toString()],
        read: [read.bytes_read, read.buffer.toString('utf8', 0, read.bytes_read)] });
}

function compression(r) {
    const data = 'shared prefix and payload';
    const dictionary = new zlib.Dictionary(Buffer.from('shared prefix'));
    const wrapped = zlib.deflate_sync(data, dictionary);
    const raw = zlib.deflate_raw_sync(data, dictionary);
    json(r, [zlib.inflate_sync_with_options(wrapped, dictionary).toString(),
        zlib.inflate_raw_sync_with_options(raw, dictionary).toString()]);
}

function headerCallback(r) {
    const h = headers.from_array([['a', 'b']]);
    const error = new Error('callback');
    try { headers.for_each(h, () => { throw error; }); }
    catch (caught) { return json(r, caught === error); }
    json(r, false);
}

export default { key_roundtrip, reply_variable, release_label, queryLimits, decoderBom, derive,
    filesystem, compression, headerCallback, version, args, digest, emptyHmac, decode, reply, child, fetchObjects,
    cancelTimer, seed, expired, update, saved, fetchTls, streamAccess, streamFilter,
    queryHelpers, dictValues, dictCollection, gcm, optionalHeaders };
