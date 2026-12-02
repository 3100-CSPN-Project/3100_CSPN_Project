/**The Home Page of CSPN, displaying live, upcoming, and previous MLB games
 * in three separate rows. Game cards are direct links to that game's respective
 * part of the site.**/
import { PostgrestError } from '@supabase/supabase-js';
import { JSX, useEffect, useState } from 'react';
import GamePreviewRow from '../components/GamePreviewRow';
import {
  getUpcomingGamePreviews,
  getPastGamePreviews,
  getLiveGamePreviews,
  LiveGamePreview,
  PastGamePreview,
  UpcomingGamePreview,
} from '../lib/mlbPreviews';

export default function HomePage() {
  //set the state variables for game data and query errors.
  const [upcomingGames, setUpcomingGames] = useState<
    UpcomingGamePreview[] | null
  >(null);
  const [pastGames, setPastGames] = useState<PastGamePreview[] | null>(null);
  const [liveGames, setLiveGames] = useState<LiveGamePreview[] | null>(null);

  const [upcomingError, setUpcomingError] = useState<PostgrestError | null>(
    null,
  );
  const [pastError, setPastError] = useState<PostgrestError | null>(null);
  const [liveError, setLiveError] = useState<PostgrestError | null>(null);

  //Set the useEffect function to reload after the first render.
  //Three separate async functions are used here
  //to independently fetch all 3 query results.
  //All 3 functions have a catch case for when errors occur.
  useEffect(() => {
    async function getUpcomingGamesData() {
      const { data, error } = await getUpcomingGamePreviews();
      if (error) {
        setUpcomingError(error);
      }
      setUpcomingGames(data);
    }

    async function getPastGamesData() {
      const { data, error } = await getPastGamePreviews();
      if (error) {
        setPastError(error);
      }
      setPastGames(data);
    }

    async function getLiveGamesData() {
      const { data, error } = await getLiveGamePreviews();
      if (error) {
        setLiveError(error);
      }
      setLiveGames(data);
    }

    getUpcomingGamesData().catch((err) => {
      console.log(`Error occurred: ${err}`);
    });

    getPastGamesData().catch((err) => {
      console.log(`Error occurred: ${err}`);
    });

    getLiveGamesData().catch((err) => {
      console.log(`Error occurred: ${err}`);
    });
  }, []);

  //Set variables used to dynamically build
  //The three sections of games.

  let upcomingSection: JSX.Element | null = null;
  let liveSection: JSX.Element | null = null;
  let pastSection: JSX.Element | null = null;

  //If the game data has been successfully returned, build the HTML sections.
  //The section will be empty if there is no data to use.
  if (upcomingGames) {
    upcomingSection = <GamePreviewRow previews={upcomingGames} />;
  }

  if (liveGames) {
    liveSection = <GamePreviewRow previews={liveGames} />;
  }

  if (pastGames) {
    pastSection = <GamePreviewRow previews={pastGames} />;
  }

  if (upcomingGames && pastGames && liveGames) {
    return (
      <div className="home-page">
        <h1>MLB Games</h1>
        {liveSection}
        {upcomingSection}
        {pastSection}
      </div>
    );
  } else if (upcomingError || pastError || liveError) {
    return <p>There was an error...</p>;
  } else {
    return <p>Loading...</p>;
  }
}
