import qs from 'querystring';
import { MaxKeys, ParseOptions, StringifyOptions } from './njs/querystring.mjs';

export function decode(s) {
  return qs.parse(s);
}

export function encode(o) {
  return qs.stringify(o);
}

export function escape(s) {
  return qs.escape(s);
}

export function parse(s, sep, eq, o) {
  if (o instanceof MaxKeys) o = { maxKeys: o.max_keys };
  if (o instanceof ParseOptions) {
    o = { decodeURIComponent: o.decode_uri_component, maxKeys: o.max_keys };
  }
  return qs.parse(s, sep, eq, o);
}

export function stringify(o, sep, eq, opt) {
  if (opt instanceof StringifyOptions) opt = { encodeURIComponent: opt.encode_uri_component };
  return qs.stringify(o, sep, eq, opt);
}

export function unescape(s) {
  return qs.unescape(s);
}
