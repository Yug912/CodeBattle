/** Monaco theme matching the app's surfaces (vs-dark's #1e1e1e grey stood out against the near-black UI) */
export const EDITOR_THEME = 'codebattle-dark';

export function defineEditorTheme(monaco) {
  monaco.editor.defineTheme(EDITOR_THEME, {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '6b7280', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'c084fc' },
      { token: 'string', foreground: '6ee7b7' },
      { token: 'number', foreground: 'fbbf24' },
      { token: 'type', foreground: '7dd3fc' },
    ],
    colors: {
      'editor.background': '#0d0d10',
      'editor.lineHighlightBackground': '#ffffff08',
      'editor.lineHighlightBorder': '#00000000',
      'editorLineNumber.foreground': '#3f3f46',
      'editorLineNumber.activeForeground': '#a1a1aa',
      'editorGutter.background': '#0d0d10',
      'editor.selectionBackground': '#10b98140',
      'editorCursor.foreground': '#34d399',
      'editorIndentGuide.background1': '#ffffff0d',
      'scrollbarSlider.background': '#3f3f4666',
      'scrollbarSlider.hoverBackground': '#52525b99',
      'editorWidget.background': '#18181c',
      'editorWidget.border': '#27272a',
    },
  });
}
