import { useEffect } from 'react';

/** Sets the browser tab title: "Practice · CodeBattle" */
export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · CodeBattle` : 'CodeBattle: code fast, beat them live';
  }, [title]);
}
