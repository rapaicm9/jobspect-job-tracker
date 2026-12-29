/** How this machine's keyboard writes a shortcut. Browser only: the server cannot know. */
export function shortcutHint(letter: string): string {
  return navigator.userAgent.toLowerCase().includes("mac") ? `⌘${letter}` : `Ctrl ${letter}`;
}
