export const LIST_ID = "feedback-list";

/** Moves the focus to the thread list. On a phone the list is hidden, so `from` only loses the focus. */
export function focusList(from?: HTMLElement) {
  const list = document.getElementById(LIST_ID);
  if (list) list.focus({ preventScroll: true });
  else from?.blur();
}
