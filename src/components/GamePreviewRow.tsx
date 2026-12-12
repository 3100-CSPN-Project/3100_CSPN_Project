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
      <GameCard key={game.game_pk} game={game} />
    ));
    return {
      previewType: 'Live Games',
      previewData: previewCards,
    };
  } else if (gamePreviews[0].status_abstract == 'Preview') {
    const previews = gamePreviews as UpcomingGamePreview[];
    const previewCards = previews.map((game) => (
      <GameCard key={game.game_pk} game={game} />
    ));
    return {
      previewType: 'Upcoming Games',
      previewData: previewCards,
    };
  } else if (gamePreviews[0].status_abstract == 'Final') {
    const previews = gamePreviews as PastGamePreview[];
    const previewCards = previews.map((game) => (
      <GameCard key={game.game_pk} game={game} />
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
        <section data-testid="GamePreviewRow" className="league-row">
          <h2>{previewRender.previewType}</h2>
          <div className="game-grid">{previewRender.previewData}</div>
        </section>
      );
    } else return <section></section>;
  }
}
