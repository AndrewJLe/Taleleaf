"use client";

import { type ReactNode, useState } from "react";
import { addFolder, BOOKS, orderFolders, mayRemoveFolder, removeFolder, renameFolder } from "@/lib/folders";
import type { Folder } from "@/lib/types";
import { useReorder } from "@/lib/use-reorder";
import { BooksIcon, CrossIcon, FolderIcon, GripIcon, HeartIcon, PencilIcon, PlusIcon } from "../icons";
import { NameForm } from "../NameForm";

export const ALL = "all";
export const FAVORITES = "favorites";

interface Props {
  folders: Folder[];
  /** The one that's open: all books, favorites, or a folder's id. */
  open: string;
  counts: Map<string, number>;
  /** The one a book is being held over. */
  over: string | null;
  onOpen: (id: string) => void;
}

/** All books, favorites and the reader's own folders. Books can be dragged onto them. */
export function Shelves({ folders, open, counts, over, onOpen }: Props) {
  const [naming, setNaming] = useState<string | null>(null);
  const { list, shown, lifted, grip } = useReorder(
    folders.map((f) => f.id),
    (ids) => void orderFolders(ids),
  );
  const shelf = (id: string, name: string, icon: ReactNode, aside?: ReactNode) => (
    <div
      data-zone={id === ALL ? undefined : id}
      className={`reveal relative flex items-center rounded-[10px] ${
        over === id ? "bg-tint inset-ring-2 inset-ring-leaf" : id === open ? "bg-note" : "bg-panel hover:bg-shell"
      } ${lifted === id ? "z-1 bg-panel shadow-[0_16px_34px_rgb(20_25_20/0.24)]" : ""}`}
    >
      <button
        aria-current={id === open ? "page" : undefined}
        className={`flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-[10px] pr-2 pl-3 text-left whitespace-nowrap ${id === open ? "font-semibold" : ""}`}
        onClick={() => onOpen(id)}
      >
        {icon}
        <span className="truncate">{name}</span>
        <span className="ml-auto font-normal text-muted">{counts.get(id) ?? 0}</span>
      </button>
      {aside && (
        // Over the end of the name, which needs the room the rest of the time.
        <span className="on-hover absolute inset-y-0 right-0 flex items-center rounded-r-[10px] bg-inherit pl-1 pointer-coarse:static">
          {aside}
        </span>
      )}
    </div>
  );
  return (
    <nav aria-label="Folders" className="flex gap-1 max-md:-mx-4.5 max-md:overflow-x-auto max-md:px-4.5 md:flex-col">
      {shelf(ALL, "All books", <BooksIcon />)}
      {shelf(FAVORITES, "Favorites", <HeartIcon />)}
      <ul ref={list} className="relative flex gap-1 md:flex-col">
        {shown.map((id) => {
          const folder = folders.find((f) => f.id === id);
          if (!folder) return null;
          return (
            <li key={id} data-item={id} className={`relative ${lifted === id ? "z-1" : ""}`}>
              {naming === id ? (
                <NameForm
                  name={folder.name}
                  onSave={(name) => {
                    void renameFolder(id, name);
                    setNaming(null);
                  }}
                  onCancel={() => setNaming(null)}
                />
              ) : (
                shelf(
                  id,
                  folder.name,
                  <FolderIcon />,
                  <>
                    <button
                      aria-label={`Rename ${folder.name}`}
                      title="Rename"
                      className={`btn-icon w-7.5 ${id === open ? "" : "max-md:hidden"}`}
                      onClick={() => setNaming(id)}
                    >
                      <PencilIcon size={15} />
                    </button>
                    <button
                      aria-label={`Remove the folder ${folder.name}`}
                      title="Remove this folder. Its books stay in your library"
                      className={`btn-icon w-7.5 ${id === open ? "" : "max-md:hidden"}`}
                      onClick={async () => {
                        if (!(await mayRemoveFolder(folder, "book"))) return;
                        if (id === open) onOpen(ALL);
                        void removeFolder(id);
                      }}
                    >
                      <CrossIcon size={15} />
                    </button>
                    <button
                      {...grip(id)}
                      aria-label={`Move ${folder.name}. Use the up and down arrow keys.`}
                      title="Drag to move this folder"
                      className="grid h-11 w-6 cursor-grab touch-none place-items-center text-muted hover:text-ink max-md:hidden"
                    >
                      <GripIcon />
                    </button>
                  </>,
                )
              )}
            </li>
          );
        })}
      </ul>
      <button
        className="btn-text mx-0 inline-flex min-h-11 shrink-0 items-center gap-2.5 px-3.5 whitespace-nowrap"
        onClick={async () => setNaming((await addFolder(BOOKS, "New folder")).id)}
      >
        <PlusIcon />
        New folder
      </button>
    </nav>
  );
}
