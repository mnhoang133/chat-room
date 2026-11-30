import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  AlertCircle,
  Bold,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Send,
  Underline as UnderlineIcon,
  Unlink,
  X,
} from 'lucide-react';
import { resolveImageUrl } from '../config/env';
import {
  ApiError,
  deleteUnattachedImage,
  uploadImage,
} from '../services/api';
import type { ImageAttachment, MessageImage } from '../types/chat';
import {
  isByteSizeExceeded,
  isMessageEmpty,
  normalizeOutgoingHtml,
} from '../utils/sanitize';

interface MessageComposerProps {
  roomId: string;
  onSend: (html: string, image: MessageImage | null) => void;
}

interface RoomDraft {
  html: string;
  attachment: ImageAttachment | null;
}

/**
 * Chuẩn hóa URL người dùng nhập:
 * - Nếu nhập "google.com" chưa có scheme -> tự thêm "https://google.com"
 * - Chỉ cho phép http:, https:, mailto:
 */
function normalizeAndValidateLinkUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Chặn ngay nếu cố tình nhập scheme nguy hiểm như javascript:, data:, vbscript:
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return ['http:', 'https:', 'mailto:'].includes(parsed.protocol)
        ? trimmed
        : null;
    } catch {
      return null;
    }
  }

  // Nếu người dùng nhập domain trần (vd: google.com, mdn.io/docs) -> tự thêm https://
  const withHttps = `https://${trimmed}`;
  try {
    const parsed = new URL(withHttps);
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return null;
    }
    return withHttps;
  } catch {
    return null;
  }
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function MessageComposer({ roomId, onSend }: MessageComposerProps) {
  const [attachment, setAttachment] = useState<ImageAttachment | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [isLinkOpen, setIsLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [, setEditorTick] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const draftsRef = useRef<Map<string, RoomDraft>>(new Map());
  const prevRoomIdRef = useRef<string>(roomId);
  const attachmentRef = useRef<ImageAttachment | null>(attachment);
  const savedSelectionRef = useRef<{ from: number; to: number } | null>(null);
  attachmentRef.current = attachment;

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        codeBlock: false,
        code: false,
        strike: false,
        horizontalRule: false,
        link: false,
      }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        protocols: ['http', 'https', 'mailto'],
        HTMLAttributes: {
          rel: 'noopener noreferrer',
          target: '_blank',
        },
      }),
      Placeholder.configure({
        placeholder: 'Soạn tin nhắn...',
      }),
    ],
    editorProps: {
      attributes: {
        class:
          'rich-content no-scrollbar min-h-[42px] max-h-36 overflow-y-auto px-3 py-2 text-stone-900 dark:text-stone-100 focus:outline-none',
      },
      handleKeyDown: (_view, event) => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          handleSendRef.current();
          return true;
        }
        if (
          event.key === 'Enter' &&
          !event.shiftKey &&
          !editor?.isActive('bulletList') &&
          !editor?.isActive('orderedList')
        ) {
          event.preventDefault();
          handleSendRef.current();
          return true;
        }
        return false;
      },
    },
    onUpdate: () => {
      setComposerError(null);
      setEditorTick((t) => t + 1);
    },
    onSelectionUpdate: () => {
      setEditorTick((t) => t + 1);
    },
  });

  // Lưu và khôi phục bản nháp khi đổi phòng
  useEffect(() => {
    if (!editor) return;
    const prevId = prevRoomIdRef.current;
    if (prevId !== roomId) {
      draftsRef.current.set(prevId, {
        html: editor.getHTML(),
        attachment: attachmentRef.current,
      });

      const nextDraft = draftsRef.current.get(roomId);
      editor.commands.setContent(nextDraft?.html ?? '', { emitUpdate: false });
      setAttachment(nextDraft?.attachment ?? null);
      setComposerError(null);
      setIsLinkOpen(false);
      prevRoomIdRef.current = roomId;
    }
  }, [editor, roomId]);

  const handleSend = useCallback(() => {
    if (!editor || isUploading) return;

    const rawHtml = editor.getHTML();
    const currentAttachment = attachmentRef.current;

    if (isMessageEmpty(rawHtml, Boolean(currentAttachment))) {
      setComposerError('Vui lòng nhập nội dung hoặc đính kèm một hình ảnh.');
      return;
    }

    const normalized = normalizeOutgoingHtml(rawHtml);
    if (isByteSizeExceeded(normalized)) {
      setComposerError('Nội dung tin nhắn quá dài. Vui lòng rút gọn lại.');
      return;
    }

    const imagePayload: MessageImage | null = currentAttachment
      ? {
          id: currentAttachment.id,
          url: currentAttachment.url,
          mimeType: currentAttachment.mimeType,
          width: currentAttachment.width,
          height: currentAttachment.height,
        }
      : null;

    onSend(normalized, imagePayload);
    editor.commands.clearContent(true);
    setAttachment(null);
    setComposerError(null);
    setIsLinkOpen(false);
    draftsRef.current.delete(roomId);
  }, [editor, isUploading, onSend, roomId]);

  const handleSendRef = useRef(handleSend);
  handleSendRef.current = handleSend;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setComposerError(null);
    setIsUploading(true);
    const previousId = attachmentRef.current?.id ?? null;

    try {
      const uploaded = await uploadImage(file, previousId);
      setAttachment(uploaded);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Không thể tải ảnh lên. Nội dung đang soạn vẫn được giữ nguyên.';
      setComposerError(message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveAttachment = () => {
    const current = attachmentRef.current;
    setAttachment(null);
    if (current?.id) {
      void deleteUnattachedImage(current.id);
    }
  };

  const openLinkPopover = () => {
    if (!editor) return;
    if (isLinkOpen) {
      setIsLinkOpen(false);
      return;
    }

    // Nếu đang ở trong một link có sẵn, mở rộng vùng chọn ra toàn bộ link đó
    if (editor.isActive('link')) {
      editor.chain().focus().extendMarkRange('link').run();
    }

    const { from, to } = editor.state.selection;
    savedSelectionRef.current = { from, to };
    const selectedText = editor.state.doc.textBetween(from, to, ' ').trim();
    const currentHref = (editor.getAttributes('link').href as string) ?? '';

    setLinkText(selectedText);
    setLinkUrl(currentHref || 'https://');
    setLinkError(null);
    setIsLinkOpen(true);
  };

  const applyLink = () => {
    if (!editor) return;
    const validHref = normalizeAndValidateLinkUrl(linkUrl);
    if (!validHref) {
      setLinkError(
        'Vui lòng nhập liên kết hợp lệ (ví dụ: https://developer.mozilla.org).',
      );
      return;
    }

    const sel = savedSelectionRef.current ?? {
      from: editor.state.selection.from,
      to: editor.state.selection.to,
    };
    const originalText = editor.state.doc
      .textBetween(sel.from, sel.to, ' ')
      .trim();
    const displayLabel = linkText.trim() || originalText || validHref;

    if (sel.from !== sel.to && displayLabel === originalText) {
      // Đã bôi đen chữ sẵn và giữ nguyên chữ -> gắn mark link trực tiếp lên vùng chọn
      editor
        .chain()
        .focus()
        .setTextSelection(sel)
        .setLink({ href: validHref })
        .run();
    } else {
      // Chưa bôi đen chữ hoặc người dùng nhập chữ hiển thị mới -> chèn thẻ <a> tại vị trí con trỏ
      const safeHref = escapeHtmlText(validHref);
      const safeLabel = escapeHtmlText(displayLabel);
      editor
        .chain()
        .focus()
        .insertContentAt(
          sel,
          `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${safeLabel}</a> `,
        )
        .run();
    }

    setIsLinkOpen(false);
    setLinkError(null);
  };

  const removeLink = () => {
    if (!editor) return;
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    setIsLinkOpen(false);
    setLinkError(null);
  };

  const currentHtml = editor?.getHTML() ?? '';
  const canSend =
    !isUploading && !isMessageEmpty(currentHtml, Boolean(attachment));

  return (
    <div className="border-t border-stone-200/80 bg-white px-3 py-3 sm:px-5 sm:py-3.5 dark:border-stone-800 dark:bg-stone-900 transition-colors">
      {composerError && (
        <div
          role="alert"
          className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
        >
          <span className="inline-flex items-center gap-1.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {composerError}
          </span>
          <button
            type="button"
            aria-label="Đóng thông báo lỗi"
            onClick={() => setComposerError(null)}
            className="rounded p-0.5 hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {(isUploading || attachment) && (
        <div className="mb-2.5 flex items-center gap-3 rounded-xl border border-stone-200 bg-stone-50 p-2 dark:border-stone-700 dark:bg-stone-800">
          {isUploading ? (
            <div className="flex items-center gap-2 px-2 py-1 text-xs font-medium text-stone-600 dark:text-stone-300">
              <Loader2 className="h-4 w-4 animate-spin text-accent-800 dark:text-accent-400" />
              Đang tải ảnh lên...
            </div>
          ) : (
            attachment && (
              <>
                <img
                  src={resolveImageUrl(attachment.url)}
                  alt="Ảnh chuẩn bị gửi"
                  className="h-14 w-14 rounded-lg border border-stone-200 object-cover dark:border-stone-700"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-stone-700 dark:text-stone-200">
                    Đã đính kèm 1 hình ảnh ({attachment.width}×{attachment.height})
                  </div>
                  <div className="text-[11px] text-stone-400 dark:text-stone-500">
                    Bấm X để hủy và xóa ảnh nháp, hoặc chọn ảnh khác thay thế
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Gỡ ảnh đính kèm"
                  onClick={handleRemoveAttachment}
                  className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-200 hover:text-stone-700 dark:hover:bg-stone-700 dark:hover:text-stone-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </>
            )
          )}
        </div>
      )}

      {isLinkOpen && (
        <div className="mb-2.5 rounded-xl border border-stone-200 bg-stone-50 p-3 dark:border-stone-700 dark:bg-stone-800 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-stone-500 dark:text-stone-400 mb-1">
                Chữ hiển thị (tùy chọn)
              </label>
              <input
                type="text"
                value={linkText}
                onChange={(e) => setLinkText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    applyLink();
                  } else if (e.key === 'Escape') {
                    setIsLinkOpen(false);
                  }
                }}
                placeholder="Ví dụ: Tài liệu MDN"
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-accent-700 focus:outline-none dark:border-stone-600 dark:bg-stone-900 dark:text-stone-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-500 dark:text-stone-400 mb-1">
                Địa chỉ liên kết (URL)
              </label>
              <input
                type="url"
                value={linkUrl}
                autoFocus
                onChange={(e) => {
                  setLinkUrl(e.target.value);
                  if (linkError) setLinkError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    applyLink();
                  } else if (e.key === 'Escape') {
                    setIsLinkOpen(false);
                  }
                }}
                placeholder="https://example.com"
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-accent-700 focus:outline-none dark:border-stone-600 dark:bg-stone-900 dark:text-stone-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            {editor?.isActive('link') && (
              <button
                type="button"
                onClick={removeLink}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs text-stone-700 hover:bg-stone-100 dark:border-stone-600 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-700 cursor-pointer"
              >
                <Unlink className="h-3.5 w-3.5" />
                Gỡ liên kết
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsLinkOpen(false)}
              className="rounded-lg px-2.5 py-1 text-xs text-stone-500 hover:bg-stone-200 dark:text-stone-400 dark:hover:bg-stone-700 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={applyLink}
              className="rounded-lg bg-accent-800 px-3 py-1 text-xs font-medium text-white hover:bg-accent-900 dark:bg-accent-700 dark:hover:bg-accent-600 cursor-pointer"
            >
              Áp dụng
            </button>
          </div>

          {linkError && (
            <p className="text-xs text-red-600 dark:text-red-400">
              {linkError}
            </p>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-stone-300 bg-white focus-within:border-accent-700 focus-within:ring-2 focus-within:ring-accent-700/15 dark:border-stone-700 dark:bg-stone-800 dark:focus-within:border-accent-600 transition">
        <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-2.5 py-1.5 dark:border-stone-700/80">
          <div className="flex flex-wrap items-center gap-1">
            <ToolbarButton
              label="In đậm (Ctrl+B)"
              active={editor?.isActive('bold') ?? false}
              onClick={() => editor?.chain().focus().toggleBold().run()}
            >
              <Bold className="h-4 w-4" />
            </ToolbarButton>

            <ToolbarButton
              label="In nghiêng (Ctrl+I)"
              active={editor?.isActive('italic') ?? false}
              onClick={() => editor?.chain().focus().toggleItalic().run()}
            >
              <Italic className="h-4 w-4" />
            </ToolbarButton>

            <ToolbarButton
              label="Gạch chân (Ctrl+U)"
              active={editor?.isActive('underline') ?? false}
              onClick={() => editor?.chain().focus().toggleUnderline().run()}
            >
              <UnderlineIcon className="h-4 w-4" />
            </ToolbarButton>

            <ToolbarButton
              label="Danh sách chấm"
              active={editor?.isActive('bulletList') ?? false}
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
            >
              <List className="h-4 w-4" />
            </ToolbarButton>

            <ToolbarButton
              label="Danh sách số"
              active={editor?.isActive('orderedList') ?? false}
              onClick={() => editor?.chain().focus().toggleOrderedList().run()}
            >
              <ListOrdered className="h-4 w-4" />
            </ToolbarButton>

            <ToolbarButton
              label="Chèn liên kết"
              active={(editor?.isActive('link') ?? false) || isLinkOpen}
              onClick={openLinkPopover}
            >
              <Link2 className="h-4 w-4" />
            </ToolbarButton>

            <div className="mx-1 h-4 w-px bg-stone-200 dark:bg-stone-700" />

            <ToolbarButton
              label="Đính kèm ảnh"
              active={Boolean(attachment)}
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus className="h-4 w-4" />
            </ToolbarButton>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Chọn tệp ảnh đính kèm"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          <span className="hidden sm:inline text-[11px] text-stone-400 dark:text-stone-500">
            Enter để gửi · Shift+Enter xuống dòng
          </span>
        </div>

        <div className="flex items-end gap-2 p-1.5">
          <div className="flex-1 min-w-0">
            <EditorContent editor={editor} />
          </div>

          <button
            type="button"
            onClick={handleSend}
            disabled={!canSend}
            aria-label="Gửi tin nhắn"
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent-800 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-accent-900 dark:bg-accent-700 dark:hover:bg-accent-600 disabled:opacity-45 disabled:cursor-not-allowed transition shrink-0 cursor-pointer"
          >
            {isUploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span>Gửi</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface ToolbarButtonProps {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function ToolbarButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`rounded-lg p-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        active
          ? 'bg-accent-100 text-accent-900 dark:bg-accent-900/50 dark:text-accent-200'
          : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-stone-700 dark:hover:text-stone-100'
      }`}
    >
      {children}
    </button>
  );
}
