"use client";

// Client-owned because a menu is open or it is not.

import type { Menu } from "@base-ui/react/menu";
import { EllipsisVertical } from "lucide-react";

import type { Stage } from "@/lib/enums";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/dropdown-menu";
import { MoveMenuItems } from "@/ui/move-menu";

import { ROW_MENU } from "../row-keyboard";
import { legalMoves } from "../stage-moves";
import { describeRow, type ApplicationRow } from "../to-application-row";

/** What ties every row's button to the one menu there is. */
export type RowMenuHandle = Menu.Handle<ApplicationRow>;

export interface RowMenuButtonProps {
  row: ApplicationRow;
  menu: RowMenuHandle;
  /** Whether its row is the one Tab stops at. */
  isStop: boolean;
}

/** Over the row's link, which covers the rest of it. */
export function RowMenuButton({ row, menu, isStop }: RowMenuButtonProps) {
  return (
    <DropdownMenuTrigger
      handle={menu}
      payload={row}
      {...{ [ROW_MENU]: row.id }}
      tabIndex={isStop ? 0 : -1}
      // Which application, because a column of identical buttons is not what a screen
      // reader should hear.
      aria-label={`Move or delete ${describeRow(row)}`}
      className="relative z-2 inline-flex size-7 min-h-(--target-min) min-w-(--target-min) scroll-mt-14 scroll-mb-24 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-focus-ring data-popup-open:bg-accent data-popup-open:text-accent-foreground"
    >
      <EllipsisVertical aria-hidden="true" className="size-4" />
    </DropdownMenuTrigger>
  );
}

export interface RowMenuProps {
  menu: RowMenuHandle;
  onMove: (row: ApplicationRow, to: Stage) => void;
  onDelete: (row: ApplicationRow) => void;
}

/**
 * One menu for the whole list, holding whichever row it was opened on: the moves the
 * board and the detail page offer, and Delete, apart from them because it is the one
 * that cannot be taken back.
 */
export function RowMenu({ menu, onMove, onDelete }: RowMenuProps) {
  return (
    <DropdownMenu handle={menu}>
      {({ payload: row }: { payload: ApplicationRow | undefined }) => (
        <DropdownMenuContent align="end" className="w-auto">
          {row !== undefined && (
            <>
              <MoveMenuItems
                from={row.stage}
                {...legalMoves(row.stage)}
                onMove={(to) => {
                  onMove(row, to);
                }}
              />
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => {
                  onDelete(row);
                }}
              >
                Delete
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      )}
    </DropdownMenu>
  );
}
