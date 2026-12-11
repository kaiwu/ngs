import { TextDecoderBomOptions } from "./njs/text_decoder.mjs";

export function text_decoder_new(enc, o) {
  if (o instanceof TextDecoderBomOptions) o = { fatal: o.fatal, ignoreBOM: o.ignore_bom };
  return o ? new TextDecoder(enc, o) : new TextDecoder(enc);
}

export function encoding(d) {
  return d.encoding;
}

export function fatal(d) {
  return d.fatal;
}

export function ignore_bom(d) {
  return d.ignoreBOM;
}

export function decode(d, b, o) {
  return o ? d.decode(b, o) : d.decode(b);
}

export function flush(d) {
  return d.decode();
}
