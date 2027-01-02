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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#D8D1C4] dark:border-[#2C2722]">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#8B2E1B] dark:text-[#D47254] mb-1">
            Manuscript Proof
          </p>
          <h1 className="font-serif text-[32px] font-semibold tracking-[-0.02em] leading-none text-[#1B1815] dark:text-[#EDE7DC]">
            Text Editor
          </h1>
          <p className="mt-2 text-[13px] text-[#625B52] dark:text-[#A49B8F] font-mono tabular-nums">
            {stats.words.toLocaleString()} words · {stats.characters.toLocaleString()} chars
            {stats.figures > 0 ? ` · ${stats.figures} figures` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFindReplace((v) => !v)}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-3 py-1.5 text-[13px] font-medium text-[#1B1815] dark:text-[#EDE7DC] hover:border-[#8B2E1B] dark:hover:border-[#D47254] transition-colors whitespace-nowrap"
          >
            <Replace className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Find &amp; Replace</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-3 py-1.5 text-[13px] font-medium text-[#1B1815] dark:text-[#EDE7DC] hover:border-[#8B2E1B] dark:hover:border-[#D47254] transition-colors whitespace-nowrap"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#8B2E1B] dark:text-[#D47254]" aria-hidden="true" />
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
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-3 py-1.5 text-[13px] font-medium text-[#1B1815] dark:text-[#EDE7DC] hover:border-[#8B2E1B] dark:hover:border-[#D47254] transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>TXT</span>
          </button>
        </div>
      </div>

      {/* Book Title & Author fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 py-5 border-b border-[#D8D1C4] dark:border-[#2C2722]">
        <label className="block">
          <span className="block font-mono text-[11px] uppercase tracking-[0.06em] text-[#625B52] dark:text-[#A49B8F] mb-1.5">
            Book title
          </span>
          <input
            type="text"
            value={doc.title}
            onChange={(e) => onUpdateDocument({ ...doc, title: e.target.value })}
            placeholder="Untitled Book"
            className="w-full rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-3.5 py-2 text-[14.5px] font-serif text-[#1B1815] dark:text-[#EDE7DC] focus:border-[#8B2E1B] dark:focus:border-[#D47254] focus:outline-none focus:ring-1 focus:ring-[#8B2E1B]/25"
          />
        </label>
        <label className="block">
          <span className="block font-mono text-[11px] uppercase tracking-[0.06em] text-[#625B52] dark:text-[#A49B8F] mb-1.5">
            Author (optional)
          </span>
          <input
            type="text"
            value={doc.author}
            onChange={(e) => onUpdateDocument({ ...doc, author: e.target.value })}
            placeholder="Author name"
            className="w-full rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-3.5 py-2 text-[14.5px] font-serif text-[#1B1815] dark:text-[#EDE7DC] focus:border-[#8B2E1B] dark:focus:border-[#D47254] focus:outline-none focus:ring-1 focus:ring-[#8B2E1B]/25"
          />
        </label>
      </div>

      {/* Optional Find & Replace bar */}
      {showFindReplace && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 py-4 border-b border-[#D8D1C4] dark:border-[#2C2722] anim-soft-fade">
          <input
            type="text"
            value={findTerm}
            onChange={(e) => setFindTerm(e.target.value)}
            placeholder="Find text…"
            className="flex-1 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-3 py-2 text-[13.5px] text-[#1B1815] dark:text-[#EDE7DC] focus:border-[#8B2E1B] dark:focus:border-[#D47254] focus:outline-none"
          />
          <input
            type="text"
            value={replaceTerm}
            onChange={(e) => setReplaceTerm(e.target.value)}
            placeholder="Replace with…"
            className="flex-1 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-3 py-2 text-[13.5px] text-[#1B1815] dark:text-[#EDE7DC] focus:border-[#8B2E1B] dark:focus:border-[#D47254] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleReplaceAll}
            className="cursor-pointer rounded-[3px] bg-[#1B1815] dark:bg-[#EDE7DC] px-4 py-2 text-[13px] font-medium text-[#FAF8F3] dark:text-[#141210] hover:bg-[#8B2E1B] dark:hover:bg-[#D47254] dark:hover:text-[#141210] transition-colors whitespace-nowrap"
          >
            Replace all
          </button>
        </div>
      )}

      {/* Compact formatting key */}
      <p className="mt-4 mb-2.5 font-mono text-[11.5px] text-[#625B52] dark:text-[#A49B8F]">
        # Heading · ## Subheading · &gt; Quote{stats.figures > 0 ? ' · [[figure:...]] Image/Equation' : ''}
      </p>

      {/* Main Editable Manuscript Textarea */}
      <textarea
        value={rawText}
        onChange={(e) => handleTextChange(e.target.value)}
        aria-label="Editable text"
        spellCheck
        className="w-full min-h-[520px] rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] p-6 sm:p-10 font-serif text-[16.5px] leading-[1.78] text-[#1B1815] dark:text-[#EDE7DC] focus:border-[#8B2E1B] dark:focus:border-[#D47254] focus:outline-none focus:ring-1 focus:ring-[#8B2E1B]/20 folio-scroll resize-y"
      />

      <div className="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={() => onChangeView('reader')}
          className="cursor-pointer inline-flex items-center gap-2 rounded-[3px] bg-[#1B1815] dark:bg-[#EDE7DC] px-5 py-2.5 text-[13.5px] font-medium text-[#FAF8F3] dark:text-[#141210] hover:bg-[#8B2E1B] dark:hover:bg-[#D47254] dark:hover:text-[#141210] transition-colors"
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>Return to Book Reader</span>
        </button>
      </div>
    </main>
  );
}
