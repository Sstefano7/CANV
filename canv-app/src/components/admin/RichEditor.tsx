import { useRef } from 'react';
import { sanitizeArticleHtml } from '../../lib/sanitizeArticleHtml';

interface ToolButton {
  cmd: string;
  label: string;
  value?: string;
  style?: { fontStyle?: string; textDecoration?: string };
}

interface RichEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: string;
}

const TOOLS = [
  { cmd: 'bold', label: 'B' },
  { cmd: 'italic', label: 'I', style: { fontStyle: 'italic' } },
  { cmd: 'underline', label: 'U', style: { textDecoration: 'underline' } },
  { type: 'divider' as const },
  { cmd: 'formatBlock', value: 'h2', label: 'H2' },
  { cmd: 'formatBlock', value: 'h3', label: 'H3' },
  { cmd: 'formatBlock', value: 'p', label: 'P' },
  { type: 'divider' as const },
  { cmd: 'insertUnorderedList', label: '• Lista' },
  { cmd: 'insertOrderedList', label: '1. Lista' },
  { type: 'divider' as const },
  { cmd: 'removeFormat', label: 'Limpiar' },
];

export default function RichEditor({
  value,
  onChange,
  placeholder = 'Escribí el contenido...',
  minHeight = '250px',
}: RichEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);

  const exec = (cmd: string, val?: string) => {
    document.execCommand(cmd, false, val);
    editorRef.current?.focus();
    if (onChange) {
      onChange(sanitizeArticleHtml(editorRef.current?.innerHTML ?? ''));
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
  };

  return (
    <div>
      <div
        style={{
          display: 'flex',
          gap: 2,
          flexWrap: 'wrap',
          padding: 'var(--space-2)',
          border: '1px solid #e2e8f0',
          borderBottom: 'none',
          borderRadius: 'var(--radius-md) var(--radius-md) 0 0',
          background: '#f8fafc',
        }}
      >
        {TOOLS.map((t, i) =>
          'type' in t && t.type === 'divider' ? (
            <div key={i} style={{ width: 1, background: '#e2e8f0', margin: '0 4px' }} />
          ) : (
            <button
              key={i}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                exec(t.cmd, t.value);
              }}
              style={{
                border: '1px solid transparent',
                borderRadius: 'var(--radius-sm)',
                padding: '2px 8px',
                cursor: 'pointer',
                fontSize: 'var(--text-sm)',
                fontWeight: 700,
                background: 'transparent',
                color: 'var(--color-text)',
                fontStyle: (t as ToolButton).style?.fontStyle,
                textDecoration: (t as ToolButton).style?.textDecoration,
              }}
              title={t.label}
            >
              {t.label}
            </button>
          ),
        )}
      </div>
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={() => onChange(sanitizeArticleHtml(editorRef.current?.innerHTML ?? ''))}
        onPaste={handlePaste}
        data-placeholder={placeholder}
        dangerouslySetInnerHTML={{ __html: sanitizeArticleHtml(value) }}
        style={{
          border: '1px solid #e2e8f0',
          borderRadius: '0 0 var(--radius-md) var(--radius-md)',
          padding: 'var(--space-3)',
          minHeight,
          outline: 'none',
          fontSize: 'var(--text-sm)',
          lineHeight: 1.7,
          cursor: 'text',
          whiteSpace: 'pre-wrap',
          overflowWrap: 'break-word',
        }}
        onFocus={(e) => {
          if (e.currentTarget.innerHTML === '') e.currentTarget.innerHTML = '<p></p>';
        }}
      />
    </div>
  );
}
