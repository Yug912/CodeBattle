import { createContext, useContext, useMemo, useState } from 'react';

/** Day 6 proctoring: "focus mode" hides the navbar while a proctored contest is in progress. */
const FocusContext = createContext({ focus: false, setFocus: () => {} });

export function FocusProvider({ children }) {
  const [focus, setFocus] = useState(false);
  const value = useMemo(() => ({ focus, setFocus }), [focus]);
  return <FocusContext.Provider value={value}>{children}</FocusContext.Provider>;
}

export const useFocusMode = () => useContext(FocusContext);
