/**
 * Link to a team's line combinations on DailyFaceoff. Slugs are the full team name,
 * lowercased, accents and periods dropped: "Montréal Canadiens" -> montreal-canadiens.
 * We only link out; DailyFaceoff's lineups are not pulled into the app.
 */
export function dailyFaceoffUrl(teamName: string): string {
  const slug = teamName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `https://www.dailyfaceoff.com/teams/${slug}/line-combinations`;
}
