import Principal "mo:core/Principal";
import Text "mo:core/Text";
import SetupCode "../src/backend/lib/SetupCode";

let code = "00010aff102030405060708090a0b0c0";
let minute = 60_000_000_000;
let owner = Principal.fromText("aaaaa-aa");
let stranger = Principal.fromText("ryjl3-tyaaa-aaaaa-aaaba-cai");

func withCode() : SetupCode.State {
  let s = SetupCode.new();
  s.code := ?code;
  s;
};

// Normalize accepts separators, white space and capital letters.
do {
  assert SetupCode.grouped(code) == "0001-0aff-1020-3040-5060-7080-90a0-b0c0";
  assert SetupCode.normalize(code) == ?code;
  assert SetupCode.normalize(" 0001-0AFF-1020-3040 5060-7080-90a0-b0c0\n") == ?code;
};

// Normalize refuses each other input.
do {
  assert SetupCode.normalize("") == null;
  assert SetupCode.normalize("0001") == null;
  assert SetupCode.normalize(code # "0") == null;
  assert SetupCode.normalize("g0010aff102030405060708090a0b0c0") == null;
  assert SetupCode.normalize(code # "                                 ") == null;
};

// Matches finds a difference at each end.
do {
  assert SetupCode.matches(code, SetupCode.grouped(code));
  assert not SetupCode.matches(code, "10010aff102030405060708090a0b0c0");
  assert not SetupCode.matches(code, "00010aff102030405060708090a0b0c1");
  assert not SetupCode.matches(code, "");
};

// 5 wrong tries stop a caller for the minute, also with the correct code.
do {
  let s = withCode();
  for (_ in [1, 2, 3, 4, 5].values()) { assert s.claim(stranger, "0", minute) == #wrong };
  assert s.claim(stranger, code, minute) == #rateLimited;
  assert s.claim(stranger, code, 2 * minute - 1) == #rateLimited;
  // They do not stop another caller.
  assert s.claim(owner, code, minute) == #ok;
  assert s.claim(stranger, "0", 2 * minute) == #wrong;
};

// No code means that no input is correct.
do {
  let s = withCode();
  s.stop();
  assert s.claim(owner, code, minute) == #wrong;
  assert SetupCode.new().claim(owner, "", minute) == #wrong;
};

// The log line holds the grouped code.
do {
  assert SetupCode.logLine(code).startsWith(#text("Setup code: " # SetupCode.grouped(code) # " "));
};
