import List "mo:core/List";
import Nat "mo:core/Nat";
import Types "../src/backend/types";
import FeedbackLib "../src/backend/lib/Feedback";

// The limits on the size of a thread.

func thread() : Types.FeedbackInternal {
  FeedbackLib.new(1, "p", "agt_x", { kind = #bug; message = "m"; title = null; name = null; email = null; userId = null; metadata = [] }, 0);
};
func add(f : Types.FeedbackInternal, author : Types.Author, body : Text, times : Nat) {
  for (_ in Nat.range(0, times)) { ignore f.addMessage(author, body, 0) };
};
func repeat(text : Text, times : Nat) : Text {
  var out = "";
  for (_ in Nat.range(0, times)) { out #= text };
  out;
};

// 10 user messages in a row, then a reply makes room again.
let chat = thread();
add(chat, #user, "x", 9);
assert chat.userLimit("x") == null;
add(chat, #user, "x", 1);
assert chat.userLimit("x") != null;
assert chat.replyLimit("x") == null;
add(chat, #admin, "x", 1);
assert chat.userLimit("x") == null;

// 200 messages for the user, 300 for the team.
add(chat, #admin, "x", 188);
assert chat.messages.size() == 199;
assert chat.userLimit("x") == null;
add(chat, #admin, "x", 1);
assert chat.userLimit("x") != null;
add(chat, #admin, "x", 99);
assert chat.replyLimit("x") == null;
add(chat, #admin, "x", 1);
assert chat.replyLimit("x") != null;

// 100 notes. A deleted note makes room again.
for (_ in Nat.range(0, 99)) { chat.addNote("n", 0) };
assert chat.noteLimit("n") == null;
chat.addNote("n", 0);
assert chat.noteLimit("n") != null;
assert chat.deleteNote(1);
assert chat.noteLimit("n") == null;

// The largest messages (5,000 emoji, 20 KB) reach the limit on the bytes first.
let big = repeat("🎉", 5_000);
let long = thread();
add(long, #admin, big, 48);
assert long.userLimit(big) == null;
add(long, #admin, big, 1);
assert long.userLimit(big) != null;
add(long, #admin, big, 25);
assert long.replyLimit(big) != null and long.noteLimit(big) != null;
assert long.replyLimit("short") == null;
assert long.size() < 1_500_000;
