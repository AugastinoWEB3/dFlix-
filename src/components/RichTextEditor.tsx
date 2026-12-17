import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Eye,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  PenLine,
  Plus,
  Quote,
  Redo2,
  RotateCcw,
  Table as TableIcon,
  Trash2,
  Type,
  Underline,
  Undo2,
  X,
} from 'lucide-react';
import { MediaUploadField } from './MediaUploadField';
import { estimateReadTime, parseGalleryImages, safeUrl, sanitizeHtml } from '../lib/sanitize';
import { useI18n } from '../i18n/i18nContext';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  galleryImages: string[];
  onGalleryChange: (items: string[]) => void;
  draftKey?: string;
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  galleryImages,
  onGalleryChange,
  draftKey,
}) => {
  const { t } = useI18n();
  const editorRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const lastHtmlRef = useRef<string>(value);

  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [autosaveNote, setAutosaveNote] = useState<string>('');
  const [restorableDraft, setRestorableDraft] = useState<string | null>(null);

  // Inline modal states (never window.prompt)
  const [activeTool, setActiveTool] = useState<'none' | 'link' | 'image' | 'table'>('none');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [linkError, setLinkError] = useState('');

  const [imgUrl, setImgUrl] = useState('');
  const [imgAlt, setImgAlt] = useState('');
  const [imgCaption, setImgCaption] = useState('');
  const [imgWidth, setImgWidth] = useState<'25%' | '50%' | '75%' | '100%'>('100%');
  const [imgAlign, setImgAlign] = useState<'left' | 'center' | 'right'>('center');
  const [imgError, setImgError] = useState('');

  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);

  // Photo gallery draft inputs
  const [newGalleryUrl, setNewGalleryUrl] = useState('');
  const [newGalleryCaption, setNewGalleryCaption] = useState('');

  // Check for saved local draft once when opening a specific draftKey
  useEffect(() => {
    if (!draftKey) {
      setRestorableDraft(null);
      return;
    }
    try {
      const stored = localStorage.getItem(draftKey);
      if (stored && stored.trim() && stored !== value) {
        setRestorableDraft(stored);
      } else {
        setRestorableDraft(null);
      }
    } catch {
      setRestorableDraft(null);
    }
    // Only check on draftKey mount/switch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  // Keep contentEditable synced when value changes externally (e.g., loading article or switching back from preview)
  useEffect(() => {
    if (mode !== 'edit') return;
    const el = editorRef.current;
    if (!el) return;
    if (el.innerHTML !== value && lastHtmlRef.current !== value) {
      el.innerHTML = sanitizeHtml(value || '');
      lastHtmlRef.current = value;
    } else if (el.innerHTML === '' && value) {
      el.innerHTML = sanitizeHtml(value);
      lastHtmlRef.current = value;
    }
  }, [mode, value]);

  // Debounced auto-save draft to localStorage
  useEffect(() => {
    if (!draftKey || !value || value.trim() === '<p><br></p>') return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(draftKey, value);
        const now = new Date();
        setAutosaveNote(
          `${t('admin.draftAutosaved')} · ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
        );
      } catch {
        // Ignore storage quota errors
      }
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [draftKey, t, value]);

  const emitChange = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const raw = el.innerHTML;
    lastHtmlRef.current = raw;
    onChange(raw);
  }, [onChange]);

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (sel && savedRangeRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  };

  const runCmd = (command: string, commandValue?: string) => {
    if (mode !== 'edit') return;
    editorRef.current?.focus();
    document.execCommand(command, false, commandValue);
    emitChange();
  };

  const insertHtmlAtCursor = (html: string) => {
    const clean = sanitizeHtml(html);
    restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const fragment = range.createContextualFragment(clean);
      const lastNode = fragment.lastChild;
      range.insertNode(fragment);
      if (lastNode) {
        const nextRange = document.createRange();
        nextRange.setStartAfter(lastNode);
        nextRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(nextRange);
      }
    } else if (editorRef.current) {
      editorRef.current.insertAdjacentHTML('beforeend', clean);
    }
    emitChange();
  };

  const openTool = (tool: 'link' | 'image' | 'table') => {
    saveSelection();
    if (tool === 'link') {
      const selected = window.getSelection()?.toString() || '';
      setLinkText(selected);
      setLinkUrl('');
      setLinkError('');
    } else if (tool === 'image') {
      setImgUrl('');
      setImgAlt('');
      setImgCaption('');
      setImgWidth('100%');
      setImgAlign('center');
      setImgError('');
    }
    setActiveTool((prev) => (prev === tool ? 'none' : tool));
  };

  const handleInsertLink = () => {
    const valid = safeUrl(linkUrl);
    if (!valid) {
      setLinkError('Please enter a valid http(s):// or root-relative URL.');
      return;
    }
    const label = escapeHtmlText(linkText.trim() || valid);
    const safeHref = escapeHtmlText(valid);
    insertHtmlAtCursor(`<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${label}</a>&nbsp;`);
    setActiveTool('none');
  };

  const handleInsertImage = () => {
    const valid = safeUrl(imgUrl);
    if (!valid) {
      setImgError('Please upload an image or enter a valid http(s):// or /src/assets/ URL.');
      return;
    }
    const safeSrc = escapeHtmlText(valid);
    const safeAlt = escapeHtmlText(imgAlt.trim() || imgCaption.trim() || 'Article image');
    const safeCaption = escapeHtmlText(imgCaption.trim());
    const alignStyle =
      imgAlign === 'left'
        ? 'margin: 1.25rem auto 1.25rem 0; text-align: left;'
        : imgAlign === 'right'
          ? 'margin: 1.25rem 0 1.25rem auto; text-align: right;'
          : 'margin: 1.25rem auto; text-align: center;';
    const figHtml = `<figure style="width: ${imgWidth}; max-width: 100%; ${alignStyle}"><img src="${safeSrc}" alt="${safeAlt}" style="width: 100%; height: auto; border-radius: 0.5rem; display: block;" />${
      safeCaption ? `<figcaption>${safeCaption}</figcaption>` : ''
    }</figure><p><br></p>`;
    insertHtmlAtCursor(figHtml);
    setActiveTool('none');
  };

  const handleInsertTable = () => {
    const rows = Math.max(1, Math.min(12, Math.round(tableRows)));
    const cols = Math.max(1, Math.min(8, Math.round(tableCols)));
    const headers = Array.from({ length: cols }, (_, c) => `<th>Header ${c + 1}</th>`).join('');
    const bodyRows = Array.from(
      { length: Math.max(1, rows - 1) },
      (_, r) => `<tr>${Array.from({ length: cols }, (_, c) => `<td>Row ${r + 1}, Col ${c + 1}</td>`).join('')}</tr>`
    ).join('');
    insertHtmlAtCursor(`<table><thead><tr>${headers}</tr></thead><tbody>${bodyRows}</tbody></table><p><br></p>`);
    setActiveTool('none');
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const html = e.clipboardData.getData('text/html');
    if (html) {
      e.preventDefault();
      insertHtmlAtCursor(sanitizeHtml(html));
    }
  };

  const parsedGallery = parseGalleryImages(galleryImages);

  const addGalleryItem = () => {
    const valid = safeUrl(newGalleryUrl);
    if (!valid) return;
    const entry = newGalleryCaption.trim() ? `${valid}::${newGalleryCaption.trim().slice(0, 260)}` : valid;
    onGalleryChange([...galleryImages, entry].slice(0, 20));
    setNewGalleryUrl('');
    setNewGalleryCaption('');
  };

  const moveGalleryItem = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= galleryImages.length) return;
    const next = [...galleryImages];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onGalleryChange(next);
  };

  const removeGalleryItem = (index: number) => {
    onGalleryChange(galleryImages.filter((_, i) => i !== index));
  };

  const restoreDraft = () => {
    if (!restorableDraft) return;
    const clean = sanitizeHtml(restorableDraft);
    lastHtmlRef.current = clean;
    if (editorRef.current) editorRef.current.innerHTML = clean;
    onChange(clean);
    setRestorableDraft(null);
  };

  const discardDraft = () => {
    if (draftKey) {
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // Ignore
      }
    }
    setRestorableDraft(null);
    setAutosaveNote('');
  };

  const toolbarBtn =
    'p-1.5 rounded-md text-[#081F16] dark:text-[#FFFFFF] hover:bg-[#DDE4E0]/70 dark:hover:bg-[#2A2A2A] transition-colors disabled:opacity-40';

  const sanitizedPreview = sanitizeHtml(value || '');
  const readMins = estimateReadTime(sanitizedPreview);

  return (
    <div className="space-y-5">
      {restorableDraft && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#FF7A00]/10 border border-[#FF7A00]/30 text-xs">
          <span className="text-[#081F16] dark:text-white font-medium">
            A locally auto-saved draft was found for this article.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={restoreDraft}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FF7A00] text-white font-semibold hover:bg-[#E56D00]"
            >
              <RotateCcw className="w-3 h-3" />
              Restore Draft
            </button>
            <button
              type="button"
              onClick={discardDraft}
              className="px-2.5 py-1 rounded-md border border-[#DDE4E0] dark:border-[#2A2A2A] text-[#3A5448] dark:text-[#B3B3B3] hover:bg-black/5 dark:hover:bg-white/5"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] overflow-hidden bg-[#FFFFFF] dark:bg-[#0B0B0B]">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 border-b border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#181818]">
          <div className="flex flex-wrap items-center gap-0.5">
            <button type="button" disabled={mode !== 'edit'} onClick={() => runCmd('bold')} title="Bold" className={toolbarBtn}>
              <Bold className="w-4 h-4" />
            </button>
            <button type="button" disabled={mode !== 'edit'} onClick={() => runCmd('italic')} title="Italic" className={toolbarBtn}>
              <Italic className="w-4 h-4" />
            </button>
            <button type="button" disabled={mode !== 'edit'} onClick={() => runCmd('underline')} title="Underline" className={toolbarBtn}>
              <Underline className="w-4 h-4" />
            </button>

            <span className="w-px h-5 bg-[#DDE4E0] dark:bg-[#2A2A2A] mx-1" />

            <button type="button" disabled={mode !== 'edit'} onClick={() => runCmd('formatBlock', 'H1')} title="Heading 1" className={toolbarBtn}>
              <Heading1 className="w-4 h-4" />
            </button>
            <button type="button" disabled={mode !== 'edit'} onClick={() => runCmd('formatBlock', 'H2')} title="Heading 2" className={toolbarBtn}>
              <Heading2 className="w-4 h-4" />
            </button>
            <button type="button" disabled={mode !== 'edit'} onClick={() => runCmd('formatBlock', 'H3')} title="Heading 3" className={toolbarBtn}>
              <Heading3 className="w-4 h-4" />
            </button>
            <button type="button" disabled={mode !== 'edit'} onClick={() => runCmd('formatBlock', 'P')} title="Paragraph" className={toolbarBtn}>
              <Type className="w-4 h-4" />
            </button>

            <span className="w-px h-5 bg-[#DDE4E0] dark:bg-[#2A2A2A] mx-1" />

            <button type="button" disabled={mode !== 'edit'} onClick={() => runCmd('justifyLeft')} title="Align Left" className={toolbarBtn}>
              <AlignLeft className="w-4 h-4" />
            </button>
            <button type="button" disabled={mode !== 'edit'} onClick={() => runCmd('justifyCenter')} title="Align Center" className={toolbarBtn}>
              <AlignCenter className="w-4 h-4" />
            </button>
            <button type="button" disabled={mode !== 'edit'} onClick={() => runCmd('justifyRight')} title="Align Right" className={toolbarBtn}>
              <AlignRight className="w-4 h-4" />
            </button>
            <button type="button" disabled={mode !== 'edit'} onClick={() => runCmd('justifyFull')} title="Justify" className={toolbarBtn}>
              <AlignJustify className="w-4 h-4" />
            </button>

            <span className="w-px h-5 bg-[#DDE4E0] dark:bg-[#2A2A2A] mx-1" />

            <button type="button" disabled={mode !== 'edit'} onClick={() => runCmd('insertUnorderedList')} title="Bullet List" className={toolbarBtn}>
              <List className="w-4 h-4" />
            </button>
            <button type="button" disabled={mode !== 'edit'} onClick={() => runCmd('insertOrderedList')} title="Numbered List" className={toolbarBtn}>
              <ListOrdered className="w-4 h-4" />
            </button>
            <button type="button" disabled={mode !== 'edit'} onClick={() => runCmd('formatBlock', 'BLOCKQUOTE')} title="Blockquote" className={toolbarBtn}>
              <Quote className="w-4 h-4" />
            </button>

            <span className="w-px h-5 bg-[#DDE4E0] dark:bg-[#2A2A2A] mx-1" />

            <button
              type="button"
              disabled={mode !== 'edit'}
              onClick={() => openTool('link')}
              title="Insert Link"
              className={`${toolbarBtn} ${activeTool === 'link' ? 'bg-[#FF7A00] text-white hover:bg-[#E56D00]' : ''}`}
            >
              <Link2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={mode !== 'edit'}
              onClick={() => openTool('image')}
              title="Insert Image"
              className={`${toolbarBtn} ${activeTool === 'image' ? 'bg-[#FF7A00] text-white hover:bg-[#E56D00]' : ''}`}
            >
              <ImageIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={mode !== 'edit'}
              onClick={() => openTool('table')}
              title="Insert Table"
              className={`${toolbarBtn} ${activeTool === 'table' ? 'bg-[#FF7A00] text-white hover:bg-[#E56D00]' : ''}`}
            >
              <TableIcon className="w-4 h-4" />
            </button>

            <span className="w-px h-5 bg-[#DDE4E0] dark:bg-[#2A2A2A] mx-1" />

            <button type="button" disabled={mode !== 'edit'} onClick={() => runCmd('undo')} title="Undo" className={toolbarBtn}>
              <Undo2 className="w-4 h-4" />
            </button>
            <button type="button" disabled={mode !== 'edit'} onClick={() => runCmd('redo')} title="Redo" className={toolbarBtn}>
              <Redo2 className="w-4 h-4" />
            </button>
          </div>

          <div className="inline-flex p-0.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0B0B0B]">
            <button
              type="button"
              onClick={() => setMode('edit')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                mode === 'edit' ? 'bg-[#FF7A00] text-white' : 'text-[#3A5448] dark:text-[#B3B3B3]'
              }`}
            >
              <PenLine className="w-3.5 h-3.5" />
              Write
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTool('none');
                setMode('preview');
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                mode === 'preview' ? 'bg-[#FF7A00] text-white' : 'text-[#3A5448] dark:text-[#B3B3B3]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              {t('action.preview')}
            </button>
          </div>
        </div>

        {/* Inline Link Drawer */}
        {activeTool === 'link' && mode === 'edit' && (
          <div className="p-3.5 border-b border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5]/80 dark:bg-[#202020]/50 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#081F16] dark:text-white">Insert Hyperlink</span>
              <button type="button" onClick={() => setActiveTool('none')} className="p-1 text-[#3A5448] dark:text-[#B3B3B3]">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={linkText}
                onChange={(e) => setLinkText(e.target.value)}
                placeholder="Display text"
                className="rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0B0B0B] px-3 py-1.5 text-xs focus:border-[#FF7A00] focus:outline-none"
              />
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => {
                  setLinkUrl(e.target.value);
                  setLinkError('');
                }}
                placeholder="https://example.com"
                className="rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0B0B0B] px-3 py-1.5 text-xs focus:border-[#FF7A00] focus:outline-none"
              />
            </div>
            {linkError && <p className="text-xs text-red-500">{linkError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setActiveTool('none')} className="px-3 py-1.5 rounded-lg text-xs border border-[#DDE4E0] dark:border-[#2A2A2A]">
                {t('action.cancel')}
              </button>
              <button type="button" onClick={handleInsertLink} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FF7A00] text-white hover:bg-[#E56D00]">
                Insert Link
              </button>
            </div>
          </div>
        )}

        {/* Inline Image Drawer (Upload or URL + Resize + Align + Caption) */}
        {activeTool === 'image' && mode === 'edit' && (
          <div className="p-3.5 border-b border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5]/80 dark:bg-[#202020]/50 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#081F16] dark:text-white">Insert Article Image</span>
              <button type="button" onClick={() => setActiveTool('none')} className="p-1 text-[#3A5448] dark:text-[#B3B3B3]">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <MediaUploadField
              label="Image File or URL"
              value={imgUrl}
              onChange={(u) => {
                setImgUrl(u);
                setImgError('');
              }}
              kind="image"
              folder="news/inline"
              previewAspect="landscape"
            />
            <div className="grid sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={imgCaption}
                onChange={(e) => setImgCaption(e.target.value)}
                placeholder="Caption (optional)"
                className="rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0B0B0B] px-3 py-1.5 text-xs focus:border-[#FF7A00] focus:outline-none"
              />
              <input
                type="text"
                value={imgAlt}
                onChange={(e) => setImgAlt(e.target.value)}
                placeholder="Alt description for accessibility"
                className="rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0B0B0B] px-3 py-1.5 text-xs focus:border-[#FF7A00] focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-[#3A5448] dark:text-[#B3B3B3] font-medium">Width:</span>
                {(['25%', '50%', '75%', '100%'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setImgWidth(w)}
                    className={`px-2 py-1 rounded border text-[11px] font-mono ${
                      imgWidth === w
                        ? 'bg-[#FF7A00] text-white border-[#FF7A00]'
                        : 'border-[#DDE4E0] dark:border-[#2A2A2A]'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[#3A5448] dark:text-[#B3B3B3] font-medium">Align:</span>
                {(['left', 'center', 'right'] as const).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setImgAlign(a)}
                    className={`px-2 py-1 rounded border text-[11px] capitalize ${
                      imgAlign === a
                        ? 'bg-[#FF7A00] text-white border-[#FF7A00]'
                        : 'border-[#DDE4E0] dark:border-[#2A2A2A]'
                    }`}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>
            {imgError && <p className="text-xs text-red-500">{imgError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setActiveTool('none')} className="px-3 py-1.5 rounded-lg text-xs border border-[#DDE4E0] dark:border-[#2A2A2A]">
                {t('action.cancel')}
              </button>
              <button type="button" onClick={handleInsertImage} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FF7A00] text-white hover:bg-[#E56D00]">
                Insert Image
              </button>
            </div>
          </div>
        )}

        {/* Inline Table Drawer */}
        {activeTool === 'table' && mode === 'edit' && (
          <div className="p-3.5 border-b border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5]/80 dark:bg-[#202020]/50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs">
              <span className="font-semibold">Insert Table:</span>
              <label className="inline-flex items-center gap-1.5">
                <span>Rows</span>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={tableRows}
                  onChange={(e) => setTableRows(Number(e.target.value) || 2)}
                  className="w-14 rounded border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0B0B0B] px-2 py-1 font-mono"
                />
              </label>
              <label className="inline-flex items-center gap-1.5">
                <span>Cols</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={tableCols}
                  onChange={(e) => setTableCols(Number(e.target.value) || 2)}
                  className="w-14 rounded border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0B0B0B] px-2 py-1 font-mono"
                />
              </label>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setActiveTool('none')} className="px-3 py-1.5 rounded-lg text-xs border border-[#DDE4E0] dark:border-[#2A2A2A]">
                {t('action.cancel')}
              </button>
              <button type="button" onClick={handleInsertTable} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FF7A00] text-white hover:bg-[#E56D00]">
                Insert Table
              </button>
            </div>
          </div>
        )}

        {/* Editor Canvas or Sanitized Preview */}
        {mode === 'edit' ? (
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            onInput={emitChange}
            onBlur={saveSelection}
            onPaste={handlePaste}
            data-placeholder="Write your editorial story here..."
            className="dflix-prose min-h-[300px] max-h-[520px] overflow-y-auto p-5 focus:outline-none text-sm sm:text-base"
          />
        ) : (
          <div className="min-h-[300px] max-h-[520px] overflow-y-auto p-6 bg-[#FFFFFF] dark:bg-[#0B0B0B]">
            {sanitizedPreview.trim() ? (
              <div
                className="dflix-prose max-w-3xl mx-auto"
                dangerouslySetInnerHTML={{ __html: sanitizedPreview }}
              />
            ) : (
              <p className="text-sm text-[#3A5448] dark:text-[#B3B3B3] italic">Nothing written yet to preview.</p>
            )}
          </div>
        )}

        {/* Footer metadata bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-t border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#181818] text-[11px] text-[#3A5448] dark:text-[#B3B3B3]">
          <span className="tabular-nums">
            Estimated read time: {readMins} {t('detail.readMin')} · HTML sanitized automatically
          </span>
          {autosaveNote && <span>{autosaveNote}</span>}
        </div>
      </div>

      {/* Multi-Image Photo Gallery Manager */}
      <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] p-4 bg-[#F4F6F5]/60 dark:bg-[#181818]/70 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-xs font-semibold text-[#081F16] dark:text-white">{t('detail.gallery')}</h4>
            <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3]">
              Attach multiple photos with captions shown in the article lightbox ({parsedGallery.length}/20).
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-6">
            <MediaUploadField
              label="Gallery Image"
              value={newGalleryUrl}
              onChange={setNewGalleryUrl}
              kind="image"
              folder="news/gallery"
            />
          </div>
          <div className="sm:col-span-4 space-y-1.5">
            <label className="block text-xs font-semibold text-[#081F16] dark:text-[#FFFFFF]">Caption</label>
            <input
              type="text"
              value={newGalleryCaption}
              onChange={(e) => setNewGalleryCaption(e.target.value)}
              placeholder="Optional photo caption"
              className="w-full rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0B0B0B] px-3 py-2 text-sm focus:border-[#FF7A00] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="button"
              disabled={!safeUrl(newGalleryUrl) || galleryImages.length >= 20}
              onClick={addGalleryItem}
              className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              {t('action.add')}
            </button>
          </div>
        </div>

        {parsedGallery.length > 0 && (
          <div className="grid sm:grid-cols-2 gap-2.5 pt-2">
            {parsedGallery.map((item, idx) => (
              <div
                key={`${item.url}_${idx}`}
                className="flex items-center gap-3 p-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0B0B0B]"
              >
                <img
                  src={item.url}
                  alt={item.caption || `Gallery ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-16 h-11 rounded object-cover shrink-0 bg-[#123D2A] dark:bg-[#181818]"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium truncate">{item.caption || 'No caption'}</p>
                  <p className="text-[10px] text-[#3A5448] dark:text-[#B3B3B3] truncate font-mono">{item.url}</p>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveGalleryItem(idx, -1)}
                    className="p-1 rounded hover:bg-[#F4F6F5] dark:hover:bg-[#202020] disabled:opacity-30"
                    aria-label="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === parsedGallery.length - 1}
                    onClick={() => moveGalleryItem(idx, 1)}
                    className="p-1 rounded hover:bg-[#F4F6F5] dark:hover:bg-[#202020] disabled:opacity-30"
                    aria-label="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeGalleryItem(idx)}
                    className="p-1 rounded text-red-500 hover:bg-red-500/10"
                    aria-label="Remove image"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
