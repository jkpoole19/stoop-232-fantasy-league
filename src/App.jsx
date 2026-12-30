import { useEffect, useMemo, useState } from "react";
import Papa from "papaparse";
import {
  Award,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Flame,
  LayoutDashboard,
  Medal,
  Moon,
  Search,
  Target,
  Sun,
  Trophy,
  TrendingDown,
  TrendingUp,
  UserRound,
  Zap,
} from "lucide-react";
import { SHEET_URLS } from "./config";
import "./App.css";
const NAV_ITEMS = [
  { id: "dashboard", label: "League", icon: LayoutDashboard },
  { id: "player", label: "Player", icon: UserRound },
  { id: "seasons", label: "Seasons", icon: CalendarDays },
  { id: "records", label: "Records", icon: Award },
  { id: "matchups", label: "Matchup Search", icon: Search },
];
const MEDAL_ORDER = { gold: 0, silver: 1, bronze: 2 };
const PLAYER_PHOTOS = {
  "jeremy-poole": "/player-photos/jeremy-poole.JPEG",
};

function getPlayerPhoto(player) {
  const names = [player?.displayName, player?.name, player].filter(Boolean);
  const photoKey = names
    .map((name) => String(name).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""))
    .find((name) => PLAYER_PHOTOS[name]);
  return photoKey ? PLAYER_PHOTOS[photoKey] : null;
}

function PlayerPhoto({ player, className, iconSize = 15, iconStrokeWidth = 1.7 }) {
  const photo = getPlayerPhoto(player);
  const [failedPhoto, setFailedPhoto] = useState(null);

  return (
    <span className={className} aria-hidden="true">
      {photo && failedPhoto !== photo
        ? <img src={photo} alt="" onError={() => setFailedPhoto(photo)} />
        : <UserRound size={iconSize} strokeWidth={iconStrokeWidth} />}
    </span>
  );
}

function loadCsv(url) {
  return new Promise((resolve, reject) => {
    Papa.parse(url, {
      download: true,
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.trim(),
      complete: (result) =>
        resolve({ fields: result.meta.fields || [], rows: result.data }),
      error: reject,
    });
  });
}

function numberValue(value) {
  const parsed = Number(String(value ?? "").replace(/,/g, ""));
  return String(value ?? "").trim() && Number.isFinite(parsed) ? parsed : null;
}

function formatScore(value) {
  return value == null
    ? "—"
    : value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function formatFixedScore(value) {
  return value == null
    ? "—"
    : value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function seasonOrder(a, b) {
  const left = numberValue(a);
  const right = numberValue(b);
  if (left != null && right != null) return right - left;
  return String(b).localeCompare(String(a), undefined, { numeric: true });
}

const TEAM_2013 = "Connor & Cal";

function getSeasonTeamName(season, managerName) {
  const name = managerName?.trim();
  if (String(season) === "2013" && (name === "Connor" || name === "Cal")) {
    return TEAM_2013;
  }
  return name;
}

function sortedMatchups(matchups) {
  return [...matchups].sort((a, b) => {
    const seasonDifference = seasonOrder(a.Season, b.Season);
    if (seasonDifference !== 0) return seasonDifference;
    return (numberValue(b.Week) ?? 0) - (numberValue(a.Week) ?? 0);
  });
}

function getManagerStats(matchups, managers) {
  const byName = new Map();
  managers.forEach((manager) => {
    if (manager.Manager) {
      byName.set(manager.Manager, {
        name: manager.Manager,
        displayName: manager["Display Name"] || manager.Manager,
        active: String(manager["Active (TRUE/FALSE)"]).toLowerCase() === "true",
        wins: 0,
        losses: 0,
        ties: 0,
        pointsFor: 0,
        pointsAgainst: 0,
        games: 0,
      });
    }
  });

  matchups.forEach((matchup) => {
    const manager1 = matchup["Manager 1"]?.trim();
    const manager2 = matchup["Manager 2"]?.trim();
    if (!manager1 || !manager2) return;
    [manager1, manager2].forEach((name) => {
      if (!byName.has(name)) {
        byName.set(name, {
          name,
          displayName: name,
          active: true,
          wins: 0,
          losses: 0,
          ties: 0,
          pointsFor: 0,
          pointsAgainst: 0,
          games: 0,
        });
      }
    });

    const score1 = numberValue(matchup["Score 1"]);
    const score2 = numberValue(matchup["Score 2"]);
    const first = byName.get(manager1);
    const second = byName.get(manager2);
    first.games += 1;
    second.games += 1;
    if (score1 != null) first.pointsFor += score1;
    if (score2 != null) second.pointsFor += score2;
    if (score2 != null) first.pointsAgainst += score2;
    if (score1 != null) second.pointsAgainst += score1;
    if (score1 == null || score2 == null) return;
    if (score1 > score2) {
      first.wins += 1;
      second.losses += 1;
    } else if (score2 > score1) {
      second.wins += 1;
      first.losses += 1;
    } else {
      first.ties += 1;
      second.ties += 1;
    }
  });

  return [...byName.values()].sort(
    (a, b) => b.wins - a.wins || b.pointsFor - a.pointsFor || a.name.localeCompare(b.name),
  );
}

function getSeasonRows(matchups, seasons) {
  const seasonNames = new Set([
    ...matchups.map((matchup) => matchup.Season).filter(Boolean),
    ...seasons.map((season) => season.Season).filter(Boolean),
  ]);

  return [...seasonNames].sort(seasonOrder).map((name) => {
    const season = seasons.find((item) => item.Season === name) || {};
    const games = matchups.filter((matchup) => matchup.Season === name);
    return {
      name,
      champion: season.Champion || "—",
      runnerUp: season["Runner-Up"] || "—",
      thirdPlace: season["Third Place"] || "—",
      games: games.length,
      points: games.reduce(
        (total, game) => total + (numberValue(game["Score 1"]) ?? 0) + (numberValue(game["Score 2"]) ?? 0),
        0,
      ),
    };
  });
}

function getRegularSeasonStandings(games, managers, throughWeek = Infinity) {
  const managerInfo = new Map(
    managers.map((manager) => [manager.Manager, manager["Display Name"] || manager.Manager]),
  );
  const standings = new Map();
  const getManager = (name) => {
    if (!standings.has(name)) {
      standings.set(name, {
        name,
        displayName: managerInfo.get(name) || name,
        wins: 0,
        losses: 0,
        ties: 0,
        games: 0,
        pointsFor: 0,
        pointsAgainst: 0,
      });
    }
    return standings.get(name);
  };

  games.forEach((game) => {
    const seasonName = game.Season;
    const manager1 = getSeasonTeamName(seasonName, game["Manager 1"]);
    const manager2 = getSeasonTeamName(seasonName, game["Manager 2"]);
    if (manager1) getManager(manager1);
    if (manager2) getManager(manager2);
    if ((numberValue(game.Week) ?? 0) > throughWeek) return;

    const score1 = numberValue(game["Score 1"]);
    const score2 = numberValue(game["Score 2"]);
    if (!manager1 || !manager2 || score1 == null || score2 == null) return;
    const first = getManager(manager1);
    const second = getManager(manager2);
    first.games += 1;
    second.games += 1;
    first.pointsFor += score1;
    first.pointsAgainst += score2;
    second.pointsFor += score2;
    second.pointsAgainst += score1;
    if (score1 > score2) {
      first.wins += 1;
      second.losses += 1;
    } else if (score2 > score1) {
      second.wins += 1;
      first.losses += 1;
    } else {
      first.ties += 1;
      second.ties += 1;
    }
  });

  return [...standings.values()]
    .map((manager) => ({
      ...manager,
      winPercentage: manager.games ? (manager.wins + manager.ties / 2) / manager.games : 0,
    }))
    .sort((a, b) =>
      b.winPercentage - a.winPercentage ||
      b.pointsFor - a.pointsFor ||
      a.displayName.localeCompare(b.displayName),
    );
}

function getSeasonPlayoffBracket(standings, playoffGames) {
  const playoffWeeks = [...new Set(
    playoffGames
      .map((game) => numberValue(game.Week))
      .filter((week) => week != null),
  )].sort((a, b) => a - b);
  const seededTeams = standings.slice(0, 8).map((manager, index) => ({
    name: manager.name,
    displayName: manager.displayName,
    seed: index + 1,
  }));
  const seed = (number) => seededTeams[number - 1] || null;
  const pairings = [
    { title: "Quarterfinal 1", first: seed(1), second: seed(8) },
    { title: "Quarterfinal 2", first: seed(4), second: seed(5) },
    { title: "Quarterfinal 3", first: seed(2), second: seed(7) },
    { title: "Quarterfinal 4", first: seed(3), second: seed(6) },
  ];

  const resultFor = (first, second, week) => {
    if (!first || !second || week == null) return null;
    const game = playoffGames.find((candidate) => {
      if (numberValue(candidate.Week) !== week) return false;
      const manager1 = getSeasonTeamName(candidate.Season, candidate["Manager 1"]);
      const manager2 = getSeasonTeamName(candidate.Season, candidate["Manager 2"]);
      return (manager1 === first.name && manager2 === second.name) ||
        (manager1 === second.name && manager2 === first.name);
    });
    if (!game) return null;

    const score1 = numberValue(game["Score 1"]);
    const score2 = numberValue(game["Score 2"]);
    if (score1 == null || score2 == null) return { score1, score2, winner: null };
    const winnerName = score1 === score2
      ? null
      : score1 > score2
        ? getSeasonTeamName(game.Season, game["Manager 1"])
        : getSeasonTeamName(game.Season, game["Manager 2"]);
    return {
      score1,
      score2,
      manager1: getSeasonTeamName(game.Season, game["Manager 1"]),
      manager2: getSeasonTeamName(game.Season, game["Manager 2"]),
      winner: [first, second].find((team) => team.name === winnerName) || null,
    };
  };
  const withResult = (pairing, week) => ({
    ...pairing,
    result: resultFor(pairing.first, pairing.second, week),
  });
  const quarterfinals = pairings.map((pairing) => withResult(pairing, playoffWeeks[0]));
  const semifinals = [
    {
      title: "Semifinal 1",
      first: quarterfinals[0].result?.winner || null,
      second: quarterfinals[1].result?.winner || null,
    },
    {
      title: "Semifinal 2",
      first: quarterfinals[2].result?.winner || null,
      second: quarterfinals[3].result?.winner || null,
    },
  ].map((pairing) => withResult(pairing, playoffWeeks[1]));
  const final = withResult({
    title: "Championship",
    first: semifinals[0].result?.winner || null,
    second: semifinals[1].result?.winner || null,
  }, playoffWeeks[2]);

  return { quarterfinals, semifinals, final };
}

function getSeasonProgress(games, managers) {
  const weeks = [...new Set(
    games
      .filter((game) => numberValue(game["Score 1"]) != null && numberValue(game["Score 2"]) != null)
      .map((game) => numberValue(game.Week))
      .filter((week) => week != null),
  )].sort((a, b) => a - b);

  return {
    weeks,
    standingsByWeek: weeks.map((week) => ({
      week,
      standings: getRegularSeasonStandings(games, managers, week),
    })),
  };
}

function isNamedChampion(champion) {
  const normalized = String(champion ?? "").trim().toLowerCase();
  return normalized && !["—", "-", "tbd", "pending", "none", "n/a", "na", "unknown"].includes(normalized);
}

function getChampionSeasonRecord(matchups, seasonName, managerName) {
  if (!seasonName || !managerName) return null;

  const record = { wins: 0, losses: 0, ties: 0, games: 0 };
  matchups.forEach((matchup) => {
    if (matchup.Season !== seasonName) return;
    const manager1 = matchup["Manager 1"]?.trim();
    const manager2 = matchup["Manager 2"]?.trim();
    if (manager1 !== managerName && manager2 !== managerName) return;

    const score1 = numberValue(matchup["Score 1"]);
    const score2 = numberValue(matchup["Score 2"]);
    if (score1 == null || score2 == null) return;
    const championScore = manager1 === managerName ? score1 : score2;
    const opponentScore = manager1 === managerName ? score2 : score1;
    record.games += 1;
    if (championScore > opponentScore) record.wins += 1;
    else if (championScore < opponentScore) record.losses += 1;
    else record.ties += 1;
  });

  return record.games ? record : null;
}

function getManagerSeasonWinRates(matchups, managerName, seasonRows) {
  const seasons = new Map();
  const completedSeasons = new Map(seasonRows.map((season) => [season.name, isNamedChampion(season.champion)]));

  matchups.forEach((matchup) => {
    const manager1 = matchup["Manager 1"]?.trim();
    const manager2 = matchup["Manager 2"]?.trim();
    if (manager1 !== managerName && manager2 !== managerName) return;

    if (!matchup.Season) return;
    const season = seasons.get(matchup.Season) || { season: matchup.Season, wins: 0, losses: 0, ties: 0, madePlayoffs: false };
    if (String(matchup["Game Type"]).trim().toUpperCase() === "P") season.madePlayoffs = true;
    const score1 = numberValue(matchup["Score 1"]);
    const score2 = numberValue(matchup["Score 2"]);
    if (score1 == null || score2 == null) {
      seasons.set(matchup.Season, season);
      return;
    }
    const managerScore = manager1 === managerName ? score1 : score2;
    const opponentScore = manager1 === managerName ? score2 : score1;
    if (managerScore > opponentScore) season.wins += 1;
    else if (managerScore < opponentScore) season.losses += 1;
    else season.ties += 1;
    seasons.set(matchup.Season, season);
  });

  return [...seasons.values()]
    .sort((a, b) => seasonOrder(b.season, a.season))
    .map((season) => {
      const games = season.wins + season.losses + season.ties;
      const completed = completedSeasons.get(season.season) || false;
      return {
        ...season,
        completed,
        winPercentage: games ? (season.wins / games) * 100 : 0,
        barStatus: !completed ? "incomplete" : season.madePlayoffs ? "playoffs" : "missed-playoffs",
      };
    });
}

function getManagerOpponentRecords(matchups, managerName, managerStats) {
  const opponents = new Map();

  matchups.forEach((matchup) => {
    const manager1 = matchup["Manager 1"]?.trim();
    const manager2 = matchup["Manager 2"]?.trim();
    if (manager1 !== managerName && manager2 !== managerName) return;

    const opponentName = manager1 === managerName ? manager2 : manager1;
    if (!opponentName || opponentName === managerName) return;
    const opponent = opponents.get(opponentName) || { name: opponentName, matchups: 0, wins: 0, losses: 0, ties: 0 };
    opponent.matchups += 1;
    opponents.set(opponentName, opponent);

    const score1 = numberValue(matchup["Score 1"]);
    const score2 = numberValue(matchup["Score 2"]);
    if (score1 == null || score2 == null) return;
    const managerScore = manager1 === managerName ? score1 : score2;
    const opponentScore = manager1 === managerName ? score2 : score1;
    if (managerScore > opponentScore) opponent.wins += 1;
    else if (managerScore < opponentScore) opponent.losses += 1;
    else opponent.ties += 1;
    opponents.set(opponentName, opponent);
  });

  return [...opponents.values()]
    .map((opponent) => {
      const games = opponent.wins + opponent.losses + opponent.ties;
      const manager = managerStats.find((item) => item.name === opponent.name);
      return {
        ...opponent,
        displayName: manager?.displayName || opponent.name,
        winPercentage: games ? (opponent.wins / games) * 100 : 0,
      };
    })
    .sort((a, b) => b.winPercentage - a.winPercentage || b.wins - a.wins || a.displayName.localeCompare(b.displayName));
}

function getStreakRecords(scoredMatchups) {
  const managerStates = new Map();
  const chronologicalGames = [...scoredMatchups].sort((a, b) =>
    seasonOrder(b.season, a.season) ||
    (numberValue(a.week) ?? 0) - (numberValue(b.week) ?? 0) ||
    a.index - b.index,
  );

  chronologicalGames.forEach((game) => {
    const firstWon = game.score1 > game.score2;
    const tied = game.score1 === game.score2;
    [
      { name: game.manager1, result: tied ? "tie" : firstWon ? "win" : "loss" },
      { name: game.manager2, result: tied ? "tie" : firstWon ? "loss" : "win" },
    ].forEach(({ name, result }) => {
      const state = managerStates.get(name) || {
        currentResult: null,
        currentLength: 0,
        startSeason: null,
        longestWin: null,
        longestLoss: null,
      };

      if (result === "tie") {
        state.currentResult = null;
        state.currentLength = 0;
        state.startSeason = null;
      } else if (state.currentResult === result) {
        state.currentLength += 1;
      } else {
        state.currentResult = result;
        state.currentLength = 1;
        state.startSeason = game.season;
      }

      if (result === "win" && (!state.longestWin || state.currentLength > state.longestWin.length)) {
        state.longestWin = { manager: name, length: state.currentLength, startSeason: state.startSeason, endSeason: game.season };
      }
      if (result === "loss" && (!state.longestLoss || state.currentLength > state.longestLoss.length)) {
        state.longestLoss = { manager: name, length: state.currentLength, startSeason: state.startSeason, endSeason: game.season };
      }
      managerStates.set(name, state);
    });
  });

  const streaks = [...managerStates.values()];
  return {
    longestWinningStreak: streaks.map((state) => state.longestWin).filter(Boolean).sort((a, b) => b.length - a.length)[0] || null,
    longestLosingStreak: streaks.map((state) => state.longestLoss).filter(Boolean).sort((a, b) => b.length - a.length)[0] || null,
  };
}

function getRecords(matchups, managerStats, seasonRows) {
  const displayNames = new Map(managerStats.map((manager) => [manager.name, manager.displayName]));
  const scoredMatchups = matchups.map((matchup, index) => {
    const score1 = numberValue(matchup["Score 1"]);
    const score2 = numberValue(matchup["Score 2"]);
    if (score1 == null || score2 == null) return null;
    const manager1 = matchup["Manager 1"]?.trim();
    const manager2 = matchup["Manager 2"]?.trim();
    const winner = score1 > score2 ? manager1 : score2 > score1 ? manager2 : null;
    return {
      index,
      season: matchup.Season,
      week: matchup.Week,
      score1,
      score2,
      manager1,
      manager2,
      displayName1: displayNames.get(manager1) || manager1,
      displayName2: displayNames.get(manager2) || manager2,
      margin: Math.abs(score1 - score2),
      winner,
      winnerDisplayName: winner ? displayNames.get(winner) || winner : null,
    };
  }).filter(Boolean);
  const scoreEntries = scoredMatchups.flatMap((game) => [
    { ...game, id: `${game.index}-1`, score: game.score1, manager: game.manager1, displayName: game.displayName1 },
    { ...game, id: `${game.index}-2`, score: game.score2, manager: game.manager2, displayName: game.displayName2 },
  ]);
  const highestScores = [...scoreEntries].sort((a, b) => b.score - a.score || a.index - b.index).slice(0, 5);
  const lowestScores = [...scoreEntries].sort((a, b) => a.score - b.score || a.index - b.index).slice(0, 5);
  const closestMatchups = [...scoredMatchups].sort((a, b) => a.margin - b.margin || a.index - b.index).slice(0, 5);
  const highestScore = highestScores[0] || null;
  const lowestScore = [...scoreEntries].sort((a, b) => a.score - b.score || a.index - b.index)[0] || null;
  const widestMargin = [...scoredMatchups].sort((a, b) => b.margin - a.margin || a.index - b.index)[0] || null;
  const smallestMarginVictory = [...scoredMatchups]
    .filter((game) => game.margin > 0)
    .sort((a, b) => a.margin - b.margin || a.index - b.index)[0] || null;
  const seasonManagerStats = new Map();
  const seasonPointTotals = new Map();
  scoredMatchups.forEach((game) => {
    if (!game.season) return;
    const seasonTotals = seasonPointTotals.get(game.season) || { points: 0, matchups: 0 };
    seasonTotals.points += game.score1 + game.score2;
    seasonTotals.matchups += 1;
    seasonPointTotals.set(game.season, seasonTotals);
    [
      { manager: game.manager1, score: game.score1, result: game.score1 > game.score2 ? "wins" : game.score1 < game.score2 ? "losses" : "ties" },
      { manager: game.manager2, score: game.score2, result: game.score2 > game.score1 ? "wins" : game.score2 < game.score1 ? "losses" : "ties" },
    ].forEach(({ manager, score, result }) => {
      if (!manager) return;
      const key = JSON.stringify([game.season, manager]);
      const stats = seasonManagerStats.get(key) || { manager, season: game.season, games: 0, points: 0, wins: 0, losses: 0, ties: 0 };
      stats.games += 1;
      stats.points += score;
      stats[result] += 1;
      seasonManagerStats.set(key, stats);
    });
  });
  const seasonRecords = [...seasonManagerStats.values()].map((stats) => ({
    ...stats,
    averageScore: stats.points / stats.games,
    leagueAverage: seasonPointTotals.get(stats.season).points / (seasonPointTotals.get(stats.season).matchups * 2),
    displayName: displayNames.get(stats.manager) || stats.manager,
  })).map((stats) => ({
    ...stats,
    difference: stats.averageScore - stats.leagueAverage,
  })).sort((a, b) =>
    b.difference - a.difference || b.averageScore - a.averageScore ||
    a.displayName.localeCompare(b.displayName) || seasonOrder(a.season, b.season),
  );
  const highestSeasonAverage = [...seasonRecords].sort((a, b) => b.averageScore - a.averageScore || a.manager.localeCompare(b.manager))[0] || null;
  const lowestSeasonAverage = [...seasonRecords].sort((a, b) => a.averageScore - b.averageScore || a.manager.localeCompare(b.manager))[0] || null;
  const mostSeasonWins = [...seasonRecords].sort((a, b) => b.wins - a.wins || a.manager.localeCompare(b.manager))[0] || null;
  const streakRecords = getStreakRecords(scoredMatchups);
  const titles = new Map();
  seasonRows.forEach((season) => {
    if (!isNamedChampion(season.champion)) return;
    const champion = managerStats.find((manager) =>
      [manager.name, manager.displayName].some((name) => name.toLowerCase() === season.champion.toLowerCase()),
    );
    const name = champion?.name || season.champion;
    const current = titles.get(name) || { name: champion?.name || season.champion, count: 0 };
    current.count += 1;
    titles.set(name, current);
  });
  const titleLeaders = [...titles.values()];
  const maxTitleCount = Math.max(0, ...titleLeaders.map((leader) => leader.count));
  const mostTitles = maxTitleCount
    ? { count: maxTitleCount, players: titleLeaders.filter((leader) => leader.count === maxTitleCount).map((leader) => leader.name) }
    : null;

  const topScorer = [...managerStats].sort(
    (a, b) => b.pointsFor - a.pointsFor || b.wins - a.wins,
  )[0] || null;

  return {
    seasonRecords,
    highestScore,
    lowestScore,
    widestMargin,
    smallestMarginVictory,
    highestSeasonAverage,
    lowestSeasonAverage,
    mostSeasonWins,
    highestScores,
    lowestScores,
    closestMatchups,
    ...streakRecords,
    mostTitles,
    topManager: managerStats[0] || null,
    topScorer,
  };
}

function PageHeading({ eyebrow, title, description, action }) {
  return (
    <header className="page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {action}
    </header>
  );
}

function StatCard({ label, value, detail, icon: Icon, tone = "orange" }) {
  return (
    <article className={`stat-card tone-${tone}`}>
      <div className="stat-card-top">
        <span>{label}</span>
        <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
      </div>
      <strong>{value}</strong>
      <p>{detail}</p>
    </article>
  );
}

function Dashboard({ matchups, managerStats, seasonRows, onNavigate }) {
  const reigningSeason = seasonRows.find((season) => isNamedChampion(season.champion));
  const reigningChampion = reigningSeason
    ? managerStats.find((manager) =>
      [manager.name, manager.displayName].some((name) => name.toLowerCase() === reigningSeason.champion.toLowerCase()),
    )
    : null;
  const championName = reigningChampion?.displayName || reigningSeason?.champion;
  const championRecord = getChampionSeasonRecord(matchups, reigningSeason?.name, reigningChampion?.name || reigningSeason?.champion);
  const latestGames = sortedMatchups(matchups).slice(0, 5);
  const totalPoints = matchups.reduce(
    (total, game) => total + (numberValue(game["Score 1"]) ?? 0) + (numberValue(game["Score 2"]) ?? 0),
    0,
  );
  const seasonRange = seasonRows.length
    ? `${seasonRows[seasonRows.length - 1].name}–${seasonRows[0].name}`
    : "No seasons recorded";

  return (
    <div className="page-content dashboard-page">
      <PageHeading
        eyebrow="League archive"
        title="League"
        description="Every season, rivalry, and result in one place."
        action={<button className="primary-action" onClick={() => onNavigate("matchups")}><Search size={16} aria-hidden="true" /> Search matchups</button>}
      />
      <section className="stats-grid" aria-label="League summary">
        <StatCard label="Matchups played" value={matchups.length.toLocaleString()} detail="All recorded games" icon={Trophy} tone="orange" />
        <StatCard label="League managers" value={managerStats.length.toLocaleString()} detail="All-time" icon={UserRound} tone="green" />
        <StatCard label="Seasons tracked" value={seasonRows.length.toLocaleString()} detail={seasonRange} icon={CalendarDays} tone="blue" />
        <StatCard label="Points scored" value={Math.round(totalPoints).toLocaleString()} detail="All-Time Total" icon={Award} tone="gold" />
      </section>

      <div className="dashboard-grid">
        <section className="panel recent-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">From the archive</p><h2>Latest matchups</h2></div>
            <button className="text-action" onClick={() => onNavigate("matchups")}>View all <ChevronRight size={16} aria-hidden="true" /></button>
          </div>
          {latestGames.length ? (
            <div className="recent-list">
              {latestGames.map((game, index) => {
                const score1 = numberValue(game["Score 1"]);
                const score2 = numberValue(game["Score 2"]);
                return (
                  <div className="recent-game" key={`${game.Season}-${game.Week}-${game["Manager 1"]}-${index}`}>
                    <div className="recent-game-meta">{game.Season}<span>Week {game.Week || "—"}</span></div>
                    <div className="recent-game-score">
                      <span className={score1 > score2 ? "winner" : ""}>{game["Manager 1"] || "—"}</span>
                      <strong>{formatScore(score1)} <i>–</i> {formatScore(score2)}</strong>
                      <span className={score2 > score1 ? "winner" : ""}>{game["Manager 2"] || "—"}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : <p className="empty-state">No matchups have been recorded yet.</p>}
        </section>

        <section className="panel champion-panel">
          <div className="reigning-champion-top">
            <p className="eyebrow">Reigning champion</p>
            <PlayerPhoto player={championName} className="reigning-photo-placeholder" iconSize={25} iconStrokeWidth={1.6} />
          </div>
          <p className="champion-season-label">{reigningSeason ? `${reigningSeason.name} season` : "League archive"}</p>
          <h2>{championName || "Champion not recorded"}</h2>
          <div className="champion-final-record">
            <span>Final record</span>
            <strong>{championRecord ? `${championRecord.wins}-${championRecord.losses}-${championRecord.ties}` : "Unavailable"}</strong>
          </div>
          <p className="champion-copy">
            {championRecord
              ? "Season record from the completed matchup results."
              : reigningSeason
                ? `No matchup results are recorded for the ${reigningSeason.name} season.`
                : "A completed season champion has not been recorded yet."}
          </p>
          <button className="text-action" onClick={() => onNavigate("seasons")}>Explore seasons <ChevronRight size={16} aria-hidden="true" /></button>
        </section>
      </div>

      <section className="panel leaders-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">All-time standings</p><h2>Win leaders</h2></div>
          <button className="text-action" onClick={() => onNavigate("player")}>Full player table <ChevronRight size={16} aria-hidden="true" /></button>
        </div>
        <div className="leader-list">
          {managerStats.slice(0, 5).map((manager, index) => (
            <div className="leader-row" key={manager.name}>
              <span className={`leader-rank ${index === 0 ? "first" : ""}`}>{String(index + 1).padStart(2, "0")}</span>
              <div className="leader-manager">
                <PlayerPhoto player={manager} className="manager-photo-placeholder" />
                <div className="leader-name"><strong>{manager.displayName}</strong><span>{manager.games} games</span></div>
              </div>
              <div className="leader-record">{manager.wins}<span>W</span> {manager.losses}<span>L</span>{manager.ties > 0 && <> {manager.ties}<span>T</span></>}</div>
              <div className="leader-bar"><span style={{ width: `${managerStats[0]?.wins ? (manager.wins / managerStats[0].wins) * 100 : 0}%` }} /></div>
            </div>
          ))}
          {!managerStats.length && <p className="empty-state">Manager standings will appear when data is available.</p>}
        </div>
      </section>
    </div>
  );
}

function ManagerDetails({ manager, seasonWinRates, opponentRecords }) {
  const [sortState, setSortState] = useState({ key: "winPercentage", direction: "desc" });
  const columns = [
    { key: "opponent", label: "Opponent" },
    { key: "matchups", label: "Total Matchups" },
    { key: "record", label: "Record (W-L-T)" },
    { key: "winPercentage", label: "Win %" },
  ];
  const sortedOpponents = [...opponentRecords].sort((a, b) => {
    let comparison = 0;
    if (sortState.key === "opponent") comparison = a.displayName.localeCompare(b.displayName);
    else if (sortState.key === "matchups") comparison = a.matchups - b.matchups;
    else if (sortState.key === "record") comparison = a.wins - b.wins || a.losses - b.losses || a.ties - b.ties;
    else comparison = a.winPercentage - b.winPercentage;
    return comparison * (sortState.direction === "asc" ? 1 : -1);
  });
  const changeSort = (key) => {
    setSortState((current) => ({
      key,
      direction: current.key === key && current.direction === "asc" ? "desc" : "asc",
    }));
  };

  return (
    <div className="manager-details">
      <section className="panel manager-detail-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">Season performance</p><h2>Win percentage by year</h2></div>
          <div className="season-chart-header-meta">
            <div className="season-chart-legend" aria-label="Bar color legend">
              <span><i className="season-legend-swatch status-incomplete" />In progress</span>
              <span><i className="season-legend-swatch status-missed-playoffs" />Missed playoffs</span>
              <span><i className="season-legend-swatch status-playoffs" />Made playoffs</span>
            </div>
            <span className="detail-count">{seasonWinRates.length} seasons</span>
          </div>
        </div>
        {seasonWinRates.length ? (
          <div className="season-chart-scroll">
            <div className="season-chart" role="img" aria-label={`Win percentage by year for ${manager.displayName}`}>
              {seasonWinRates.map((season) => (
                <div className="season-chart-column" key={season.season} title={`${season.season}: ${season.wins}-${season.losses}-${season.ties}, ${season.winPercentage.toFixed(1)}%, ${season.barStatus === "incomplete" ? "in progress" : season.barStatus === "playoffs" ? "made playoffs" : "missed playoffs"}`}>
                  <span className="season-chart-record">{season.wins}-{season.losses}-{season.ties}</span>
                  <span className="season-chart-value">{season.winPercentage.toFixed(0)}%</span>
                  <div className="season-chart-track"><span className={`season-chart-bar status-${season.barStatus}`} style={{ height: `${Math.max(season.winPercentage, 2)}%` }} /></div>
                  <span className="season-chart-year">{season.season}</span>
                </div>
              ))}
            </div>
          </div>
        ) : <p className="empty-state">No scored matchups are available for this manager.</p>}
      </section>

      <section className="panel manager-detail-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">Head-to-head</p><h2>Record vs each opponent</h2></div>
          <span className="detail-count">{opponentRecords.length} opponents</span>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {columns.map(({ key, label }) => {
                  const active = sortState.key === key;
                  const SortIcon = sortState.direction === "asc" ? ArrowUp : ArrowDown;
                  return (
                    <th key={key} aria-sort={active ? (sortState.direction === "asc" ? "ascending" : "descending") : "none"}>
                      <button className="sort-header-button" onClick={() => changeSort(key)}>
                        {label}{active && <SortIcon size={13} aria-hidden="true" />}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {sortedOpponents.map((opponent) => (
                <tr key={opponent.name}>
                  <td><strong>{opponent.displayName}</strong></td>
                  <td>{opponent.matchups}</td>
                  <td>{opponent.wins}-{opponent.losses}-{opponent.ties}</td>
                  <td>{opponent.winPercentage.toFixed(0)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!opponentRecords.length && <p className="empty-state">No opponent records are available.</p>}
        </div>
      </section>
    </div>
  );
}

function PlayerPage({ managerStats, seasonRows, matchups }) {
  const [query, setQuery] = useState("");
  const [selectedManagerName, setSelectedManagerName] = useState(null);
  const [sortState, setSortState] = useState({ key: "rank", direction: "asc" });
  const filtered = managerStats.filter((manager) => `${manager.displayName} ${manager.name}`.toLowerCase().includes(query.toLowerCase()));
  const selectedManager = managerStats.find((manager) => manager.name === selectedManagerName);
  const championshipCounts = new Map(managerStats.map((manager) => [manager.name, 0]));
  const medalsByManager = new Map(managerStats.map((manager) => [manager.name, []]));
  seasonRows.forEach((season) => {
    [
      { managerName: season.champion, place: "gold" },
      { managerName: season.runnerUp, place: "silver" },
      { managerName: season.thirdPlace, place: "bronze" },
    ].forEach(({ managerName, place }) => {
      const normalizedName = String(managerName ?? "").trim().toLowerCase();
      if (!normalizedName || normalizedName === "—" || normalizedName === "tbd") return;
      const manager = managerStats.find((entry) =>
        [entry.name, entry.displayName].some((name) => name.toLowerCase() === normalizedName),
      );
      if (!manager) return;
      medalsByManager.get(manager.name).push({ season: season.name, place });
      if (place === "gold") championshipCounts.set(manager.name, championshipCounts.get(manager.name) + 1);
    });
  });
  const columns = [
    { key: "rank", label: "Rank" },
    { key: "manager", label: "Manager" },
    { key: "record", label: "Record" },
    { key: "winPercentage", label: "Win %" },
    { key: "pointsFor", label: "Points for" },
    { key: "pointsAgainst", label: "Points against" },
    { key: "championships", label: "Titles" },
    { key: "medals", label: "Medals Won" },
  ];
  const sortedManagers = [...filtered].sort((a, b) => {
    const direction = sortState.direction === "asc" ? 1 : -1;
    let comparison = 0;
    if (sortState.key === "rank") comparison = managerStats.indexOf(a) - managerStats.indexOf(b);
    else if (sortState.key === "manager") comparison = a.displayName.localeCompare(b.displayName);
    else if (sortState.key === "record") comparison = a.wins - b.wins || a.losses - b.losses || a.ties - b.ties;
    else if (sortState.key === "winPercentage") {
      const aGames = a.wins + a.losses + a.ties;
      const bGames = b.wins + b.losses + b.ties;
      comparison = (aGames ? a.wins / aGames : 0) - (bGames ? b.wins / bGames : 0);
    } else if (sortState.key === "pointsFor") comparison = a.pointsFor - b.pointsFor;
    else if (sortState.key === "pointsAgainst") comparison = a.pointsAgainst - b.pointsAgainst;
    else if (sortState.key === "championships") comparison = (championshipCounts.get(a.name) || 0) - (championshipCounts.get(b.name) || 0);
    else comparison = (medalsByManager.get(a.name)?.length || 0) - (medalsByManager.get(b.name)?.length || 0);
    return comparison * direction || a.displayName.localeCompare(b.displayName);
  });
  const visibleManagers = selectedManager ? [selectedManager] : sortedManagers;
  const changeSort = (key) => {
    setSortState((current) => ({
      key,
      direction: current.key === key && current.direction === "asc" ? "desc" : "asc",
    }));
  };

  return (
    <div className="page-content">
      <PageHeading eyebrow="League directory" title="Player standings" description="Manager profiles ranked by all-time wins." />
      <section className="panel data-panel">
        <div className="table-toolbar">
          <span>{selectedManager ? "1 manager selected" : `${filtered.length} managers`}</span>
          {!selectedManager && <p className="standings-hint">Select a player to see additional detail.</p>}
          {selectedManager ? (
            <button className="text-action" onClick={() => setSelectedManagerName(null)}><ChevronLeft size={16} aria-hidden="true" /> All managers</button>
          ) : (
            <label className="search-field"><Search size={16} aria-hidden="true" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a manager" aria-label="Find a manager" /></label>
          )}
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr>{columns.map(({ key, label }) => {
              const active = sortState.key === key;
              const SortIcon = sortState.direction === "asc" ? ArrowUp : ArrowDown;
              return (
                <th key={key} aria-sort={active ? (sortState.direction === "asc" ? "ascending" : "descending") : "none"}>
                  <button className="sort-header-button" onClick={() => changeSort(key)}>
                    {label}{active && <SortIcon size={13} aria-hidden="true" />}
                  </button>
                </th>
              );
            })}</tr></thead>
            <tbody>
              {visibleManagers.map((manager) => {
                const decidedGames = manager.wins + manager.losses + manager.ties;
                const winRate = decidedGames ? (manager.wins / decidedGames) * 100 : 0;
                return (
                  <tr
                    className={`manager-row ${selectedManagerName === manager.name ? "manager-row-selected" : ""}`}
                    key={manager.name}
                    tabIndex={0}
                    aria-selected={selectedManagerName === manager.name}
                    onClick={() => setSelectedManagerName(manager.name)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedManagerName(manager.name);
                      }
                    }}
                  >
                    <td className="rank-cell">{String(managerStats.indexOf(manager) + 1).padStart(2, "0")}</td>
                    <td>
                      <div className="player-identity">
                        <PlayerPhoto player={manager} className="manager-photo-placeholder" />
                        <div className="player-details">
                          <strong>{manager.displayName}</strong>
                          <span className={`status-pill ${manager.active ? "active" : "inactive"}`}>{manager.active ? "Active" : "Inactive"}</span>
                        </div>
                      </div>
                    </td>
                    <td>{manager.wins}-{manager.losses}{manager.ties ? `-${manager.ties}` : ""}</td>
                    <td>{winRate.toFixed(1)}%</td><td>{Math.round(manager.pointsFor).toLocaleString()}</td><td>{Math.round(manager.pointsAgainst).toLocaleString()}</td>
                    <td>{championshipCounts.get(manager.name) || 0}</td>
                    <td className="medals-cell">
                      <div className="medal-list">
                        {[...(medalsByManager.get(manager.name) || [])]
                          .sort((a, b) => MEDAL_ORDER[a.place] - MEDAL_ORDER[b.place] || seasonOrder(a.season, b.season))
                          .map(({ season, place }) => (
                          <span className={`medal-token medal-${place}`} key={`${season}-${place}`} role="img" aria-label={`${place} medal, ${season}`} title={`${season} - ${place[0].toUpperCase()}${place.slice(1)}`}>
                            <Medal size={16} strokeWidth={2} aria-hidden="true" />
                          </span>
                        ))}
                        {!medalsByManager.get(manager.name)?.length && <span className="medals-empty">—</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!filtered.length && <p className="empty-state">No managers match that search.</p>}
        </div>
      </section>
      {selectedManager && (
        <ManagerDetails
          manager={selectedManager}
          seasonWinRates={getManagerSeasonWinRates(matchups, selectedManager.name, seasonRows)}
          opponentRecords={getManagerOpponentRecords(matchups, selectedManager.name, managerStats)}
        />
      )}
    </div>
  );
}

function SeasonProgressChart({ progress, finalStandings }) {
  const [selectedManager, setSelectedManager] = useState(null);
  const avatarPlaceholder = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Ccircle cx='20' cy='20' r='19' fill='%23f0f1ec' stroke='%23bdc5be'/%3E%3Ccircle cx='20' cy='15' r='6' fill='%237d8980'/%3E%3Cpath d='M8 34c1.8-7 5.8-10 12-10s10.2 3 12 10' fill='%237d8980'/%3E%3C/svg%3E";
  const chartHeight = 280;
  const padding = { top: 18, right: 20, bottom: 34, left: 42 };
  const chartWidth = Math.max(560, 120 + Math.max(0, progress.weeks.length - 1) * 76);
  const plotWidth = chartWidth - padding.left - padding.right;
  const plotHeight = chartHeight - padding.top - padding.bottom;
  const managerCount = Math.max(1, finalStandings.length);
  const xForWeek = (index) => padding.left + (progress.weeks.length === 1 ? plotWidth / 2 : (index / (progress.weeks.length - 1)) * plotWidth);
  const yForRank = (rank) => padding.top + (managerCount === 1 ? plotHeight / 2 : ((rank - 1) / (managerCount - 1)) * plotHeight);
  const plottedManagers = selectedManager
    ? [...finalStandings.filter((manager) => manager.name !== selectedManager), ...finalStandings.filter((manager) => manager.name === selectedManager)]
    : finalStandings;

  return (
    <>
      {finalStandings.length > 0 && (
        <div className="season-chart-legend" aria-label="Manager legend">
          {finalStandings.map((manager) => (
            <button
              key={manager.name}
              className={`season-chart-legend-item ${selectedManager === manager.name ? "selected" : ""}`}
              type="button"
              aria-pressed={selectedManager === manager.name}
              onClick={() => setSelectedManager((current) => current === manager.name ? null : manager.name)}
            >
              <i className="season-line-swatch" aria-hidden="true" />
              <span>{manager.name}</span>
            </button>
          ))}
        </div>
      )}
      {progress.weeks.length ? (
        <div className="season-line-chart-scroll">
          <svg className="season-line-chart" width={chartWidth} height={chartHeight} viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label="Cumulative regular-season standings by week, with first place at the top">
            {Array.from({ length: managerCount }, (_, index) => {
              const y = yForRank(index + 1);
              return (
                <g key={`rank-${index + 1}`}>
                  <line x1={padding.left} x2={chartWidth - padding.right} y1={y} y2={y} className="season-chart-gridline" />
                  <text x={padding.left - 10} y={y + 3} textAnchor="end" className="season-chart-axis-label">{index + 1}</text>
                </g>
              );
            })}
            {progress.weeks.map((week, weekIndex) => (
              <text key={week} x={xForWeek(weekIndex)} y={chartHeight - 9} textAnchor="middle" className="season-chart-axis-label">{week}</text>
            ))}
            {plottedManagers.map((manager) => {
              const points = progress.standingsByWeek.map(({ standings }, weekIndex) => {
                const rank = standings.findIndex((entry) => entry.name === manager.name) + 1;
                return [xForWeek(weekIndex), yForRank(rank)];
              });
              const endpoint = points[points.length - 1];
              const isSelected = selectedManager === manager.name;
              return (
                <g key={manager.name}>
                  <polyline
                    points={points.map((point) => point.join(",")).join(" ")}
                    fill="none"
                    stroke={isSelected ? "#278c82" : "#9aa29d"}
                    strokeWidth={isSelected ? "3" : "1.8"}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {endpoint && (
                    <image
                      href={getPlayerPhoto(manager) || avatarPlaceholder}
                      x={endpoint[0] - 10}
                      y={endpoint[1] - 10}
                      width="20"
                      height="20"
                      clipPath="circle(10px at center)"
                      aria-label={`${manager.displayName} photo`}
                    />
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      ) : <p className="empty-state">Weekly standings will appear when completed regular-season matchups are available.</p>}
    </>
  );
}

function BracketMatch({ title, first, second, result }) {
  const scoreFor = (team) => {
    if (!team || !result) return null;
    return team.name === result.manager1 ? result.score1 : result.score2;
  };
  const renderTeam = (team) => team
    ? `${team.seed ? `#${team.seed} ` : ""}${team.displayName}`
    : "TBD";

  return (
    <div className="bracket-match">
      <span>{title}</span>
      {[first, second].map((team, index) => (
        <strong key={team?.name || `tbd-${index}`} className={team && result?.winner?.name === team.name ? "bracket-winner" : ""}>
          <span>{renderTeam(team)}</span>
          {scoreFor(team) != null && <span>{formatScore(scoreFor(team))}</span>}
        </strong>
      ))}
    </div>
  );
}

function SeasonBracket({ bracket }) {
  return (
    <section className="panel season-detail-panel bracket-panel">
      <div className="panel-heading season-detail-heading"><div><p className="eyebrow">Postseason</p><h2>Eight-team bracket</h2></div><span className="bracket-status">Seeds &amp; results</span></div>
      <p className="bracket-note">Seeds use final regular-season win percentage, with points for as the tiebreaker. Teams advance only when a completed playoff game matches the seeded matchup.</p>
      <div className="bracket-section">
        <h3>Championship bracket</h3>
        <div className="bracket-rounds championship-rounds">
          <div className="bracket-round">
            <h4>Quarterfinals</h4>
            {bracket.quarterfinals.map((match) => <BracketMatch key={match.title} {...match} />)}
          </div>
          <div className="bracket-round">
            <h4>Semifinals</h4>
            {bracket.semifinals.map((match) => <BracketMatch key={match.title} {...match} />)}
          </div>
          <div className="bracket-round">
            <h4>Final</h4>
            <BracketMatch {...bracket.final} />
          </div>
        </div>
      </div>
    </section>
  );
}

function SeasonsPage({ seasonRows, matchups, managers }) {
  const [selectedSeason, setSelectedSeason] = useState(null);
  const selectedGames = selectedSeason
    ? matchups.filter((game) => game.Season === selectedSeason && String(game["Game Type"]).trim().toUpperCase() === "R")
    : [];
  const playoffGames = selectedSeason
    ? matchups.filter((game) => game.Season === selectedSeason && String(game["Game Type"]).trim().toUpperCase() === "P")
    : [];
  const seasonStandings = selectedSeason ? getRegularSeasonStandings(selectedGames, managers) : [];
  const seasonBracket = getSeasonPlayoffBracket(seasonStandings, playoffGames);
  const seasonProgress = selectedSeason ? getSeasonProgress(selectedGames, managers) : { weeks: [], standingsByWeek: [] };
  const championshipCount = seasonRows.filter((season) => season.champion !== "—" && season.champion !== "TBD").length;

  return (
    <div className="page-content">
      <PageHeading eyebrow="Season archive" title={selectedSeason ? `${selectedSeason} season` : "Every year has a story."} description={selectedSeason ? "Regular-season standings and week-by-week position." : "Champions, finalists, and the games that shaped each season."} />
      <section className="season-summary-strip">
        <div><span>Seasons tracked</span><strong>{seasonRows.length}</strong></div>
        <div><span>Champions recorded</span><strong>{championshipCount}</strong></div>
        <div><span>Games archived</span><strong>{seasonRows.reduce((total, season) => total + season.games, 0).toLocaleString()}</strong></div>
      </section>
      {selectedSeason && <button className="text-action season-back-action" type="button" onClick={() => setSelectedSeason(null)}><ChevronLeft size={15} aria-hidden="true" />All seasons</button>}
      <section className="panel data-panel">
        <div className="panel-heading table-title"><div><p className="eyebrow">By year</p><h2>Season results</h2></div></div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Season</th><th>Champion</th><th>Runner-up</th><th>Matchups</th><th>Points scored</th></tr></thead>
            <tbody>
              {seasonRows.filter((season) => !selectedSeason || season.name === selectedSeason).map((season) => (
                <tr key={season.name}><td className="season-year"><button className="season-row-select" type="button" onClick={() => setSelectedSeason(season.name)} aria-label={`View ${season.name} season details`}>{season.name}</button></td><td><strong>{season.champion === "TBD" ? "Pending" : season.champion}</strong></td><td>{season.runnerUp === "TBD" ? "Pending" : season.runnerUp}</td><td>{season.games}</td><td>{Math.round(season.points).toLocaleString()}</td></tr>
              ))}
            </tbody>
          </table>
          {!seasonRows.length && <p className="empty-state">Season results will appear when data is available.</p>}
        </div>
      </section>
      {selectedSeason && (
        <div className="season-detail-grid">
          <section className="panel season-detail-panel">
            <div className="panel-heading season-detail-heading"><div><p className="eyebrow">Regular season</p><h2>Standings</h2></div></div>
            <div className="table-scroll">
              <table>
                <thead><tr><th>Rank</th><th>Manager</th><th>Record</th><th>Points for</th><th>Points against</th></tr></thead>
                <tbody>{seasonStandings.map((manager, index) => <tr key={manager.name}><td className="rank-cell">{index + 1}</td><td><strong>{manager.displayName}</strong></td><td>{manager.wins}-{manager.losses}-{manager.ties}</td><td>{formatScore(manager.pointsFor)}</td><td>{formatScore(manager.pointsAgainst)}</td></tr>)}</tbody>
              </table>
              {!seasonStandings.length && <p className="empty-state">Regular-season standings will appear when matchup data is available.</p>}
            </div>
          </section>
          <section className="panel season-detail-panel">
            <div className="panel-heading season-detail-heading"><div><p className="eyebrow">Cumulative rankings</p><h2>Position by week</h2></div><span className="detail-count">1st place at top</span></div>
            <p className="season-chart-instruction">Select a manager pill to highlight their line.</p>
            <SeasonProgressChart key={selectedSeason} progress={seasonProgress} finalStandings={seasonStandings} />
          </section>
          <SeasonBracket bracket={seasonBracket} />
        </div>
      )}
    </div>
  );
}

function RecordCard({ label, value, detail, icon: Icon }) {
  return <article className="record-card"><div className="record-icon"><Icon size={18} aria-hidden="true" /></div><p className="eyebrow">{label}</p><strong className="record-value">{value}</strong><span className="record-detail">{detail}</span></article>;
}

function TopFiveTable({ title, headers, rows, renderCells, emptyMessage }) {
  return (
    <section className="panel top-five-panel">
      <div className="panel-heading"><h2>{title}</h2></div>
      {rows.length ? (
        <div className="table-scroll">
          <table>
            <thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead>
            <tbody>{rows.map((row) => <tr key={row.id ?? row.index}>{renderCells(row)}</tr>)}</tbody>
          </table>
        </div>
      ) : <p className="empty-state">{emptyMessage}</p>}
    </section>
  );
}

function RecordsPage({ records }) {
  const [sortDirection, setSortDirection] = useState("desc");
  const [pageSize, setPageSize] = useState("25");
  const sortedSeasonRecords = [...records.seasonRecords].sort((a, b) =>
    (a.difference - b.difference) * (sortDirection === "asc" ? 1 : -1) ||
    b.averageScore - a.averageScore || a.displayName.localeCompare(b.displayName),
  );
  const displayedSeasonRecords = pageSize === "all"
    ? sortedSeasonRecords
    : sortedSeasonRecords.slice(0, Number(pageSize));
  const streakDetail = (streak) => {
    if (!streak) return "No scored streaks yet";
    const seasons = streak.startSeason === streak.endSeason
      ? streak.startSeason
      : `${streak.startSeason}–${streak.endSeason}`;
    return `${streak.manager} · ${seasons}`;
  };

  return (
    <div className="page-content">
      <PageHeading eyebrow="League history" title="Records worth keeping." description="The top marks from every matchup in the archive." />
      <section className="records-grid">
        <RecordCard label="Most career wins" value={records.topManager?.wins ?? "—"} detail={records.topManager?.name || "No results yet"} icon={Trophy} />
        <RecordCard label="Most points scored" value={records.topScorer ? formatScore(records.topScorer.pointsFor) : "—"} detail={records.topScorer?.name || "No results yet"} icon={Award} />
        <RecordCard label="Highest single score" value={records.highestScore ? formatScore(records.highestScore.score) : "—"} detail={records.highestScore ? `${records.highestScore.manager} · ${records.highestScore.season}` : "No results yet"} icon={Zap} />
        <RecordCard label="Widest victory" value={records.widestMargin ? formatScore(records.widestMargin.margin) : "—"} detail={records.widestMargin ? `${records.widestMargin.winner} · ${records.widestMargin.season}` : "No results yet"} icon={ArrowUpRight} />
        <RecordCard label="Most championships" value={records.mostTitles?.count ?? "—"} detail={records.mostTitles?.players.join(", ") || "No titles recorded"} icon={Trophy} />
        <RecordCard label="Lowest single score" value={records.lowestScore ? formatScore(records.lowestScore.score) : "—"} detail={records.lowestScore ? `${records.lowestScore.manager} · ${records.lowestScore.season}` : "No results yet"} icon={ArrowDown} />
        <RecordCard label="Smallest margin of victory" value={records.smallestMarginVictory ? formatScore(records.smallestMarginVictory.margin) : "—"} detail={records.smallestMarginVictory ? `${records.smallestMarginVictory.winner} · ${records.smallestMarginVictory.season}` : "No decisive games yet"} icon={Target} />
        <RecordCard label="Longest winning streak" value={records.longestWinningStreak ? `${records.longestWinningStreak.length} games` : "—"} detail={streakDetail(records.longestWinningStreak)} icon={Flame} />
        <RecordCard label="Longest losing streak" value={records.longestLosingStreak ? `${records.longestLosingStreak.length} games` : "—"} detail={streakDetail(records.longestLosingStreak)} icon={TrendingDown} />
        <RecordCard label="Highest average score in a season" value={records.highestSeasonAverage ? formatScore(records.highestSeasonAverage.averageScore) : "—"} detail={records.highestSeasonAverage ? `${records.highestSeasonAverage.manager} · ${records.highestSeasonAverage.season}` : "No scored seasons yet"} icon={TrendingUp} />
        <RecordCard label="Lowest average score in a season" value={records.lowestSeasonAverage ? formatScore(records.lowestSeasonAverage.averageScore) : "—"} detail={records.lowestSeasonAverage ? `${records.lowestSeasonAverage.manager} · ${records.lowestSeasonAverage.season}` : "No scored seasons yet"} icon={TrendingDown} />
        <RecordCard label="Most wins in a season" value={records.mostSeasonWins?.wins ?? "—"} detail={records.mostSeasonWins ? `${records.mostSeasonWins.manager} · ${records.mostSeasonWins.season}` : "No scored seasons yet"} icon={Award} />
      </section>

      <div className="top-five-grid">
        <TopFiveTable
          title="Top 5 highest scores"
          headers={["Manager", "Score", "Season", "Week"]}
          rows={records.highestScores}
          renderCells={(score) => <><td><strong>{score.displayName}</strong></td><td>{formatScore(score.score)}</td><td>{score.season || "—"}</td><td>{score.week || "—"}</td></>}
          emptyMessage="No scored matchups yet."
        />
        <TopFiveTable
          title="Top 5 lowest scores"
          headers={["Manager", "Score", "Season", "Week"]}
          rows={records.lowestScores}
          renderCells={(score) => <><td><strong>{score.displayName}</strong></td><td>{formatScore(score.score)}</td><td>{score.season || "—"}</td><td>{score.week || "—"}</td></>}
          emptyMessage="No scored matchups yet."
        />
        <TopFiveTable
          title="Top 5 closest matchups"
          headers={["Matchup", "Score", "Margin", "Season"]}
          rows={records.closestMatchups}
          renderCells={(game) => <><td>{game.displayName1} vs {game.displayName2}</td><td>{formatScore(game.score1)}–{formatScore(game.score2)}</td><td>{formatScore(game.margin)}</td><td>{game.season || "—"}</td></>}
          emptyMessage="No scored matchups yet."
        />
      </div>

      <section className="panel historical-ranking-panel">
        <div className="panel-heading table-title">
          <div><p className="eyebrow">Historical scoring index</p><h2>Team scoring index</h2></div>
          <div className="ranking-controls">
            <span className="detail-count">Showing {displayedSeasonRecords.length} of {records.seasonRecords.length}</span>
            <label className="select-field">
              <span>Show</span>
              <select aria-label="Team-seasons to show" value={pageSize} onChange={(event) => setPageSize(event.target.value)}>
                <option value="25">25</option>
                <option value="50">50</option>
                <option value="100">100</option>
                <option value="all">All</option>
              </select>
              <span>rows</span>
            </label>
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Team / Season</th>
                <th>Overall record</th>
                <th>Avg points for</th>
                <th>League avg points for</th>
                <th aria-sort={sortDirection === "desc" ? "descending" : "ascending"}>
                  <button className="sort-header-button" type="button" onClick={() => setSortDirection((direction) => direction === "desc" ? "asc" : "desc")}>
                    Difference{sortDirection === "desc" ? <ArrowDown size={13} aria-hidden="true" /> : <ArrowUp size={13} aria-hidden="true" />}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {displayedSeasonRecords.map((team, index) => (
                <tr key={`${team.season}-${team.manager}`}>
                  <td className="rank-cell">{index + 1}</td>
                  <td><strong>{team.displayName} / {team.season}</strong></td>
                  <td>{team.wins}-{team.losses}-{team.ties}</td>
                  <td>{formatFixedScore(team.averageScore)}</td>
                  <td>{formatFixedScore(team.leagueAverage)}</td>
                  <td className={team.difference > 0 ? "ranking-positive" : team.difference < 0 ? "ranking-negative" : ""}>{team.difference > 0 ? "+" : ""}{formatFixedScore(team.difference)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!records.seasonRecords.length && <p className="empty-state">Historical team rankings will appear when scored matchups are available.</p>}
        </div>
      </section>
      <p className="records-note">Records are calculated from the matchup and season sheets currently in the league archive.</p>
    </div>
  );
}

function MatchupsPage({ matchups, seasonRows }) {
  const [query, setQuery] = useState("");
  const [seasonFilter, setSeasonFilter] = useState("All seasons");
  const [typeFilter, setTypeFilter] = useState("All types");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;
  const gameTypes = [...new Set(matchups.map((matchup) => matchup["Game Type"]).filter(Boolean))].sort();
  const shown = sortedMatchups(matchups).filter((matchup) => {
    const searchText = `${matchup["Manager 1"]} ${matchup["Manager 2"]} ${matchup.Season} ${matchup.Week}`.toLowerCase();
    return searchText.includes(query.toLowerCase()) && (seasonFilter === "All seasons" || matchup.Season === seasonFilter) && (typeFilter === "All types" || matchup["Game Type"] === typeFilter);
  });
  const pageCount = Math.max(1, Math.ceil(shown.length / pageSize));
  const pageMatchups = shown.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const firstResult = shown.length ? (currentPage - 1) * pageSize + 1 : 0;
  const lastResult = Math.min(currentPage * pageSize, shown.length);

  return (
    <div className="page-content">
      <PageHeading eyebrow="Matchup archive" title="Find a matchup." description="Search managers, seasons, weeks, and game types." />
      <section className="panel data-panel matchup-panel">
        <div className="matchup-filters">
          <label className="search-field matchup-search"><Search size={16} aria-hidden="true" /><input value={query} onChange={(event) => { setQuery(event.target.value); setCurrentPage(1); }} placeholder="Search manager or week" aria-label="Search manager or week" /></label>
          <label className="select-field"><span>Season</span><select value={seasonFilter} onChange={(event) => { setSeasonFilter(event.target.value); setCurrentPage(1); }}><option>All seasons</option>{seasonRows.map((season) => <option key={season.name}>{season.name}</option>)}</select></label>
          <label className="select-field"><span>Type</span><select value={typeFilter} onChange={(event) => { setTypeFilter(event.target.value); setCurrentPage(1); }}><option>All types</option>{gameTypes.map((type) => <option key={type}>{type}</option>)}</select></label>
        </div>
        <div className="matchup-result-count">{shown.length.toLocaleString()} matchups found</div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Season</th><th>Week</th><th>Manager 1</th><th>Score</th><th>Manager 2</th><th>Score</th><th>Type</th></tr></thead>
            <tbody>
              {pageMatchups.map((game, index) => {
                const score1 = numberValue(game["Score 1"]);
                const score2 = numberValue(game["Score 2"]);
                return (
                  <tr key={`${game.Season}-${game.Week}-${game["Manager 1"]}-${game["Manager 2"]}-${index}`}>
                    <td>{game.Season}</td><td>{game.Week}</td>
                    <td className={score1 > score2 ? "winner-cell" : ""}>{game["Manager 1"]}</td><td className={score1 > score2 ? "score-cell winner-cell" : "score-cell"}>{formatScore(score1)}</td>
                    <td className={score2 > score1 ? "winner-cell" : ""}>{game["Manager 2"]}</td><td className={score2 > score1 ? "score-cell winner-cell" : "score-cell"}>{formatScore(score2)}</td>
                    <td><span className="game-type">{game["Game Type"] || "—"}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!shown.length && <p className="empty-state">No matchups match those filters.</p>}
        </div>
        <div className="table-footer">
          <span>Showing {firstResult.toLocaleString()}–{lastResult.toLocaleString()} of {shown.length.toLocaleString()}</span>
          <div className="page-controls">
            <button aria-label="Previous page" disabled={currentPage === 1} onClick={() => setCurrentPage((page) => page - 1)}><ChevronLeft size={16} aria-hidden="true" /></button>
            <span>Page {currentPage} of {pageCount}</span>
            <button aria-label="Next page" disabled={currentPage >= pageCount} onClick={() => setCurrentPage((page) => page + 1)}><ChevronRight size={16} aria-hidden="true" /></button>
          </div>
        </div>
      </section>
    </div>
  );
}

function LoadingState() {
  return <div className="status-screen"><div className="loading-mark"><Trophy size={24} /></div><p>Loading the league archive</p><span>Gathering matchups, players, and seasons</span></div>;
}

function ErrorState() {
  return <div className="status-screen error-screen"><div className="loading-mark"><CircleHelp size={24} /></div><p>League data is unavailable</p><span>Check the published sheet links in src/config.js, then reload.</span></div>;
}

export default function App() {
  const [matchups, setMatchups] = useState([]);
  const [managers, setManagers] = useState([]);
  const [seasons, setSeasons] = useState([]);
  const [status, setStatus] = useState("loading");
  const [currentPage, setCurrentPage] = useState("dashboard");
  const [theme, setTheme] = useState(() =>
    localStorage.getItem("stoop-232-theme") === "dark" ? "dark" : "light",
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("stoop-232-theme", theme);
  }, [theme]);

  useEffect(() => {
    Promise.all(SHEET_URLS.map(loadCsv))
      .then((sheets) => {
        const matchupSheet = sheets.find((sheet) => sheet.fields.includes("Manager 1"));
        if (!matchupSheet) throw new Error("Could not find the Matchups sheet");
        const otherSheets = sheets.filter((sheet) => sheet !== matchupSheet);
        const managerSheet = otherSheets.find((sheet) => sheet.fields.includes("Manager"));
        const seasonSheet = otherSheets.find((sheet) => sheet.fields.includes("Champion"));
        setMatchups(matchupSheet.rows);
        setManagers(managerSheet?.rows || []);
        setSeasons(seasonSheet?.rows || []);
        setStatus("ready");
      })
      .catch((error) => {
        console.error(error);
        setStatus("error");
      });
  }, []);

  const managerStats = useMemo(() => getManagerStats(matchups, managers), [matchups, managers]);
  const seasonRows = useMemo(() => getSeasonRows(matchups, seasons), [matchups, seasons]);
  const records = useMemo(() => getRecords(matchups, managerStats, seasonRows), [matchups, managerStats, seasonRows]);

  if (status === "loading") return <LoadingState />;
  if (status === "error") return <ErrorState />;

  const activeItem = NAV_ITEMS.find((item) => item.id === currentPage) || NAV_ITEMS[0];
  const PageIcon = activeItem.icon;
  const navigate = (page) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="app-shell" data-theme={theme}>
      <aside className="sidebar">
        <a className="brand" href="#dashboard" onClick={(event) => { event.preventDefault(); navigate("dashboard"); }} aria-label="Stoop 232 home">
          <span className="brand-mark"><Trophy size={19} strokeWidth={2.1} aria-hidden="true" /></span>
          <span className="brand-copy"><strong>Stoop <span>232</span></strong><small>Fantasy League</small></span>
        </a>
        <div className="nav-section-label">Workspace</div>
        <nav className="side-nav" aria-label="Main navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button className={`side-nav-item ${currentPage === id ? "selected" : ""}`} key={id} onClick={() => navigate(id)} aria-current={currentPage === id ? "page" : undefined} aria-label={label} title={label}>
              <Icon size={18} strokeWidth={1.9} aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom"><span className="status-dot" /> <span>League data connected</span></div>
      </aside>

      <main className="main-area">
        <div className="topbar">
          <div className="breadcrumb"><span>LEAGUE ARCHIVE</span><ChevronRight size={13} aria-hidden="true" /><strong>{activeItem.label}</strong></div>
          <div className="topbar-actions">
            <button
              className="theme-toggle"
              type="button"
              onClick={() => setTheme((current) => current === "dark" ? "light" : "dark")}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              {theme === "dark" ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
              <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
            </button>
            <div className="topbar-mark"><PageIcon size={16} aria-hidden="true" /><span>STOOP 232</span></div>
          </div>
        </div>
        {currentPage === "dashboard" && <Dashboard matchups={matchups} managerStats={managerStats} seasonRows={seasonRows} onNavigate={navigate} />}
        {currentPage === "player" && <PlayerPage managerStats={managerStats} seasonRows={seasonRows} matchups={matchups} />}
        {currentPage === "seasons" && <SeasonsPage seasonRows={seasonRows} matchups={matchups} managers={managers} />}
        {currentPage === "records" && <RecordsPage records={records} />}
        {currentPage === "matchups" && <MatchupsPage matchups={matchups} seasonRows={seasonRows} />}
      </main>
    </div>
  );
}
