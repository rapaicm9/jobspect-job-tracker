"use client";

// Client-owned because the dialog it opens is.

import { Button } from "@/ui/button";

import { deleteApplicationAndReturn } from "../actions/delete-application-and-return";
import { searchLeft } from "../way-back";

import { DeleteApplicationDialog } from "./delete-application-dialog";
import type { OpenedFrom } from "./detail-header";

export interface DeleteApplicationButtonProps {
  applicationId: string;
  role: string;
  accountId: string | null;
  /** The raw scope off the URL, so the way out lands on the screen it came from. */
  campaignId: string | null;
  from: OpenedFrom;
}

/**
 * The detail view's delete, beside Status in the header.
 *
 * `destructive` rather than the list's ghost icon: there is one of these on the
 * screen instead of one per row, and the button is the whole of what it does, so
 * it can say what it is. In this design system that is red lettering on a faint
 * wash rather than a filled red block, which sits at the same weight as the
 * outlined Status button next to it without borrowing its border.
 *
 * Leaving the page is the server's job here rather than this component's - see
 * the action for why a `router.replace` after the fact loses a race often enough
 * to watch it happen.
 */
export function DeleteApplicationButton({
  applicationId,
  role,
  accountId,
  campaignId,
  from,
}: DeleteApplicationButtonProps) {
  return (
    <DeleteApplicationDialog
      subject={role}
      onConfirm={() =>
        deleteApplicationAndReturn({
          applicationId,
          campaignId,
          from,
          // As it was left, which is where the link above this leads too.
          search: accountId === null ? "" : searchLeft(accountId),
        })
      }
      trigger={
        <Button type="button" variant="destructive" size="sm">
          Delete
        </Button>
      }
    />
  );
}
