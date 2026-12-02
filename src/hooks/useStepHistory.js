import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

// Gives each form step a history entry, so the browser or Android Back button
// and the iOS swipe return to the previous step instead of leaving the form.
export function useStepHistory(step, navigate) {
  const depth = useRef(0);
  const shown = useRef(step);
  const resetting = useRef(false);
  const goingBackAt = useRef(-Infinity);
  const onNavigate = useRef(navigate);
  useLayoutEffect(() => {
    onNavigate.current = navigate;
  });

  const write = useCallback((method, previous) => {
    try {
      window.history[method](
        {
          registrationStep: shown.current,
          registrationDepth: depth.current,
          registrationPrevious: previous,
        },
        "",
      );
    } catch {
      /* Browsers may limit history calls; step navigation still works. */
    }
  }, []);

  useEffect(() => {
    const saved = window.history.state?.registrationDepth;
    depth.current = Number.isInteger(saved) ? saved : 0;
    write("replaceState");
    const onPopState = ({ state }) => {
      goingBackAt.current = -Infinity;
      if (resetting.current) {
        // This can arrive before React has rendered step 1.
        resetting.current = false;
        depth.current = state?.registrationDepth ?? 0;
        write("replaceState");
        return;
      }
      if (!Number.isInteger(state?.registrationStep)) {
        // An in-page link, such as the skip link, added this entry.
        depth.current += 1;
        write("replaceState");
        return;
      }
      depth.current = state.registrationDepth;
      shown.current = onNavigate.current(state.registrationStep);
      if (shown.current !== state.registrationStep) write("replaceState");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [write]);

  useEffect(() => {
    if (shown.current === step) return;
    const previous = shown.current;
    shown.current = step;
    depth.current += 1;
    write("pushState", previous);
  }, [step, write]);

  // Reuses the entry the visitor came from, so Back does not grow the history.
  const back = useCallback(() => {
    // Repeated presses before the browser answers would leave the form.
    if (performance.now() - goingBackAt.current < 500) return true;
    if (window.history.state?.registrationPrevious !== shown.current - 1)
      return false;
    goingBackAt.current = performance.now();
    window.history.back();
    return true;
  }, []);

  const reset = useCallback(() => {
    shown.current = 1;
    if (depth.current > 0) {
      resetting.current = true;
      window.history.go(-depth.current);
    } else write("replaceState");
  }, [write]);

  return { back, reset };
}
