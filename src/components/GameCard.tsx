import { Link } from 'react-router-dom';
import { JSX } from 'react';
import {
  GamePreview,
  LiveGamePreview,
  PastGamePreview,
  UpcomingGamePreview,
} from '../lib/mlbPreviews';
const IMG_SIZE: number = 100;

//todo: use the tranformed_link() function to match the other pages

export default function GameCard(props: any) {
  const { game } = props;
  let gameData = game as GamePreview;
  let gameInfo: JSX.Element = <p></p>;
  if (gameData.status_abstract === 'Preview') {
    const PreviewData = gameData as UpcomingGamePreview;
    gameInfo = <p style={{ margin: '20px' }}>{PreviewData.official_date}</p>;
  } else if (gameData.status_abstract === 'In Progress') {
    const PreviewData = gameData as LiveGamePreview;
    gameInfo = (
      <div>
        <p
          style={{ margin: '20px' }}
        >{`${PreviewData.home_score} - ${PreviewData.away_score}`}</p>
        <p
          style={{ margin: '20px' }}
        >{`${PreviewData.linescore.inningState.toUpperCase()} ${PreviewData.linescore.currentInningOrdinal.toUpperCase()}`}</p>
      </div>
    );
  } else if (gameData.status_abstract === 'Final') {
    const PreviewData = gameData as PastGamePreview;
    gameInfo = (
      <p
        style={{ margin: '20px' }}
      >{`${PreviewData.home_score} - ${PreviewData.away_score}`}</p>
    );
  } else {
    return <p>there was an error...</p>;
  }
  return (
    <Link to={`/games/${gameData.game_pk}`} className={'game-card'}>
      <img
        src={`https://www.mlbstatic.com/team-logos/${gameData.home_team.team_id}.svg`}
        alt={`${gameData.home_team.team_name} logo`}
        width={IMG_SIZE}
      />
      {gameInfo}
      <img
        src={`https://www.mlbstatic.com/team-logos/${gameData.away_team.team_id}.svg`}
        alt={`${gameData.away_team.team_name} logo`}
        width={IMG_SIZE}
      />
    </Link>
  );
}
