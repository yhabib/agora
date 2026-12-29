import Int "mo:core/Int";
import Iter "mo:core/Iter";
import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Text "mo:core/Text";
import Time "mo:core/Time";
import Types "../types";
import Entropy "../lib/Entropy";
import Http "../lib/Http";
import PublicLib "../lib/Public";
import RateLimit "../lib/RateLimit";

/// Public HTTP + JSON API (see docs/API.md). Every request is upgraded to an
/// update call so responses go through consensus.
mixin (
  projects : Map.Map<Text, Types.ProjectInternal>,
  apiKeys : Map.Map<Text, Text>,
  feedback : Map.Map<Nat, Types.FeedbackInternal>,
  counters : Types.Counters,
  limiter : RateLimit.Limiter,
) {
  public query func http_request(_request : Types.HttpRequest) : async Types.HttpResponse {
    Http.upgradeResponse();
  };

  public shared func http_request_update(request : Types.HttpRequest) : async Types.HttpResponse {
    let method = request.method.toUpper();
    if (method == "OPTIONS") { return Http.noContent() };
    let url = Http.parseUrl(request.url);
    let segs = Http.segments(url.path);
    let n = segs.size();
    if (n < 3 or segs[0] != "api" or segs[1] != "v1") { return Http.notFound() };

    if (n == 3 and segs[2] == "health") {
      if (method != "GET" and method != "HEAD") { return Http.methodNotAllowed() };
      return Http.json(200, Http.healthJson());
    };

    if (segs[2] != "feedback") { return Http.notFound() };

    if (n == 3) {
      if (method != "POST") { return Http.methodNotAllowed() };
      return await* httpSubmit(request, url);
    };

    let ?id = segs[3].toNat() else return Http.notFound();

    if (n == 4) {
      if (method != "GET") { return Http.methodNotAllowed() };
      return httpGetThread(request, url, id);
    };

    if (n == 5 and segs[4] == "messages") {
      if (method != "POST") { return Http.methodNotAllowed() };
      return httpPostMessage(request, url, id);
    };

    Http.notFound();
  };

  // ── Handlers ─────────────────────────────────────────────────────────

  /// `X-Agora-Key`, else `Authorization: Bearer`, else `?key=` (for browsers
  /// behind gateways whose CORS preflight does not allow custom headers).
  func httpApiKey(request : Types.HttpRequest, url : Http.Url) : Text {
    switch (Http.header(request.headers, "x-agora-key")) {
      case (?k) { return k };
      case null {};
    };
    switch (httpBearer(request)) {
      case (?k) { return k };
      case null {};
    };
    url.param("key") ?? "";
  };

  func httpToken(request : Types.HttpRequest, url : Http.Url) : Text {
    switch (Http.header(request.headers, "x-agora-token")) {
      case (?t) { return t };
      case null {};
    };
    switch (url.param("token")) {
      case (?t) { return t };
      case null {};
    };
    httpBearer(request) ?? "";
  };

  func httpBearer(request : Types.HttpRequest) : ?Text {
    let ?auth = Http.header(request.headers, "authorization") else return null;
    if (auth.size() > 7 and auth.toLower().startsWith(#text "bearer ")) {
      let words = auth.split(#char ' ').filter(func w = not w.isEmpty());
      ignore words.next();
      return words.next();
    };
    null;
  };

  func httpSubmit(request : Types.HttpRequest, url : Http.Url) : async* Types.HttpResponse {
    if (request.body.size() > Http.maxBodyBytes) { return Http.payloadTooLarge() };
    let origin = Http.header(request.headers, "origin");
    let apiKey = httpApiKey(request, url);
    switch (PublicLib.resolveKey(projects, apiKeys, apiKey, origin)) {
      case (#err(e)) { return Http.fromPublicError(e) };
      case (#ok(_)) {};
    };
    let fields = switch (Http.parseObject(request.body)) {
      case (#ok(f)) { f };
      case (#err(msg)) { return Http.badRequest(msg) };
    };
    let (input, honeypot) = switch (Http.decodeSubmission(fields)) {
      case (#ok(v)) { v };
      case (#err(msg)) { return Http.badRequest(msg) };
    };
    let now = Time.now();
    if (honeypot) {
      // Pretend success; store nothing.
      let fake = "agt_" # Entropy.pseudoHex(Int.abs(now) + counters.nextFeedbackId, 24);
      return Http.json(201, Http.receiptJson(counters.nextFeedbackId, fake, #new, now));
    };
    let (projectId, clean) = switch (PublicLib.prepareSubmission(projects, apiKeys, limiter, apiKey, input, origin, now)) {
      case (#ok(v)) { v };
      case (#err(e)) { return Http.fromPublicError(e) };
    };
    let token = await* Entropy.newThreadToken();
    switch (PublicLib.storeSubmission(projects, feedback, counters, projectId, clean, token, Time.now())) {
      case (#ok(f)) { Http.json(201, Http.receiptJson(f.id, token, f.status, f.createdAt)) };
      case (#err(e)) { Http.fromPublicError(e) };
    };
  };

  func httpGetThread(request : Types.HttpRequest, url : Http.Url, id : Nat) : Types.HttpResponse {
    let token = httpToken(request, url);
    if (token.isEmpty()) {
      return Http.fromPublicError(#invalidToken);
    };
    switch (PublicLib.authThread(projects, feedback, id, token, Http.header(request.headers, "origin"))) {
      case (#ok(f)) { Http.json(200, Http.threadJson(f)) };
      case (#err(e)) { Http.fromPublicError(e) };
    };
  };

  func httpPostMessage(request : Types.HttpRequest, url : Http.Url, id : Nat) : Types.HttpResponse {
    if (request.body.size() > Http.maxBodyBytes) { return Http.payloadTooLarge() };
    let token = httpToken(request, url);
    if (token.isEmpty()) {
      return Http.fromPublicError(#invalidToken);
    };
    let origin = Http.header(request.headers, "origin");
    // Authenticate before parsing so a wrong token is reported as such.
    switch (PublicLib.authThread(projects, feedback, id, token, origin)) {
      case (#err(e)) { return Http.fromPublicError(e) };
      case (#ok(_)) {};
    };
    let fields = switch (Http.parseObject(request.body)) {
      case (#ok(f)) { f };
      case (#err(msg)) { return Http.badRequest(msg) };
    };
    let body = switch (Http.decodeMessageBody(fields)) {
      case (#ok(b)) { b };
      case (#err(msg)) { return Http.badRequest(msg) };
    };
    switch (PublicLib.postUserMessage(projects, feedback, limiter, id, token, body, origin, Time.now())) {
      case (#ok((_, msg))) { Http.json(201, #Object([("message", Http.messageJson(msg))])) };
      case (#err(e)) { Http.fromPublicError(e) };
    };
  };
};
