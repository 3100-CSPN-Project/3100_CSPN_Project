import GameCard from './GameCard';
import {
  Preview,
  PastGamePreview,
  UpcomingGamePreview,
  LiveGamePreview,
} from '../lib/mlbPreviews';

export function parseGameCards(gamePreviews: Preview[]) {
  if (gamePreviews.length == 0) {
    return {
      previewType: undefined,
      previewData: [],
    };
  }
  if (gamePreviews[0].status_abstract == 'In Progress') {
    const previews = gamePreviews as LiveGamePreview[];
    const previewCards = previews.map((game) => (
      <GameCard
        key={game.game_pk}
        game_id={game.game_pk}
        status={game.status_abstract}
        home_team={game.home_team.team_name}
        score={`${game.home_score} - ${game.away_score}`}
        interval={`${game.linescore.inningState.toUpperCase()} ${game.linescore.currentInningOrdinal.toUpperCase()}`}
        away_team={game.away_team.team_name}
      />
    ));
    return {
      previewType: 'Live Games',
      previewData: previewCards,
    };
  } else if (gamePreviews[0].status_abstract == 'Preview') {
    const previews = gamePreviews as UpcomingGamePreview[];
    const previewCards = previews.map((game) => (
      <GameCard
        key={game.game_pk}
        game_id={game.game_pk}
        status={game.status_abstract}
        home_team={game.home_team.team_name}
        time={`${game.official_date}`}
        away_team={game.away_team.team_name}
      />
    ));
    return {
      previewType: 'Upcoming Games',
      previewData: previewCards,
    };
  } else if (gamePreviews[0].status_abstract == 'Final') {
    const previews = gamePreviews as PastGamePreview[];
    const previewCards = previews.map((game) => (
      <GameCard
        key={game.game_pk}
        game_id={game.game_pk}
        status={game.status_abstract}
        home_team={game.home_team.team_name}
        score={`${game.home_score} - ${game.away_score}`}
        away_team={game.away_team.team_name}
      />
    ));
    return {
      previewType: 'Past Games',
      previewData: previewCards,
    };
  } else
    return {
      previewType: undefined,
      previewData: [],
    };
}

export default function GamePreviewRow(props: any) {
  const { previews } = props;
  const previewData = previews as Preview[];
  if (previewData.length == 0) {
    return <section></section>;
  } else {
    const previewRender = parseGameCards(previewData);
    if (previewRender.previewType != undefined) {
      return (
        <section className="league-row">
          <h2>{previewRender.previewType}</h2>
          <div className="game-grid">{previewRender.previewData}</div>
        </section>
      );
    } else return <section></section>;
  }
}
