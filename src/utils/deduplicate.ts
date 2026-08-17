
export const deduplicateTracks = <T extends { id: string; title: string }>(tracks: T[]): T[] => {
  const trackMap = new Map<string, T>();
  tracks.forEach(track => {
    // Unique key: either ID or lowercased title to enforce uniqueness
    const uniqueKey = track.id || track.title.toLowerCase().trim();
    // Overwrite existing if found (preserving the newest)
    trackMap.set(uniqueKey, track);
  });
  return Array.from(trackMap.values());
};
