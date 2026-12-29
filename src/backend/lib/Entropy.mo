import Array "mo:core/Array";
import Blob "mo:core/Blob";
import Nat "mo:core/Nat";
import Random "mo:core/Random";
import TextUtil "TextUtil";

/// Unpredictable identifiers from the management canister's `raw_rand`
/// (no cycles attached).
module {
  /// `nBytes` (≤ 32) random bytes as lowercase hex.
  public func randomHex(nBytes : Nat) : async* Text {
    let blob = await Random.blob();
    TextUtil.hex(blob.toArray(), nBytes);
  };

  /// Project API key: `agp_` + 32 hex chars.
  public func newApiKey() : async* Text {
    "agp_" # (await* randomHex(16));
  };

  /// Non-cryptographic hex for decoys (honeypot responses) — never for real
  /// credentials. A 64-bit LCG seeded from `seed`.
  public func pseudoHex(seed : Nat, nBytes : Nat) : Text {
    var state = seed % 18_446_744_073_709_551_616;
    let bytes = Array.tabulate(
      nBytes,
      func _ {
        state := (state * 6_364_136_223_846_793_005 + 1_442_695_040_888_963_407) % 18_446_744_073_709_551_616;
        (state / 72_057_594_037_927_936).toNat8();
      },
    );
    TextUtil.hex(bytes, nBytes);
  };

  /// Thread token: `agt_` + 48 hex chars.
  public func newThreadToken() : async* Text {
    "agt_" # (await* randomHex(24));
  };
};
