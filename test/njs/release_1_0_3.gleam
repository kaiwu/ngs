//// Compiled handlers invoked by the njs 1.0.3 nginx fixture.

import gleam/javascript/array
import gleam/javascript/promise.{type Promise}
import njs/buffer
import njs/crypto
import njs/http.{type HTTPRequest}
import njs/querystring

pub fn key_roundtrip(r: HTTPRequest) -> Promise(Nil) {
  let usages = array.from_list(["encrypt"])
  use generated <- promise.await(crypto.generate_key(
    crypto.AesKeyLength("AES-GCM", 128),
    True,
    usages,
  ))
  let assert crypto.SecretKey(key) = generated
  let assert crypto.AesKeyLength("AES-GCM", 128) =
    crypto.crypto_key_algorithm(key)
  use exported <- promise.await(crypto.export_key("jwk", key))
  let assert crypto.KeyData(jwk) = exported
  use copy <- promise.await(crypto.import_jwk(
    jwk,
    crypto.AesKey("AES-GCM"),
    True,
    usages,
  ))
  use original <- promise.await(crypto.export_key("raw", key))
  use copied <- promise.await(crypto.export_key("raw", copy))
  let assert crypto.KeyArrayData(a) = original
  let assert crypto.KeyArrayData(b) = copied
  let assert 16 = buffer.array_buffer_byte_length(a)
  let assert 16 = buffer.array_buffer_byte_length(b)
  let assert 0 = buffer.compare(buffer.from(a, 0, 16), buffer.from(b, 0, 16))
  promise.resolve(http.return_text(r, 200, "round trip"))
}

pub fn reply_variable(r: HTTPRequest) -> Promise(Nil) {
  use reply <- promise.await(http.subrequest(r, "/child", "label=from%20reply"))
  let assert Ok(parent) = http.parent(reply)
  let assert Ok(value) = http.get_variable(reply, "release_label")
  http.return_text(parent, http.status(reply), value)
  |> promise.resolve
}

pub fn release_label(r: HTTPRequest) -> Promise(Nil) {
  use _ <- promise.await(promise.resolve(Nil))
  let assert Ok(raw) = http.get_variable(r, "args")
  promise.resolve(http.set_return_value(r, querystring.unescape(raw)))
}
