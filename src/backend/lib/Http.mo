import Array "mo:core/Array";
import Bool "mo:core/Bool";
import Int "mo:core/Int";
import Iter "mo:core/Iter";
import List "mo:core/List";
import Nat16 "mo:core/Nat16";
import Result "mo:core/Result";
import Text "mo:core/Text";
import Json "mo:jayson/Json";
import Types "../types";
import FeedbackLib "Feedback";
import Validation "Validation";

/// HTTP plumbing for the public JSON API: parsing, CORS, JSON encoding.
module {
  public type Json = Json.Json;
  type HttpResponse = Types.HttpResponse;

  public let maxBodyBytes = 16_384;

  // No rate limit applies before a request is parsed, and a direct canister
  // call can carry 2 MB. These limits keep the cost of parsing small.
  let maxUrl = 8_192;
  let maxPath = 200;
  let maxHeaderValue = 8_192;
  let maxNumberBytes = 32;
  let maxExponents = 20;

  // ── Request parsing ──────────────────────────────────────────────────

  public type Url = { path : Text; params : [(Text, Text)] };

  /// Split a request URL into a normalized path (no trailing "/") and query params.
  /// A URL or a path that is too long becomes "/", which is not a route.
  public func parseUrl(url : Text) : Url {
    if (url.size() > maxUrl) { return { path = "/"; params = [] } };
    // Absolute URLs are not expected, but tolerate them.
    let parts = url.split(#char '?');
    let rawPath = parts.next() ?? "/";
    let queryString = parts.next() ?? "";
    let noFragment = rawPath.split(#char '#').next() ?? rawPath;
    let trimmed = noFragment.trimEnd(#char '/');
    let path = if (trimmed.isEmpty() or trimmed.size() > maxPath) { "/" } else { trimmed };
    let params = List.empty<(Text, Text)>();
    for (pair in queryString.split(#char '&')) {
      if (not pair.isEmpty()) {
        let kv = pair.split(#char '=');
        let k = kv.next() ?? "";
        let v = kv.toArray().values().join("=");
        params.add((k, v));
      };
    };
    { path; params = params.toArray() };
  };

  public func param(self : Url, name : Text) : ?Text {
    switch (self.params.find(func((k, _)) = k == name)) {
      case (?(_, v)) { ?v };
      case null { null };
    };
  };

  /// Case-insensitive header lookup (first match). A value that is too long
  /// becomes "", which is not a valid key, token or allowed origin.
  public func header(headers : [Types.HeaderField], name : Text) : ?Text {
    let lower = name.toLower();
    let size = name.size();
    switch (headers.find(func((k, _)) = k.size() == size and k.toLower() == lower)) {
      case (?(_, v)) { if (v.size() > maxHeaderValue) { ?"" } else { ?v.trim(#char ' ') } };
      case null { null };
    };
  };

  /// Path segments without the empty leading one: "/api/v1/x" → ["api","v1","x"].
  public func segments(path : Text) : [Text] {
    path.split(#char '/').filter(func s = not s.isEmpty()).toArray();
  };

  // ── Responses ────────────────────────────────────────────────────────

  let corsHeaders : [Types.HeaderField] = [
    ("Access-Control-Allow-Origin", "*"),
    ("Access-Control-Allow-Methods", "GET, POST, OPTIONS"),
    ("Access-Control-Allow-Headers", "Content-Type, X-Agora-Key, X-Agora-Token, Authorization"),
    ("Access-Control-Max-Age", "86400"),
  ];

  public func json(status : Nat16, value : Json) : HttpResponse {
    {
      status_code = status;
      headers = corsHeaders.concat([
        ("Content-Type", "application/json; charset=utf-8"),
        ("Cache-Control", "no-store"),
      ]);
      body = value.stringify().encodeUtf8();
      upgrade = null;
    };
  };

  public func error(status : Nat16, code : Text, message : Text) : HttpResponse {
    json(status, #Object([("error", #Object([("code", #String(code)), ("message", #String(message))]))]));
  };

  public func noContent() : HttpResponse {
    { status_code = 204; headers = corsHeaders; body = ""; upgrade = null };
  };

  /// Response to the query `http_request`: ask the gateway to retry as an update.
  public func upgradeResponse() : HttpResponse {
    { status_code = 200; headers = corsHeaders; body = ""; upgrade = ?true };
  };

  public func badRequest(message : Text) : HttpResponse = error(400, "bad_request", message);
  public func notFound() : HttpResponse = error(404, "not_found", "Not found");
  public func methodNotAllowed() : HttpResponse = error(405, "method_not_allowed", "Method not allowed");
  public func payloadTooLarge() : HttpResponse = error(413, "payload_too_large", "Request body must be at most 16384 bytes");
  public func rateLimited() : HttpResponse = error(429, "rate_limited", "Too many requests. Retry later.");

  public func fromPublicError(e : Types.PublicError) : HttpResponse {
    switch (e) {
      case (#invalidKey) { error(401, "invalid_key", "The API key is missing, unknown, or rotated") };
      case (#invalidToken) { error(401, "invalid_token", "The thread token is missing or wrong") };
      case (#notFound) { notFound() };
      case (#originNotAllowed) { error(403, "origin_not_allowed", "Origin not in the project allowlist") };
      case (#archived) { error(403, "project_archived", "The project no longer accepts feedback") };
      case (#invalid(msg)) { badRequest(msg) };
      case (#rateLimited) { rateLimited() };
    };
  };

  // ── JSON encoding ────────────────────────────────────────────────────

  /// Nanoseconds → milliseconds.
  public func ms(ns : Int) : Json = #Number(#Int(ns / 1_000_000));

  func nat(n : Nat) : Json = #Number(#Int(n));

  public func messageJson(m : Types.Message) : Json {
    #Object([
      ("id", nat(m.id)),
      ("author", #String(FeedbackLib.authorText(m.author))),
      ("body", #String(m.body)),
      ("createdAt", ms(m.createdAt)),
    ]);
  };

  public func threadJson(f : Types.FeedbackInternal) : Json {
    #Object([
      ("id", nat(f.id)),
      ("projectId", #String(f.projectId)),
      ("kind", #String(FeedbackLib.kindText(f.kind))),
      ("status", #String(FeedbackLib.statusText(f.status))),
      ("title", #String(f.title)),
      ("message", #String(f.message)),
      ("createdAt", ms(f.createdAt)),
      ("updatedAt", ms(f.updatedAt)),
      ("messages", #Array(f.messages.toArray().map(messageJson))),
    ]);
  };

  public func receiptJson(id : Nat, token : Text, status : Types.Status, createdAt : Int) : Json {
    #Object([
      ("id", nat(id)),
      ("token", #String(token)),
      ("status", #String(FeedbackLib.statusText(status))),
      ("createdAt", ms(createdAt)),
    ]);
  };

  public func healthJson() : Json {
    #Object([("ok", #Bool(true)), ("service", #String("agora")), ("version", #String("1"))]);
  };

  // ── JSON decoding ────────────────────────────────────────────────────

  /// Reject numbers that are slow to convert. The cost of a number grows with
  /// the square of its digits, and an exponent such as `1e-300` costs more than
  /// 1 M instructions. A valid submission has at most 20 metadata values.
  func checkNumbers(body : Blob) : Result.Result<(), Text> {
    var inString = false;
    var escaped = false;
    var length = 0; // bytes of the current number
    var exponents = 0;
    for (byte in body.values()) {
      if (inString) {
        if (escaped) { escaped := false } else if (byte == 0x5C) { escaped := true } else if (byte == 0x22) {
          inString := false;
        };
      } else {
        switch (byte) {
          case (0x30 or 0x31 or 0x32 or 0x33 or 0x34 or 0x35 or 0x36 or 0x37 or 0x38 or 0x39 or 0x2B or 0x2D or 0x2E) {
            // 0-9 + - .
            length += 1;
          };
          case (0x65 or 0x45) {
            // e E, also the last letter of `true` and `false`
            if (length > 0) {
              length += 1;
              exponents += 1;
            };
          };
          case (_) {
            length := 0;
            if (byte == 0x22) { inString := true };
          };
        };
        if (length > maxNumberBytes) { return #err("numbers must have at most 32 characters") };
        if (exponents > maxExponents) { return #err("at most 20 numbers can have an exponent") };
      };
    };
    #ok;
  };

  /// Parse a UTF-8 body into a JSON object's fields.
  public func parseObject(body : Blob) : Result.Result<[(Text, Json)], Text> {
    switch (checkNumbers(body)) {
      case (#err(msg)) { return #err(msg) };
      case (#ok) {};
    };
    switch (Json.parseBlob(body)) {
      case (?#Object(fields)) { #ok(fields) };
      case (?_) { #err("Request body must be a JSON object") };
      case null { #err("Request body must be valid UTF-8 JSON") };
    };
  };

  /// Last occurrence of a field (null when absent).
  public func field(fields : [(Text, Json)], name : Text) : ?Json {
    var found : ?Json = null;
    for ((k, v) in fields.values()) {
      if (k == name) { found := ?v };
    };
    found;
  };

  /// Optional string field: absent or null → null; non-string → error.
  public func optText(fields : [(Text, Json)], name : Text) : Result.Result<?Text, Text> {
    switch (field(fields, name)) {
      case null { #ok(null) };
      case (?#Null) { #ok(null) };
      case (?#String(s)) { #ok(?s) };
      case (?_) { #err(name # " must be a string") };
    };
  };

  func scalarText(j : Json) : ?Text {
    switch (j) {
      case (#String(s)) { ?s };
      case (#Bool(b)) { ?b.toText() };
      case (#Number(#Int(i))) { ?i.toText() };
      case (#Number(#Float(_))) { ?j.stringify() };
      case (_) { null };
    };
  };

  /// A submission body: `(input, honeypotFilled)`.
  public func decodeSubmission(fields : [(Text, Json)]) : Result.Result<(Types.SubmitInput, Bool), Text> {
    let honeypot = switch (field(fields, "website")) {
      case null { false };
      case (?#Null) { false };
      case (?#String(s)) { not s.trim(#char ' ').isEmpty() };
      case (?_) { true };
    };
    let kind : Types.Kind = switch (field(fields, "kind")) {
      case null { #general };
      case (?#Null) { #general };
      case (?#String(s)) {
        switch (FeedbackLib.kindFromText(s)) {
          case (?k) { k };
          case null { return #err("kind must be one of: bug, feature, question, general") };
        };
      };
      case (?_) { return #err("kind must be one of: bug, feature, question, general") };
    };
    let message = switch (field(fields, "message")) {
      case (?#String(s)) { s };
      case (null or ?#Null) { "" };
      case (?_) { return #err("message must be a string") };
    };
    let title = switch (optText(fields, "title")) { case (#ok(v)) { v }; case (#err(e)) { return #err(e) } };
    let name = switch (optText(fields, "name")) { case (#ok(v)) { v }; case (#err(e)) { return #err(e) } };
    let email = switch (optText(fields, "email")) { case (#ok(v)) { v }; case (#err(e)) { return #err(e) } };
    let userId = switch (optText(fields, "userId")) { case (#ok(v)) { v }; case (#err(e)) { return #err(e) } };
    let metadata = List.empty<(Text, Text)>();
    switch (field(fields, "metadata")) {
      case (null or ?#Null) {};
      case (?#Object(entries)) {
        for ((k, v) in entries.values()) {
          // One entry over the limit is enough for the validation to reject it.
          if (metadata.size() > Validation.maxMetadataKeys) { break };
          switch (v) {
            case (#Null) {};
            case (_) {
              switch (scalarText(v)) {
                case (?t) { metadata.add((k, t)) };
                case null { return #err("metadata values must be strings") };
              };
            };
          };
        };
      };
      case (?_) { return #err("metadata must be an object") };
    };
    #ok(({ kind; message; title; name; email; userId; metadata = metadata.toArray() }, honeypot));
  };

  /// `{"body": "..."}` of a follow-up message.
  public func decodeMessageBody(fields : [(Text, Json)]) : Result.Result<Text, Text> {
    switch (field(fields, "body")) {
      case (?#String(s)) { #ok(s) };
      case (null or ?#Null) { #ok("") };
      case (?_) { #err("body must be a string") };
    };
  };
};
