// Android's Back (the button, or a swipe in from the side of the screen) closes an installed web
// app that has nowhere to go back to. A swipe that starts at the edge is easy to make while
// steering a sled or dragging a fishing line, so a kid could throw the whole game away with it,
// and opening the app again started over. Now the first Back never leaves the app: it closes a
// pop-up, or says how to stop playing. A second Back in a row, with no touch between, still leaves.
//
// How: the page keeps one extra step in the browser's history (kqStay) for Back to use up. It is
// added at a touch, because Chrome skips steps that a page adds by itself. The screens with a step
// of their own (the camera, the print pages, the big sheet music) sit on top of it as before.

/** onBack(): Back was pressed, and the app stays. */
export function guardBack(onBack) {
  const armed = () => Boolean(history.state?.kqStay);
  const arm = () => { if (!armed()) history.pushState({ ...(history.state || {}), kqStay: true }, ''); };
  for (const type of ['pointerup', 'keyup']) window.addEventListener(type, arm, { capture: true, passive: true });
  window.addEventListener('popstate', () => { if (!armed()) onBack(); });
}
