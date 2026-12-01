// Category accents give the channel grid a colour cue per shelf (news, sport,
// movies, music, kids, drama) while the midnight canvas stays unchanged. Every
// hue is light enough to read on the dark surfaces used across the app.
const CATEGORY_ACCENTS: ReadonlyArray<readonly [readonly string[], string]> = [
  [["news", "business"], "#4cc9ff"],
  [["sport", "cricket", "football", "f1", "moto", "racing"], "#2ee6a8"],
  [["movie", "cinema", "hollywood"], "#ffc247"],
  [["music", "song"], "#b07cff"],
  [["kid", "cartoon", "anime", "animation"], "#ff6ec7"],
  [["drama", "entertainment"], "#ff7a90"],
];

const DEFAULT_ACCENT = "#ff9dbb";

export function categoryAccent(category: string): string {
  const value = category.toLowerCase();
  for (const [keywords, color] of CATEGORY_ACCENTS) {
    if (keywords.some((keyword) => value.includes(keyword))) {
      return color;
    }
  }
  return DEFAULT_ACCENT;
}
