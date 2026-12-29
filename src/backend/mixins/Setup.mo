import Principal "mo:core/Principal";
import Set "mo:core/Set";
import Time "mo:core/Time";
import Types "../types";
import SetupCode "../lib/SetupCode";

/// The first admin of a new install. With an admin, each method here refuses.
mixin (admins : Set.Set<Principal>, setup : SetupCode.State) {
  /// `false` on a new install: the admin UI then asks for the setup code.
  public query func hasAdmin() : async Bool {
    not admins.isEmpty();
  };

  /// The caller becomes the first admin. The code is in the canister log.
  public shared ({ caller }) func claimAdmin(code : Text) : async Types.Result_ {
    if (caller.isAnonymous() or not admins.isEmpty()) { return #err(#notAuthorized) };
    switch (setup.claim(caller, code, Time.now())) {
      case (#wrong) { #err(#invalid("invalid setup code")) };
      case (#rateLimited) { #err(#rateLimited) };
      case (#ok) {
        admins.add(caller);
        setup.stop();
        #ok;
      };
    };
  };

  /// Writes the setup code to the canister log again, one time in a minute at most. The answer has no part of the code.
  public shared ({ caller }) func writeSetupCode() : async Types.Result_ {
    if (caller.isAnonymous() or not admins.isEmpty()) { return #err(#notAuthorized) };
    if (await* SetupCode.ensure(setup, admins)) { #ok } else { #err(#rateLimited) };
  };
};
