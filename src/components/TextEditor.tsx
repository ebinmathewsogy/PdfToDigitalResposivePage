import { useMemo, useState } from 'react';
import { BookOpen, Check, Copy, Download, Replace } from 'lucide-react';
import {
  blocksToEditableText,
  countDocumentStats,
  editableTextToBlocks,
} from '@/src/lib/pdfExtractor';
import { downloadPlainText } from '@/src/lib/pdfExporter';
import type { ParsedDocument, ViewMode } from '@/src/types/document';

interface TextEditorProps {
  doc: ParsedDocument;
  onUpdateDocument: (next: ParsedDocument) => void;
  onChangeView: (view: ViewMode) => void;
  onNotify: (message: string) => void;
}

export function TextEditor({
  doc,
  onUpdateDocument,
  onChangeView,
  onNotify,
}: TextEditorProps) {
  const [rawText, setRawText] = useState(() => blocksToEditableText(doc.blocks));
  const [copied, setCopied] = useState(false);
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [findTerm, setFindTerm] = useState('');
  const [replaceTerm, setReplaceTerm] = useState('');

  const stats = useMemo(() => countDocumentStats(doc.blocks), [doc.blocks]);

  const handleTextChange = (value: string) => {
    setRawText(value);
    const updatedBlocks = editableTextToBlocks(value, doc.blocks);
    onUpdateDocument({
      ...doc,
      blocks: updatedBlocks,
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawText);
      setCopied(true);
      onNotify('Copied to clipboard.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Clipboard access was blocked by the browser.');
    }
  };

  const handleReplaceAll = () => {
    if (!findTerm) return;
    const escaped = findTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'g');
    const matches = rawText.match(regex);
    if (!matches || matches.length === 0) {
      onNotify(`No matches found for “${findTerm}”.`);
      return;
    }
    const updated = rawText.replace(regex, replaceTerm);
    handleTextChange(updated);
    onNotify(`Replaced ${matches.length} occurrence${matches.length === 1 ? '' : 's'}.`);
  };

  return (
    <main className="mx-auto max-w-[920px] px-4 sm:px-8 py-8 pb-16 anim-page-enter">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E2DFD8] dark:border-[#2A2C34]">
        <div>
          <h1 className="font-serif text-[28px] font-semibold tracking-[-0.02em] text-[#1C1A18] dark:text-[#ECEAE5]">
            Text Editor
          </h1>
          <p className="mt-1 text-[13.5px] text-[#5F5B54] dark:text-[#A3A09A] font-mono tabular-nums">
            {stats.words.toLocaleString()} words · {stats.characters.toLocaleString()} chars
            {stats.figures > 0 ? ` · ${stats.figures} figures` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFindReplace((v) => !v)}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[#DBD7CE] dark:border-[#343742] bg-white dark:bg-[#1C1E24] px-3 py-2 text-[13px] font-medium text-[#1C1A18] dark:text-[#ECEAE5] hover:bg-[#FAF9F6] dark:hover:bg-[#252830] transition-colors whitespace-nowrap"
          >
            <Replace className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Find &amp; Replace</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[#DBD7CE] dark:border-[#343742] bg-white dark:bg-[#1C1E24] px-3 py-2 text-[13px] font-medium text-[#1C1A18] dark:text-[#ECEAE5] hover:bg-[#FAF9F6] dark:hover:bg-[#252830] transition-colors whitespace-nowrap"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#60A5FA]" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{copied ? 'Copied' : 'Copy text'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const name = downloadPlainText(doc);
              onNotify(`Downloaded ${name}`);
            }}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[#DBD7CE] dark:border-[#343742] bg-white dark:bg-[#1C1E24] px-3 py-2 text-[13px] font-medium text-[#1C1A18] dark:text-[#ECEAE5] hover:bg-[#FAF9F6] dark:hover:bg-[#252830] transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>TXT</span>
          </button>
        </div>
      </div>

      {/* Book Title & Author fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 py-5 border-b border-[#E2DFD8] dark:border-[#2A2C34]">
        <label className="block">
          <span className="block text-[12px] font-medium text-[#5F5B54] dark:text-[#A3A09A] mb-1.5">
            Book title
          </span>
          <input
            type="text"
            value={doc.title}
            onChange={(e) => onUpdateDocument({ ...doc, title: e.target.value })}
            placeholder="Untitled Book"
            className="w-full rounded-lg border border-[#DBD7CE] dark:border-[#343742] bg-white dark:bg-[#1A1C22] px-3.5 py-2 text-[14px] text-[#1C1A18] dark:text-[#ECEAE5] focus:border-[#1E3A8A] dark:focus:border-[#60A5FA] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/15"
          />
        </label>
        <label className="block">
          <span className="block text-[12px] font-medium text-[#5F5B54] dark:text-[#A3A09A] mb-1.5">
            Author (optional)
          </span>
          <input
            type="text"
            value={doc.author}
            onChange={(e) => onUpdateDocument({ ...doc, author: e.target.value })}
            placeholder="Author name"
            className="w-full rounded-lg border border-[#DBD7CE] dark:border-[#343742] bg-white dark:bg-[#1A1C22] px-3.5 py-2 text-[14px] text-[#1C1A18] dark:text-[#ECEAE5] focus:border-[#1E3A8A] dark:focus:border-[#60A5FA] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/15"
          />
        </label>
      </div>

      {/* Optional Find & Replace bar */}
      {showFindReplace && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 py-4 border-b border-[#E2DFD8] dark:border-[#2A2C34] anim-soft-fade">
          <input
            type="text"
            value={findTerm}
            onChange={(e) => setFindTerm(e.target.value)}
            placeholder="Find text…"
            className="flex-1 rounded-lg border border-[#DBD7CE] dark:border-[#343742] bg-white dark:bg-[#1A1C22] px-3 py-2 text-[13.5px] text-[#1C1A18] dark:text-[#ECEAE5] focus:border-[#1E3A8A] focus:outline-none"
          />
          <input
            type="text"
            value={replaceTerm}
            onChange={(e) => setReplaceTerm(e.target.value)}
            placeholder="Replace with…"
            className="flex-1 rounded-lg border border-[#DBD7CE] dark:border-[#343742] bg-white dark:bg-[#1A1C22] px-3 py-2 text-[13.5px] text-[#1C1A18] dark:text-[#ECEAE5] focus:border-[#1E3A8A] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleReplaceAll}
            className="cursor-pointer rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#172E6E] dark:hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
          >
            Replace all
          </button>
        </div>
      )}

      {/* Compact formatting key */}
      <p className="mt-4 mb-2.5 font-mono text-[12px] text-[#5F5B54] dark:text-[#A3A09A]">
        # Heading · ## Subheading · &gt; Quote{stats.figures > 0 ? ' · [[figure:...]] Image/Equation' : ''}
      </p>

      {/* Main Editable Manuscript Textarea */}
      <textarea
        value={rawText}
        onChange={(e) => handleTextChange(e.target.value)}
        aria-label="Editable text"
        spellCheck
        className="w-full min-h-[520px] rounded-xl border border-[#DBD7CE] dark:border-[#343742] bg-white dark:bg-[#1A1C22] p-5 sm:p-8 font-serif text-[16px] leading-[1.72] text-[#1C1A18] dark:text-[#ECEAE5] focus:border-[#1E3A8A] dark:focus:border-[#60A5FA] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/12 folio-scroll resize-y"
      />

      <div className="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={() => onChangeView('reader')}
          className="cursor-pointer inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-5 py-2.5 text-[13.5px] font-medium text-white hover:bg-[#172E6E] dark:hover:bg-[#1D4ED8] transition-colors"
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>Return to Book Reader</span>
        </button>
      </div>
    </main>
  );
}
