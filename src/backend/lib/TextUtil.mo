import Char "mo:core/Char";
import Iter "mo:core/Iter";
import Nat8 "mo:core/Nat8";
import Text "mo:core/Text";

/// Small, pure text helpers.
module {
  /// Trim leading/trailing whitespace (spaces, tabs, newlines…).
  public func trimWs(self : Text) : Text {
    self.trim(#predicate(func c = c.isWhitespace()));
  };

  /// Trim; empty → null.
  public func optional(value : ?Text) : ?Text {
    switch (value) {
      case null { null };
      case (?v) {
        let t = trimWs(v);
        if (t.isEmpty()) { null } else { ?t };
      };
    };
  };

  /// First `n` characters of `self`.
  public func take(self : Text, n : Nat) : Text {
    var out = "";
    var i = 0;
    for (c in self.toIter()) {
      if (i >= n) { return out };
      out #= c.toText();
      i += 1;
    };
    out;
  };

  /// Truncate to at most `max` characters total, ending in "…" when cut.
  public func truncate(self : Text, max : Nat) : Text {
    if (self.size() <= max or max == 0) { return take(self, max) };
    take(self, max - 1 : Nat) # "…";
  };

  /// First line of a text (up to the first newline).
  public func firstLine(self : Text) : Text {
    switch (self.split(#predicate(func c = c == '\n' or c == '\r')).next()) {
      case (?line) { trimWs(line) };
      case null { "" };
    };
  };

  /// Replace newlines/tabs with single spaces.
  public func flatten(self : Text) : Text {
    self.map(func c = if (c == '\n' or c == '\r' or c == '\t') { ' ' } else { c });
  };

  /// `^[a-z0-9][a-z0-9-]{1,39}$`
  public func isSlug(self : Text) : Bool {
    let n = self.size();
    if (n < 2 or n > 40) { return false };
    var first = true;
    for (c in self.toIter()) {
      let lowerAlnum = (c >= 'a' and c <= 'z') or (c >= '0' and c <= '9');
      if (first) {
        if (not lowerAlnum) { return false };
        first := false;
      } else if (not lowerAlnum and c != '-') {
        return false;
      };
    };
    true;
  };

  let hexDigits : [Char] = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'a', 'b', 'c', 'd', 'e', 'f'];

  /// Lowercase hex of the first `nBytes` bytes.
  public func hex(bytes : [Nat8], nBytes : Nat) : Text {
    var out = "";
    var i = 0;
    for (b in bytes.values()) {
      if (i >= nBytes) { return out };
      let v = b.toNat();
      out #= hexDigits[v / 16].toText() # hexDigits[v % 16].toText();
      i += 1;
    };
    out;
  };

  /// Is every character a lowercase hex digit?
  public func isHex(self : Text) : Bool {
    self.toIter().all(func c = (c >= '0' and c <= '9') or (c >= 'a' and c <= 'f'));
  };
};
