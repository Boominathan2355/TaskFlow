import React, { useCallback, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Link as LinkIcon,
  Quote,
  Code,
  Type,
  ImagePlus,
  Loader2,
} from 'lucide-react';
import { uploadAPI } from '../../services';
import { config as appConfig } from '../../config';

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
  const fileInputRef = useRef<HTMLInputElement>(null);
  const latestValueRef = useRef(value);
  latestValueRef.current = value;
  const [isUploading, setIsUploading] = useState(false);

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

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const textarea = textareaRef.current;
    const start = textarea ? textarea.selectionStart : value.length;
    const end = textarea ? textarea.selectionEnd : value.length;
    const placeholder = `![Uploading ${file.name}...]()`;

    onChange(value.substring(0, start) + placeholder + value.substring(end));
    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await uploadAPI.uploadFile(formData);
      const imageUrl = `${appConfig.API_URL}${data.url}`;
      onChange(latestValueRef.current.replace(placeholder, `![${file.name}](${imageUrl})`));
    } catch (err) {
      console.error('Image upload failed:', err);
      onChange(latestValueRef.current.replace(placeholder, '[Upload Failed]'));
    } finally {
      setIsUploading(false);
    }
  };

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
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        onChange={(e) => void handleImageSelect(e)}
        className="hidden"
      />
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        disabled={isUploading}
        title="Upload Image"
        className="p-1.5 rounded hover:bg-background hover:shadow-sm text-muted-foreground hover:text-foreground transition-all disabled:opacity-50"
      >
        {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
      </button>
    </div>
  );
};

export default MarkdownToolbar;
