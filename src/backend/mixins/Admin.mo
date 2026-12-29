import Principal "mo:core/Principal";
import Set "mo:core/Set";
import Types "../types";
import Auth "../lib/Auth";
import SetupCode "../lib/SetupCode";

mixin (admins : Set.Set<Principal>, setup : SetupCode.State) {
  public query ({ caller }) func whoami() : async Types.Me {
    {
      principal = caller;
      isAdmin = admins.isAdmin(caller);
      isController = caller.isController();
    };
  };

  public query ({ caller }) func listAdmins() : async Types.Result_Admins {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    #ok(admins.toArray());
  };

  /// Controllers (bootstrap) and existing admins may add admins.
  public shared ({ caller }) func addAdmin(p : Principal) : async Types.Result_ {
    if (caller.isAnonymous() or not (caller.isController() or admins.isAdmin(caller))) {
      return #err(#notAuthorized);
    };
    if (p.isAnonymous()) {
      return #err(#invalid("the anonymous principal cannot be an admin"));
    };
    admins.add(p);
    setup.stop();
    #ok;
  };

  public shared ({ caller }) func removeAdmin(p : Principal) : async Types.Result_ {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    if (not admins.contains(p)) { return #err(#notFound) };
    if (admins.size() <= 1) {
      return #err(#invalid("cannot remove the last admin"));
    };
    admins.remove(p);
    #ok;
  };
};
