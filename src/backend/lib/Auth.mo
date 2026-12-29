import Principal "mo:core/Principal";
import Set "mo:core/Set";

/// Admin authorization helpers.
module {
  public type Admins = Set.Set<Principal>;

  /// Non-anonymous caller in the admin set.
  public func isAdmin(self : Admins, caller : Principal) : Bool {
    not caller.isAnonymous() and self.contains(caller);
  };
};
