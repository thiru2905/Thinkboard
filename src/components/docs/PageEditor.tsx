import { useEffect, useMemo } from "react";
import {
  useCreateBlockNote,
  SuggestionMenuController,
  getDefaultReactSlashMenuItems,
} from "@blocknote/react";
import { filterSuggestionItems, type PartialBlock } from "@blocknote/core";
import { BlockNoteView } from "@blocknote/mantine";
import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { Boxes, Network, GitBranch } from "lucide-react";
import { docSchema, DocEmbedContext } from "./embedBlocks";

/** Stable API the shell uses without importing BlockNote types itself. */
export interface PageEditorApi {
  getBlocks: () => unknown[];
  toMarkdown: () => Promise<string>;
  replaceAll: (blocks: unknown[]) => void;
  insertMarkdownAfterCursor: (md: string) => Promise<void>;
  /** True when the document holds no meaningful content yet. */
  isEmpty: () => boolean;
  /** Parse Markdown into blocks and either replace the doc or append. */
  importMarkdown: (md: string, replace: boolean) => Promise<void>;
  /** Parse HTML into blocks and either replace the doc or append. */
  importHTML: (html: string, replace: boolean) => Promise<void>;
  /**
   * Apply targeted find/replace edits at the block level (preserving embeds and
   * untouched blocks). An empty `replace` deletes a block whose text fully
   * matched. Returns the number of blocks changed.
   */
  applyEdits: (edits: { find: string; replace: string }[]) => number;
}

export interface PageEditorProps {
  initialContent: unknown[];
  projectId: string;
  workspaceId: string;
  isDark: boolean;
  onChange: (blocks: unknown[]) => void;
  onReady: (api: PageEditorApi) => void;
}

export default function PageEditor({
  initialContent,
  projectId,
  workspaceId,
  isDark,
  onChange,
  onReady,
}: PageEditorProps) {
  const initial = useMemo(
    () =>
      Array.isArray(initialContent) && initialContent.length > 0
        ? (initialContent as PartialBlock[])
        : undefined,
    [initialContent],
  );

  const editor = useCreateBlockNote({ schema: docSchema, initialContent: initial });

  useEffect(() => {
    // Insert blocks after the current cursor, falling back to the document end
    // when the editor has no text cursor (e.g. focus is inside a modal).
    const appendBlocks = (blocks: PartialBlock[]) => {
      if (!blocks.length) return;
      const doc = editor.document;
      let ref = doc[doc.length - 1];
      try {
        ref = editor.getTextCursorPosition().block;
      } catch {
        /* keep the last block as the insertion anchor */
      }
      if (ref) editor.insertBlocks(blocks, ref, "after");
      else editor.replaceBlocks(editor.document, blocks);
    };

    const applyBlocks = (blocks: PartialBlock[], replace: boolean) => {
      if (!blocks.length) return;
      if (replace) editor.replaceBlocks(editor.document, blocks);
      else appendBlocks(blocks);
    };

    const api: PageEditorApi = {
      getBlocks: () => editor.document,
      toMarkdown: async () => {
        try {
          return await editor.blocksToMarkdownLossy(editor.document);
        } catch {
          return "";
        }
      },
      replaceAll: (blocks) => {
        if (!Array.isArray(blocks) || blocks.length === 0) return;
        editor.replaceBlocks(editor.document, blocks as PartialBlock[]);
      },
      insertMarkdownAfterCursor: async (md) => {
        const blocks = await editor.tryParseMarkdownToBlocks(md);
        appendBlocks(blocks as PartialBlock[]);
      },
      isEmpty: () => {
        const doc = editor.document;
        if (doc.length === 0) return true;
        if (doc.length > 1) return false;
        const only = doc[0] as { type?: string; content?: unknown };
        const content = only?.content;
        const text = Array.isArray(content)
          ? content
              .map((c) => (c as { text?: string })?.text ?? "")
              .join("")
              .trim()
          : "";
        return only?.type === "paragraph" && text.length === 0;
      },
      importMarkdown: async (md, replace) => {
        const blocks = await editor.tryParseMarkdownToBlocks(md);
        applyBlocks(blocks as PartialBlock[], replace);
      },
      importHTML: async (html, replace) => {
        const blocks = await editor.tryParseHTMLToBlocks(html);
        applyBlocks(blocks as PartialBlock[], replace);
      },
      applyEdits: (edits) => {
        if (!Array.isArray(edits) || edits.length === 0) return 0;
        let changed = 0;
        const toDelete: string[] = [];
        for (const block of editor.document) {
          // Only text-bearing blocks have an inline-content array; skip embeds,
          // tables, images, etc. so they're never clobbered.
          const content = (block as { content?: unknown }).content;
          if (!Array.isArray(content)) continue;
          const text = content.map((c) => (c as { text?: string })?.text ?? "").join("");
          if (!text) continue;
          let next = text;
          for (const e of edits) {
            if (e.find && next.includes(e.find)) next = next.split(e.find).join(e.replace);
          }
          if (next === text) continue;
          const id = (block as { id: string }).id;
          if (next.trim() === "") {
            toDelete.push(id);
          } else {
            editor.updateBlock(id, { content: next } as PartialBlock);
          }
          changed++;
        }
        if (toDelete.length) editor.removeBlocks(toDelete);
        return changed;
      },
    };
    onReady(api);
  }, [editor, onReady]);

  const embedItems = useMemo(
    () => [
      {
        title: "Canvas frame",
        subtext: "Embed a live canvas frame",
        group: "Embeds",
        icon: <Boxes className="h-4 w-4" />,
        onItemClick: () =>
          editor.insertBlocks(
            [{ type: "embed_canvas_frame" }],
            editor.getTextCursorPosition().block,
            "after",
          ),
      },
      {
        title: "Roadmap node",
        subtext: "Embed a live roadmap node",
        group: "Embeds",
        icon: <Network className="h-4 w-4" />,
        onItemClick: () =>
          editor.insertBlocks(
            [{ type: "embed_roadmap_node" }],
            editor.getTextCursorPosition().block,
            "after",
          ),
      },
      {
        title: "Roadmap branch",
        subtext: "Embed a live roadmap branch",
        group: "Embeds",
        icon: <GitBranch className="h-4 w-4" />,
        onItemClick: () =>
          editor.insertBlocks(
            [{ type: "embed_roadmap_branch" }],
            editor.getTextCursorPosition().block,
            "after",
          ),
      },
    ],
    [editor],
  );

  return (
    <DocEmbedContext.Provider value={{ projectId, workspaceId }}>
      <div className="mx-auto h-full w-full max-w-3xl px-4 py-8">
        <BlockNoteView
          editor={editor}
          theme={isDark ? "dark" : "light"}
          slashMenu={false}
          onChange={() => onChange(editor.document)}
        >
          <SuggestionMenuController
            triggerCharacter="/"
            getItems={async (query) =>
              filterSuggestionItems(
                [...getDefaultReactSlashMenuItems(editor), ...(embedItems as never[])],
                query,
              )
            }
          />
        </BlockNoteView>
      </div>
    </DocEmbedContext.Provider>
  );
}
