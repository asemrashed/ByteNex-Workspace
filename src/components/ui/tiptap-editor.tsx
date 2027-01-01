"use client";

import { useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import Underline from "@tiptap/extension-underline";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Highlighter,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Code,
  Link2,
  Image as ImageIcon,
  Undo2,
  Redo2,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ResizableImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: "100%",
        parseHTML: (el) => el.getAttribute("width") || el.style.width || "100%",
        renderHTML: (attrs) => ({
          width: attrs.width,
          style: `width: ${attrs.width}; max-width: 100%; height: auto;`,
        }),
      },
    };
  },
});

function ToolbarBtn({
  active,
  onClick,
  title,
  disabled,
  children,
}: {
  active?: boolean;
  onClick: () => void;
  title: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40",
        active && "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
      )}
    >
      {children}
    </button>
  );
}

export function TiptapEditor({
  content,
  onChange,
  placeholder = "Write your note...",
  minHeightClass = "min-h-[200px]",
}: {
  content: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeightClass?: string;
}) {
  const [linkModal, setLinkModal] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [imageModal, setImageModal] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [imageWidth, setImageWidth] = useState("100%");

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      Highlight.configure({ multicolor: true }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: {
          class: "text-primary underline",
          rel: "noopener noreferrer",
          target: "_blank",
        },
      }),
      ResizableImage.configure({
        inline: false,
        allowBase64: false,
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
    ],
    content,
    onUpdate: ({ editor: e }) => {
      onChange(e.getHTML());
    },
    editorProps: {
      attributes: {
        class: cn(
          "tiptap-content w-full rounded-b-lg bg-background px-4 py-3 text-sm text-foreground outline-none",
          minHeightClass
        ),
        "data-placeholder": placeholder,
      },
    },
  });

  if (!editor) {
    return (
      <div
        className={cn(
          "rounded-lg border border-input bg-background p-4 text-xs text-muted-foreground",
          minHeightClass
        )}
      >
        Loading editor...
      </div>
    );
  }

  function applyLink() {
    if (!editor) return;
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
    } else {
      const href = /^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;
      const { from, to } = editor.state.selection;
      if (from === to) {
        // No text selected: insert the URL itself as clickable link text so it always shows!
        editor
          .chain()
          .focus()
          .insertContent({
            type: "text",
            text: trimmed,
            marks: [{ type: "link", attrs: { href } }],
          })
          .run();
      } else {
        editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
      }
    }
    setLinkUrl("");
    setLinkModal(false);
  }

  function insertImage() {
    if (!editor) return;
    const trimmed = imageUrl.trim();
    if (!trimmed) return;
    editor
      .chain()
      .focus()
      .setImage({ src: trimmed, width: imageWidth } as any)
      .run();
    setImageUrl("");
    setImageWidth("100%");
    setImageModal(false);
  }

  const isImageSelected = editor.isActive("image");

  return (
    <div className="overflow-hidden rounded-lg border border-input bg-card">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-0.5 border-b border-border bg-muted/50 p-1.5">
        <ToolbarBtn
          title="Bold"
          active={editor.isActive("bold")}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Italic"
          active={editor.isActive("italic")}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Underline"
          active={editor.isActive("underline")}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Strikethrough"
          active={editor.isActive("strike")}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <Strikethrough className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Highlight"
          active={editor.isActive("highlight")}
          onClick={() => editor.chain().focus().toggleHighlight({ color: "#fef08a" }).run()}
        >
          <Highlighter className="h-3.5 w-3.5" />
        </ToolbarBtn>

        <span className="mx-1 h-4 w-px bg-border" />

        <ToolbarBtn
          title="Heading 1"
          active={editor.isActive("heading", { level: 1 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          <Heading1 className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Heading 2"
          active={editor.isActive("heading", { level: 2 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Heading 3"
          active={editor.isActive("heading", { level: 3 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          <Heading3 className="h-3.5 w-3.5" />
        </ToolbarBtn>

        <span className="mx-1 h-4 w-px bg-border" />

        <ToolbarBtn
          title="Bullet List"
          active={editor.isActive("bulletList")}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Numbered List"
          active={editor.isActive("orderedList")}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Checklist / Sub-tasks"
          active={editor.isActive("taskList")}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        >
          <CheckSquare className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Blockquote"
          active={editor.isActive("blockquote")}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <Quote className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Code Block"
          active={editor.isActive("codeBlock")}
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        >
          <Code className="h-3.5 w-3.5" />
        </ToolbarBtn>

        <span className="mx-1 h-4 w-px bg-border" />

        <ToolbarBtn
          title="Insert / Edit Link"
          active={editor.isActive("link")}
          onClick={() => {
            setImageModal(false);
            setLinkUrl(editor.getAttributes("link").href || "");
            setLinkModal((v) => !v);
          }}
        >
          <Link2 className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Insert Image"
          active={isImageSelected}
          onClick={() => {
            setLinkModal(false);
            setImageModal((v) => !v);
          }}
        >
          <ImageIcon className="h-3.5 w-3.5" />
        </ToolbarBtn>

        <span className="mx-1 h-4 w-px bg-border" />

        <ToolbarBtn
          title="Undo"
          disabled={!editor.can().undo()}
          onClick={() => editor.chain().focus().undo().run()}
        >
          <Undo2 className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          title="Redo"
          disabled={!editor.can().redo()}
          onClick={() => editor.chain().focus().redo().run()}
        >
          <Redo2 className="h-3.5 w-3.5" />
        </ToolbarBtn>
      </div>

      {/* Inline Link Bar */}
      {linkModal && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/30 px-3 py-2">
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://example.com"
            className="min-w-[180px] flex-1 rounded-md border border-input bg-background px-2.5 py-1 text-xs"
          />
          <button
            type="button"
            onClick={applyLink}
            className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"
          >
            Apply Link
          </button>
          <button
            type="button"
            onClick={() => setLinkModal(false)}
            className="rounded-md border border-border px-2 py-1 text-xs"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Inline Image Insert Bar */}
      {imageModal && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/30 px-3 py-2">
          <input
            type="url"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="https://example.com/image.png"
            className="min-w-[180px] flex-1 rounded-md border border-input bg-background px-2.5 py-1 text-xs"
          />
          <select
            value={imageWidth}
            onChange={(e) => setImageWidth(e.target.value)}
            className="rounded-md border border-input bg-background px-2 py-1 text-xs"
          >
            <option value="25%">25%</option>
            <option value="50%">50%</option>
            <option value="75%">75%</option>
            <option value="100%">100%</option>
          </select>
          <button
            type="button"
            onClick={insertImage}
            className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"
          >
            Insert
          </button>
          <button
            type="button"
            onClick={() => setImageModal(false)}
            className="rounded-md border border-border px-2 py-1 text-xs"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Resize bar when an image inside the editor is selected */}
      {isImageSelected && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-border bg-accent/50 px-3 py-1.5 text-xs">
          <span className="font-medium text-foreground">Image Size:</span>
          {["25%", "50%", "75%", "100%"].map((w) => (
            <button
              key={w}
              type="button"
              onClick={() =>
                editor.chain().focus().updateAttributes("image", { width: w }).run()
              }
              className={cn(
                "rounded border border-border bg-background px-2 py-0.5 font-medium hover:bg-muted",
                editor.getAttributes("image").width === w &&
                  "border-primary bg-primary text-primary-foreground"
              )}
            >
              {w}
            </button>
          ))}
          <button
            type="button"
            onClick={() => editor.chain().focus().deleteSelection().run()}
            className="ml-auto inline-flex items-center gap-1 rounded px-2 py-0.5 text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="h-3 w-3" />
            Remove
          </button>
        </div>
      )}

      <EditorContent editor={editor} />
    </div>
  );
}
