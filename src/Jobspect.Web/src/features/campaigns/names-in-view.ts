/**
 * The names to put on applications, by campaign, or none when they would all be the
 * same one.
 *
 * By what is on the screen and not by what the account holds: a second campaign with
 * nothing showing from it is not something to tell applications apart by.
 */
export function campaignNamesInView(
  campaignIds: string[],
  campaigns: { id: string; name: string }[],
): Map<string, string> {
  const inView = new Set(campaignIds);
  const names = new Map(
    campaigns.filter(({ id }) => inView.has(id)).map(({ id, name }) => [id, name]),
  );

  return names.size > 1 ? names : new Map<string, string>();
}
