import { getMood } from '../lib/chatSentiment';

// shows one posted comment in the live chat column
export default function ChatTextBox({
  author,
  body,
}: {
  author: string;
  body: string;
}) {
  const mood = getMood(body);

  // green for positive, red for negative, gray for neutral
  let color = '#718096';
  if (mood === 'positive') {
    color = '#23804a';
  }
  if (mood === 'negative') {
    color = '#c0263b';
  }

  return (
    <div className="textBox">
      <strong>
        <p>{author}</p>
      </strong>
      <p>{body}</p>
      <p style={{ color: color }}>{mood}</p>
    </div>
  );
}
