import { useTheme } from '../context/ThemeContext';

/** Monaco themes matching the app's panels in dark and light mode (LeetCode-like colours) */
export const EDITOR_THEME = 'codebattle-dark';
export const EDITOR_THEME_LIGHT = 'codebattle-light';

export function defineEditorTheme(monaco) {
  monaco.editor.defineTheme(EDITOR_THEME, {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '7f848e', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'c792ea' },
      { token: 'string', foreground: 'c3e88d' },
      { token: 'number', foreground: 'f78c6c' },
      { token: 'type', foreground: '82aaff' },
    ],
    colors: {
      'editor.background': '#262626',
      'editor.lineHighlightBackground': '#ffffff08',
      'editor.lineHighlightBorder': '#00000000',
      'editorLineNumber.foreground': '#5e5e5e',
      'editorLineNumber.activeForeground': '#bdbdbd',
      'editorGutter.background': '#262626',
      'editor.selectionBackground': '#ffa11633',
      'editorCursor.foreground': '#ffa116',
      'editorIndentGuide.background1': '#ffffff0d',
      'scrollbarSlider.background': '#4a4a4a66',
      'scrollbarSlider.hoverBackground': '#5e5e5e99',
      'editorWidget.background': '#303030',
      'editorWidget.border': '#444444',
    },
  });
  monaco.editor.defineTheme(EDITOR_THEME_LIGHT, {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '8a8f98', fontStyle: 'italic' },
      { token: 'keyword', foreground: '9c27b0' },
      { token: 'string', foreground: '2e7d32' },
      { token: 'number', foreground: 'c2410c' },
      { token: 'type', foreground: '1565c0' },
    ],
    colors: {
      'editor.background': '#ffffff',
      'editor.lineHighlightBackground': '#0000000a',
      'editor.lineHighlightBorder': '#00000000',
      'editorLineNumber.foreground': '#b3b3b3',
      'editorLineNumber.activeForeground': '#4a4a4a',
      'editorGutter.background': '#ffffff',
      'editor.selectionBackground': '#ffa11640',
      'editorCursor.foreground': '#262626',
      'editorIndentGuide.background1': '#0000000f',
      'scrollbarSlider.background': '#00000022',
      'scrollbarSlider.hoverBackground': '#00000038',
      'editorWidget.background': '#ffffff',
      'editorWidget.border': '#e5e5e5',
    },
  });
}

/** The Monaco theme name for the current app theme */
export function useEditorTheme() {
  return useTheme().theme === 'light' ? EDITOR_THEME_LIGHT : EDITOR_THEME;
}
