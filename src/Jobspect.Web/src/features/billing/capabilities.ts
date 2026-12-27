import type { Entitlement } from "@/lib/enums";

/** What unlocking Pro costs, wherever it is offered. */
export const PRO_TERMS =
  "Pro is a single unlock that does not expire. Payments aren't connected yet, so unlocking it costs nothing right now.";

/**
 * What each paid capability is called and what it buys.
 *
 * Keyed by entitlement rather than by screen, so a refusal names the thing that
 * was refused. "Upgrade to continue" would be true of all five and useful about
 * none of them.
 */
export const CAPABILITIES: Record<Entitlement, { name: string; sentence: string; adds: string }> = {
  CustomFields: {
    name: "Custom fields",
    sentence: "Custom fields are part of Pro.",
    adds: "Record anything the built-in fields miss, then filter and sort by it.",
  },
  FullAnalytics: {
    name: "Full analytics",
    sentence: "Full analytics is part of Pro.",
    adds: "See where applications stall, how long replies take, and progress on a weekly goal.",
  },
  FollowUpRules: {
    name: "Automatic follow-ups",
    sentence: "Automatic follow-ups are part of Pro.",
    adds: "Get a reminder when an application has gone unanswered for as long as you choose.",
  },
  MultipleCampaigns: {
    name: "Several campaigns",
    sentence: "Having more than one campaign is part of Pro.",
    adds: "Keep separate job searches apart, each with its own board and figures.",
  },
  Export: {
    name: "Export",
    sentence: "Exporting your data is part of Pro.",
    adds: "Download everything on your account as one file.",
  },
};
