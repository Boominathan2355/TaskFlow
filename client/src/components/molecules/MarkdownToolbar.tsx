import React, { useCallback } from 'react';
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Link as LinkIcon,
  Quote,
  Code,
  Type,
} from 'lucide-react';

export interface MarkdownToolbarProps {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (value: string) => void;
}

const TOOLBAR_ITEMS = [
  { icon: Bold, title: 'Bold', before: '**', after: '**' },
  { icon: Italic, title: 'Italic', before: '*', after: '*' },
  { icon: Type, title: 'Heading', before: '### ', after: '' },
  { icon: List, title: 'Bullet List', before: '- ', after: '' },
  { icon: ListOrdered, title: 'Numbered List', before: '1. ', after: '' },
  { icon: Quote, title: 'Quote', before: '> ', after: '' },
  { icon: Code, title: 'Code', before: '`', after: '`' },
  { icon: LinkIcon, title: 'Link', before: '[', after: '](url)' },
] as const;

const MarkdownToolbar: React.FC<MarkdownToolbarProps> = ({
  textareaRef,
  value,
  onChange,
}) => {
  const insertMarkdown = useCallback(
    (before: string, after = '') => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const selectedText = value.substring(start, end);

      const newText =
        value.substring(0, start) + before + selectedText + after + value.substring(end);

      onChange(newText);

      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(start + before.length, end + before.length);
      }, 0);
    },
    [textareaRef, value, onChange]
  );

  return (
    <div className="flex items-center gap-0.5 p-1 border-b border-border bg-muted/30">
      {TOOLBAR_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.title}
            type="button"
            onClick={() => insertMarkdown(item.before, item.after)}
            title={item.title}
            className="p-1.5 rounded hover:bg-background hover:shadow-sm text-muted-foreground hover:text-foreground transition-all"
          >
            <Icon className="w-4 h-4" />
          </button>
        );
      })}
    </div>
  );
};

export default MarkdownToolbar;
