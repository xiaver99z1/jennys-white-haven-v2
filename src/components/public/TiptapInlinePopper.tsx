import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import TextAlign from '@tiptap/extension-text-align'
import { Color, TextStyle } from '@tiptap/extension-text-style'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  ExternalLink,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Redo2,
  RemoveFormatting,
  Underline as UnderlineIcon,
  Undo2,
  X,
} from 'lucide-react'
import {
  MAX_CMS_PLAIN_BODY_LENGTH,
  MAX_CMS_PLAIN_FIELD_LENGTH,
  MAX_CMS_RICH_BODY_HTML_LENGTH,
  sanitizeCmsRichHtml,
  stripHtmlToPlainText,
  toEditorInitialHtml,
} from '#/lib/cms-rich-text'
import { getErrorMessage } from '#/lib/formatters'
import { useDialogA11y } from '#/lib/use-dialog-a11y'
import type { CmsSettingsDeepLinkSearch } from '#/types'

const COLOR_SWATCHES = [
  { label: 'Default Stone', value: '' },
  { label: 'Deep Espresso', value: '#1c1917' },
  { label: 'Warm Amber', value: '#92400e' },
  { label: 'Coastal Teal', value: '#0f766e' },
  { label: 'Soft Muted', value: '#57534e' },
] as const

export interface TiptapInlinePopperProps {
  isOpen: boolean
  label: string
  initialValue: string
  rich?: boolean
  multiline?: boolean
  maxLength?: number
  maxSerializedLength?: number
  adminLink?: CmsSettingsDeepLinkSearch
  onSave: (nextValue: string) => Promise<void>
  onClose: () => void
}

export default function TiptapInlinePopper({
  isOpen,
  label,
  initialValue,
  rich = false,
  multiline = false,
  maxLength = rich ? MAX_CMS_PLAIN_BODY_LENGTH : MAX_CMS_PLAIN_FIELD_LENGTH,
  maxSerializedLength = MAX_CMS_RICH_BODY_HTML_LENGTH,
  adminLink,
  onSave,
  onClose,
}: TiptapInlinePopperProps) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [charCount, setCharCount] = useState(
    () => stripHtmlToPlainText(initialValue, multiline || rich).length,
  )
  const isMountedRef = useRef(true)
  const handleSaveRef = useRef<() => Promise<void>>(async () => {})

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const dialogRef = useDialogA11y({
    isOpen,
    onClose,
    disabled: saving,
  })

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: false,
        codeBlock: false,
        code: false,
        horizontalRule: false,
        bulletList: rich ? {} : false,
        orderedList: rich ? {} : false,
        blockquote: rich ? {} : false,
        bold: rich ? {} : false,
        italic: rich ? {} : false,
        strike: rich ? {} : false,
        underline: rich ? {} : false,
      }),
      ...(rich
        ? [
            TextStyle,
            Color,
            TextAlign.configure({
              types: ['paragraph'],
            }),
          ]
        : []),
    ],
    content: toEditorInitialHtml(initialValue, rich),
    editorProps: {
      attributes: {
        'aria-label': `Edit ${label}`,
        class: `cms-rich-text text-sm text-stone-900 leading-relaxed ${
          rich || multiline ? 'min-h-[140px]' : 'min-h-[60px]'
        }`,
      },
      handleKeyDown: (_view, event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
          event.preventDefault()
          void handleSaveRef.current()
          return true
        }
        if (!rich && !multiline && event.key === 'Enter') {
          event.preventDefault()
          void handleSaveRef.current()
          return true
        }
        return false
      },
    },
    onUpdate: ({ editor: activeEditor }) => {
      setCharCount(activeEditor.getText().trim().length)
    },
  })

  useEffect(() => {
    if (!isOpen || !editor) return
    const html = toEditorInitialHtml(initialValue, rich)
    editor.commands.setContent(html, { emitUpdate: false })
    setCharCount(editor.getText().trim().length)
    setError(null)
    const timer = window.setTimeout(() => {
      editor.commands.focus('end')
    }, 40)
    return () => window.clearTimeout(timer)
  }, [isOpen, initialValue, rich, editor])

  const handleSave = async () => {
    if (!editor || saving) return
    setError(null)

    const rawHtml = editor.getHTML()
    const plain = stripHtmlToPlainText(rawHtml, multiline || rich)
    if (plain.length > maxLength) {
      setError(`Text must be ${maxLength} characters or fewer.`)
      return
    }

    const nextValue = rich ? sanitizeCmsRichHtml(rawHtml) : plain
    if (rich && nextValue.length > maxSerializedLength) {
      setError(
        `Formatted content exceeds the ${maxSerializedLength.toLocaleString()}-character storage limit. Please shorten the text or simplify formatting.`,
      )
      return
    }

    setSaving(true)
    try {
      await onSave(nextValue)
      if (isMountedRef.current) {
        onClose()
      }
    } catch (err) {
      if (isMountedRef.current) {
        setError(getErrorMessage(err, 'Failed to save wording changes.'))
      }
    } finally {
      if (isMountedRef.current) {
        setSaving(false)
      }
    }
  }
  handleSaveRef.current = handleSave

  if (!isOpen) return null

  const toolbarBtnClass = (active: boolean) =>
    `p-1.5 rounded-lg text-xs transition cursor-pointer disabled:opacity-35 ${
      active
        ? 'bg-amber-100 text-amber-950 font-semibold'
        : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
    }`

  return (
    <div
      className="fixed inset-0 z-70 bg-stone-950/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        e.stopPropagation()
        if (!saving) onClose()
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Edit ${label}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white border border-stone-200 shadow-2xl overflow-hidden focus:outline-none normal-case tracking-normal text-left"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-3.5 border-b border-stone-100 bg-stone-50/90">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.2em] font-bold text-amber-800">
              {rich ? 'Live WYSIWYG Editor' : 'Live Inline Text Editor'}
            </p>
            <h3 className="text-sm font-bold text-stone-900 truncate">
              {label}
            </h3>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close inline text editor"
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-200/60 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* WYSIWYG Toolbar */}
        {editor && (
          <div className="shrink-0 px-4 py-2 border-b border-stone-100 bg-white flex flex-wrap items-center gap-1">
            {rich && (
              <>
                <button
                  type="button"
                  title="Bold"
                  aria-label="Bold"
                  aria-pressed={editor.isActive('bold')}
                  onClick={() => editor.chain().focus().toggleBold().run()}
                  className={toolbarBtnClass(editor.isActive('bold'))}
                >
                  <Bold className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Italic"
                  aria-label="Italic"
                  aria-pressed={editor.isActive('italic')}
                  onClick={() => editor.chain().focus().toggleItalic().run()}
                  className={toolbarBtnClass(editor.isActive('italic'))}
                >
                  <Italic className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Underline"
                  aria-label="Underline"
                  aria-pressed={editor.isActive('underline')}
                  onClick={() => editor.chain().focus().toggleUnderline().run()}
                  className={toolbarBtnClass(editor.isActive('underline'))}
                >
                  <UnderlineIcon className="w-3.5 h-3.5" />
                </button>

                <span className="w-px h-4 bg-stone-200 mx-1" />

                <button
                  type="button"
                  title="Bullet list"
                  aria-label="Bullet list"
                  aria-pressed={editor.isActive('bulletList')}
                  onClick={() =>
                    editor.chain().focus().toggleBulletList().run()
                  }
                  className={toolbarBtnClass(editor.isActive('bulletList'))}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Numbered list"
                  aria-label="Numbered list"
                  aria-pressed={editor.isActive('orderedList')}
                  onClick={() =>
                    editor.chain().focus().toggleOrderedList().run()
                  }
                  className={toolbarBtnClass(editor.isActive('orderedList'))}
                >
                  <ListOrdered className="w-3.5 h-3.5" />
                </button>

                <span className="w-px h-4 bg-stone-200 mx-1" />

                <button
                  type="button"
                  title="Align left"
                  aria-label="Align left"
                  aria-pressed={editor.isActive({ textAlign: 'left' })}
                  onClick={() =>
                    editor.chain().focus().setTextAlign('left').run()
                  }
                  className={toolbarBtnClass(
                    editor.isActive({ textAlign: 'left' }),
                  )}
                >
                  <AlignLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Align center"
                  aria-label="Align center"
                  aria-pressed={editor.isActive({ textAlign: 'center' })}
                  onClick={() =>
                    editor.chain().focus().setTextAlign('center').run()
                  }
                  className={toolbarBtnClass(
                    editor.isActive({ textAlign: 'center' }),
                  )}
                >
                  <AlignCenter className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Align right"
                  aria-label="Align right"
                  aria-pressed={editor.isActive({ textAlign: 'right' })}
                  onClick={() =>
                    editor.chain().focus().setTextAlign('right').run()
                  }
                  className={toolbarBtnClass(
                    editor.isActive({ textAlign: 'right' }),
                  )}
                >
                  <AlignRight className="w-3.5 h-3.5" />
                </button>

                <span className="w-px h-4 bg-stone-200 mx-1" />

                <div
                  className="inline-flex items-center gap-1 px-1"
                  aria-label="Text color"
                >
                  {COLOR_SWATCHES.map((swatch) => {
                    const isActive = swatch.value
                      ? editor.isActive('textStyle', { color: swatch.value })
                      : !editor.getAttributes('textStyle').color
                    return (
                      <button
                        key={swatch.label}
                        type="button"
                        title={swatch.label}
                        aria-label={`Color: ${swatch.label}`}
                        onClick={() => {
                          if (swatch.value) {
                            editor.chain().focus().setColor(swatch.value).run()
                          } else {
                            editor.chain().focus().unsetColor().run()
                          }
                        }}
                        className={`w-4 h-4 rounded-full border transition cursor-pointer ${
                          isActive
                            ? 'ring-2 ring-amber-600 ring-offset-1 border-stone-400'
                            : 'border-stone-300 hover:scale-110'
                        }`}
                        style={{
                          backgroundColor: swatch.value || '#44403c',
                        }}
                      />
                    )
                  })}
                </div>

                <button
                  type="button"
                  title="Clear formatting"
                  aria-label="Clear formatting"
                  onClick={() =>
                    editor.chain().focus().clearNodes().unsetAllMarks().run()
                  }
                  className={toolbarBtnClass(false)}
                >
                  <RemoveFormatting className="w-3.5 h-3.5" />
                </button>

                <span className="w-px h-4 bg-stone-200 mx-1" />
              </>
            )}

            <button
              type="button"
              title="Undo"
              aria-label="Undo"
              disabled={!editor.can().undo()}
              onClick={() => editor.chain().focus().undo().run()}
              className={toolbarBtnClass(false)}
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Redo"
              aria-label="Redo"
              disabled={!editor.can().redo()}
              onClick={() => editor.chain().focus().redo().run()}
              className={toolbarBtnClass(false)}
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>

            <span className="ml-auto text-[11px] text-stone-400 tabular-nums">
              {charCount}/{maxLength}
            </span>
          </div>
        )}

        {/* Editor Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium"
            >
              {error}
            </div>
          )}

          <div
            onClick={() => editor?.commands.focus()}
            className="cms-rich-editor rounded-xl border border-stone-200 bg-stone-50/40 focus-within:bg-white focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-500/20 px-3.5 py-3 transition cursor-text"
          >
            <EditorContent editor={editor} />
          </div>

          <p className="text-[11px] text-stone-400">
            Changes publish immediately to the live site. Press{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200 text-stone-600 text-[10px]">
              Ctrl+Enter
            </kbd>{' '}
            to save.
          </p>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3.5 border-t border-stone-100 bg-stone-50/80 flex flex-wrap items-center justify-between gap-2">
          {adminLink ? (
            <Link
              to="/admin/settings"
              search={adminLink}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500 hover:text-amber-900 transition"
            >
              <span>Open in Admin CMS</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 transition cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
