export function getPlayerRankTitle(
  confirmedTrips: number,
  votesCast: number,
): string {
  if (confirmedTrips >= 15) return "Chief Parakh";
  if (confirmedTrips >= 5) return "Trap Master";
  if (confirmedTrips >= 1) return "Voice Sleuth";
  if (votesCast >= 10) return "Active Judge";
  return "Listener";
}
