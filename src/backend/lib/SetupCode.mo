import Blob "mo:core/Blob";
import Char "mo:core/Char";
import Debug "mo:core/Debug";
import Map "mo:core/Map";
import Nat8 "mo:core/Nat8";
import Principal "mo:core/Principal";
import Random "mo:core/Random";
import Set "mo:core/Set";
import Text "mo:core/Text";
import Time "mo:core/Time";
import RateLimit "RateLimit";
import TextUtil "TextUtil";

/// The setup code of a new install: 128 random bits that the canister writes to
/// its log. The first person who enters it becomes the first admin. The code
/// exists only while there is no admin.
module {
  /// Transient. An upgrade of an install with no admin makes a new code, and the old one stops.
  public type State = {
    var code : ?Text;
    var writtenAt : Int;
    /// Start of the minute that `wrongTries` counts.
    var triesFrom : Int;
    wrongTries : Map.Map<Principal, Nat>;
  };

  /// Hex characters of a code (16 bytes).
  public let size = 32;
  public let wrongTriesPerMinute = 5;

  // A code with its separators has 39 characters.
  let maxInput = 64;

  public func new() : State {
    { var code = null; var writtenAt = 0; var triesFrom = 0; wrongTries = Map.empty() };
  };

  /// Groups of 4 characters: "0a1b-2c3d-…". A person reads and copies it more easily.
  public func grouped(code : Text) : Text {
    var out = "";
    var n = 0;
    for (c in code.chars()) {
      if (n > 0 and n % 4 == 0) { out #= "-" };
      out #= c.toText();
      n += 1;
    };
    out;
  };

  /// The 32 hex characters of an input in lowercase, without "-" and white space. `null` for each other input.
  public func normalize(input : Text) : ?Text {
    if (input.size() > maxInput) { return null };
    var out = "";
    for (c in input.toLower().chars()) {
      if ((c >= '0' and c <= '9') or (c >= 'a' and c <= 'f')) {
        out #= c.toText();
      } else if (c != '-' and not c.isWhitespace()) {
        return null;
      };
    };
    if (out.size() == size) { ?out } else { null };
  };

  /// Reads all characters also after a difference, so the work does not show how much of the input is correct.
  public func matches(code : Text, input : Text) : Bool {
    let ?given = normalize(input) else return false;
    let a = code.encodeUtf8();
    let b = given.encodeUtf8();
    if (a.size() != b.size()) { return false };
    var difference : Nat8 = 0;
    for (i in a.keys()) { difference |= a[i] ^ b[i] };
    difference == 0;
  };

  public func logLine(code : Text) : Text {
    "Setup code: " # grouped(code) # " (sign in to Agora and enter it to become the first admin; it works one time)";
  };

  /// Writes the code to the canister log, one time in a minute at most. Returns `false` if it is too early.
  /// The log is the only place that shows the code.
  func write(self : State, code : Text, now : Int) : Bool {
    if (self.writtenAt != 0 and now - self.writtenAt < RateLimit.minuteNs) { return false };
    self.writtenAt := now;
    Debug.print(logLine(code));
    true;
  };

  /// While there is no admin: makes the code if there is none, and writes it to the log.
  public func ensure(self : State, admins : Set.Set<Principal>) : async* Bool {
    if (not admins.isEmpty()) { return false };
    switch (self.code) {
      case (?code) { return write(self, code, Time.now()) };
      case null {};
    };
    let random = await Random.blob();
    // During the await, an admin can come, or another call can make the code.
    if (not admins.isEmpty()) { return false };
    let code = self.code ?? TextUtil.hex(random.toArray(), size / 2);
    self.code := ?code;
    write(self, code, Time.now());
  };

  public type Claim = { #ok; #wrong; #rateLimited };

  /// After too many wrong tries, the correct code is refused too. The limit is for each caller, so a stranger cannot
  /// lock out the owner. A stranger can use many identities, but 128 random bits stay too many to guess.
  public func claim(self : State, caller : Principal, input : Text, now : Int) : Claim {
    let minute = now - now % RateLimit.minuteNs;
    if (self.triesFrom != minute) {
      self.triesFrom := minute;
      self.wrongTries.clear();
    };
    let wrong = self.wrongTries.get(caller) ?? 0;
    if (wrong >= wrongTriesPerMinute) { return #rateLimited };
    let ?code = self.code else return #wrong;
    if (matches(code, input)) { return #ok };
    self.wrongTries.add(caller, wrong + 1);
    #wrong;
  };

  /// The first admin exists: the code stops.
  public func stop(self : State) {
    self.code := null;
    self.wrongTries.clear();
  };
};
