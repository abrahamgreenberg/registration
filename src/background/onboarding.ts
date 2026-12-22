type Deps = {
  start: () => Promise<void>;
  openOptions: () => Promise<void>;
};

/**
 * On a fresh install only, starts the walkthrough and opens the planner where
 * it begins. Updates, Chrome updates and reloads never show it again. The
 * record is written before the tab opens, so the page finds it on load.
 */
export async function onInstalled(
  details: { reason: string },
  { start, openOptions }: Deps,
): Promise<void> {
  if (details.reason !== 'install') return;
  await start();
  await openOptions();
}
