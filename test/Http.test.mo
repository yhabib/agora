import Text "mo:core/Text";
import Http "../src/backend/lib/Http";

func accepts(body : Text) : Bool {
  switch (Http.parseObject(body.encodeUtf8())) { case (#ok(_)) { true }; case (#err(_)) { false } };
};
func repeat(text : Text, times : Nat) : Text {
  var out = "";
  var i = 0;
  while (i < times) { out #= text; i += 1 };
  out;
};

// Slow numbers are rejected before the parse.
assert accepts("{\"n\": " # repeat("9", 32) # "}");
assert not accepts("{\"n\": " # repeat("9", 33) # "}");
assert not accepts("{\"n\": 0." # repeat("1", 15_000) # "}");
assert accepts("{\"n\": [" # repeat("1e-300,", 19) # "1E-300]}");
assert not accepts("{\"n\": [" # repeat("1e-300,", 20) # "1e-300]}");

// Digits in a string, and the letter "e" of a literal, are not numbers.
assert accepts("{\"s\": \"" # repeat("1e5 \\\" ", 100) # repeat("1", 100) # "\"}");
assert accepts("{\"s\": \"\\\\\", \"list\": [" # repeat("true,false,-1.5,", 100) # "null]}");

// Paths: slashes at the end do not count, and a long path is not a route.
assert Http.parseUrl("/api/v1/health").path == "/api/v1/health";
assert Http.parseUrl("/api/v1/health" # repeat("/", 7_000) # "?key=a=b&x=1#y").path == "/api/v1/health";
assert Http.parseUrl("/api/v1/health/?key=a=b&x=1").param("key") == ?"a=b";
assert Http.parseUrl("").path == "/";
assert Http.parseUrl("///").path == "/";
assert Http.parseUrl("/api/v1/feedback/" # repeat("9", 200)).path == "/";
assert Http.parseUrl("/api/v1/health?" # repeat("a", 9_000)).path == "/";

// Headers: the case of the name does not count, and a long value is no value.
assert Http.header([("X-Agora-Key", " k ")], "x-agora-key") == ?"k";
assert Http.header([("X-Agora-Kez", "k")], "x-agora-key") == null;
assert Http.header([("Origin", repeat("a", 9_000))], "origin") == ?"";
