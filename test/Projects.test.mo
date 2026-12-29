import Array "mo:core/Array";
import Iter "mo:core/Iter";
import List "mo:core/List";
import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Text "mo:core/Text";
import Types "../src/backend/types";
import FeedbackLib "../src/backend/lib/Feedback";
import ProjectsLib "../src/backend/lib/Projects";

// The counts of a project, the closed filter, and `getFeedbackMany`.

let store = Map.empty<Nat, Types.FeedbackInternal>();
func add(id : Nat, projectId : Text, status : Types.Status, unread : Bool, at : Int) : Types.FeedbackInternal {
  let f = FeedbackLib.new(id, projectId, "agt_x", { kind = #bug; message = "m"; title = null; name = null; email = null; userId = null; metadata = [] }, at);
  f.status := status;
  f.unread := unread;
  store.add(id, f);
  f;
};
ignore add(1, "a", #new, true, 10);
ignore add(2, "a", #planned, false, 40);
ignore add(3, "a", #inProgress, false, 30);
ignore add(4, "a", #done, true, 20);
ignore add(5, "a", #declined, false, 15);
ignore add(6, "b", #new, true, 99);

func check(c : ProjectsLib.Counts, expected : (Nat, Nat, Nat, Nat, ?Int)) {
  assert (c.feedbackCount, c.unreadCount, c.openCount, c.waitingCount, c.lastFeedbackAt) == expected;
};
let all = ProjectsLib.countAll(store);
for ((id, expected) in [("a", (5, 2, 3, 2, ?40 : ?Int)), ("b", (1, 1, 1, 0, ?99 : ?Int))].values()) {
  check(all.get(id) ?? ProjectsLib.noCounts(), expected);
  check(ProjectsLib.countFor(store, id), expected);
};
check(ProjectsLib.countFor(store, "none"), (0, 0, 0, 0, null));

// Open and closed divide the threads. An old client sends no `closedOnly`.
func matching(openOnly : Bool, closedOnly : ?Bool) : [Nat] {
  let q : Types.ListQuery = {
    projectId = ?"a"; status = null; kind = null; priority = null; tag = null; search = null;
    unreadOnly = false; openOnly; closedOnly; sort = #newest; offset = 0; limit = 50;
  };
  store.values().filter(func f = f.matches(q, null, null)).map(func f = f.id).toArray();
};
assert matching(false, null) == [1, 2, 3, 4, 5];
assert matching(false, ?false) == [1, 2, 3, 4, 5];
assert matching(false, ?true) == [4, 5];
assert matching(true, null) == [1, 2, 3];

// Many: the order of the ids, no id two times, and the unknown ids apart.
func ids(r : Types.ManyResult) : ([Nat], [Nat], [Nat]) { (r.items.map(func f = f.id), r.missing, r.rest) };
assert ids(FeedbackLib.many(store, [3, 77, 1, 3, 6])) == ([3, 1, 6], [77], []);
assert ids(FeedbackLib.many(store, [])) == ([], [], []);

// 1 MB in each of 4 threads: one fits in an answer, and the others wait in order.
var body = "";
for (_ in Nat.range(0, 5_000)) { body #= "🎉" };
for (id in Nat.range(10, 14)) {
  let f = add(id, "c", #new, true, 0);
  for (_ in Nat.range(0, 50)) { ignore f.addMessage(#admin, body, 0) };
};
assert ids(FeedbackLib.many(store, [10, 1, 11, 2, 12, 77])) == ([10, 1], [77], [11, 2, 12]);
assert ids(FeedbackLib.many(store, [11, 2, 12])) == ([11, 2], [], [12]);
