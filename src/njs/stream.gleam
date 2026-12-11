import gleam/javascript/array.{type Array}
import gleam/javascript/promise.{type Promise}
import njs/buffer.{type Buffer}
import njs/ngx.{type JsObject}

pub type StreamSession

pub type StreamData {
  StreamString(s: String, last: Bool, from_upstream: Bool)
  StreamBuffer(b: Buffer, last: Bool, from_upstream: Bool)
}

pub type SendOption {
  SendOption(last: Bool, flush: Bool)
}

pub type StreamEvent {
  UpStringEvent
  DownStringEvent
  UpBufferEvent
  DownBufferEvent
}

@external(javascript, "../stream_ffi.mjs", "allow")
pub fn allow(session: StreamSession) -> Nil

@external(javascript, "../stream_ffi.mjs", "decline")
pub fn decline(session: StreamSession) -> Nil

@external(javascript, "../stream_ffi.mjs", "deny")
pub fn deny(session: StreamSession) -> Nil

@external(javascript, "../stream_ffi.mjs", "done")
pub fn done(session: StreamSession) -> Nil

@external(javascript, "../stream_ffi.mjs", "done_code")
pub fn done_code(session: StreamSession, code: Int) -> Nil

@external(javascript, "../stream_ffi.mjs", "error")
pub fn error(session: StreamSession, message: String) -> Nil

@external(javascript, "../stream_ffi.mjs", "warn")
pub fn warn(session: StreamSession, message: String) -> Nil

@external(javascript, "../stream_ffi.mjs", "log")
pub fn log(session: StreamSession, message: String) -> Nil

@external(javascript, "../stream_ffi.mjs", "off")
pub fn off(session: StreamSession, event: StreamEvent) -> Nil

@external(javascript, "../stream_ffi.mjs", "on_callback")
pub fn on(
  session: StreamSession,
  event: StreamEvent,
  callback cb: fn(StreamData) -> Nil,
) -> Nil

@external(javascript, "../stream_ffi.mjs", "remote_address")
pub fn remote_address(session: StreamSession) -> String

/// Send synchronously in the filter callback. For deferred sends choose a direction.
@external(javascript, "../stream_ffi.mjs", "send")
pub fn send(session s: StreamSession, data d: a, option o: SendOption) -> Nil

@external(javascript, "../stream_ffi.mjs", "send_downstream")
pub fn send_downstream_default(session s: StreamSession, data d: a) -> Nil

@external(javascript, "../stream_ffi.mjs", "send_downstream")
pub fn send_downstream(
  session s: StreamSession,
  data d: a,
  option o: SendOption,
) -> Nil

@external(javascript, "../stream_ffi.mjs", "send_upstream")
pub fn send_upstream_default(session s: StreamSession, data d: a) -> Nil

@external(javascript, "../stream_ffi.mjs", "send_upstream")
pub fn send_upstream(
  session s: StreamSession,
  data d: a,
  option o: SendOption,
) -> Nil

@external(javascript, "../stream_ffi.mjs", "status")
pub fn status(session: StreamSession) -> Int

@external(javascript, "../stream_ffi.mjs", "set_return_value")
pub fn set_return_value(
  session: StreamSession,
  return_value: Promise(a),
) -> Promise(Nil)

@external(javascript, "../stream_ffi.mjs", "variables")
pub fn variables(session: StreamSession) -> JsObject

@external(javascript, "../stream_ffi.mjs", "raw_variables")
pub fn raw_variables(session: StreamSession) -> JsObject

@external(javascript, "../stream_ffi.mjs", "js_var_names")
pub fn js_var_names(session: StreamSession) -> Array(String)

@external(javascript, "../stream_ffi.mjs", "js_var_names_prefix")
pub fn js_var_names_with_prefix(
  session: StreamSession,
  prefix p: String,
) -> Array(String)
