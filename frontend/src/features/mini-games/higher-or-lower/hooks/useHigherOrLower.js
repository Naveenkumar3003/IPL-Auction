import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createNextQuestion, evaluateComparison } from '../engine/comparisonEngine.js';
import { HOL_CATEGORY_BY_ID } from '../engine/statCategories.js';
import { createSeededRng } from '../../shared/utils/seededRandom.js';
import { readStorageJson, writeStorageJson } from '../../shared/utils/storage.js';
import { playCorrectSound, playTickSound, playWrongSound } from '../../shared/utils/soundEffects.js';

const STORAGE_KEY = 'ca_mg_higher_lower_v1';

export function useHigherOrLower(players) {
  const [category, setCategory] = useState('f6');
  const [runNonce, setRunNonce] = useState(1);

  const [store, setStore] = useState(() =>
    readStorageJson(STORAGE_KEY, { stats: { played: 0, bestStreak: 0 } })
  );

  const rngRef = useRef(null);
  const [question, setQuestion] = useState(null);
  const [streak, setStreak] = useState(0);
  const [recentIds, setRecentIds] = useState([]);
  const [revealed, setRevealed] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [gameOver, setGameOver] = useState(false);
  const [timeLeft, setTimeLeft] = useState(10);

  useEffect(() => {
    if (!players.length) return;
    rngRef.current = createSeededRng(`hol:${category}:${runNonce}:${Date.now()}:${Math.random()}`);
    const q = createNextQuestion(players, null, category, [], rngRef.current);
    setQuestion(q);
    setStreak(0);
    setRecentIds(q ? [q.left.id, q.right.id] : []);
    setRevealed(false);
    setFeedback(null);
    setGameOver(false);
    setTimeLeft(10);
  }, [players, category, runNonce]);

  useEffect(() => {
    if (!question || revealed || gameOver) return;
    if (timeLeft <= 0) {
      setRevealed(true);
      setFeedback({ type: 'wrong', text: "Time's up! Game Over." });
      playWrongSound();
      setGameOver(true);
      setStore((prev) => ({
        stats: {
          played: (prev.stats?.played || 0) + 1,
          bestStreak: Math.max(prev.stats?.bestStreak || 0, streak),
        },
      }));
      return;
    }
    playTickSound(timeLeft <= 3);
    const id = setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearTimeout(id);
  }, [question, revealed, gameOver, timeLeft, streak]);

  useEffect(() => {
    writeStorageJson(STORAGE_KEY, store);
  }, [store]);

  const submitGuess = useCallback(
    (guess) => {
      if (!question || revealed || gameOver) return;
      const res = evaluateComparison(question.left, question.right, question.statKey, guess);
      setRevealed(true);

      if (res.correct) {
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        setFeedback({ type: 'correct', text: 'Correct!' });
        playCorrectSound();
        setTimeout(() => {
          const rng = rngRef.current || createSeededRng(Date.now());
          const nextRecent = [...recentIds.slice(-14), question.right.id];
          const nextQ = createNextQuestion(players, question.right, category, nextRecent, rng);
          setRecentIds(nextRecent);
          setQuestion(nextQ);
          setRevealed(false);
          setFeedback(null);
          setTimeLeft(10);
          setStore((prev) => ({
            stats: { ...prev.stats, bestStreak: Math.max(prev.stats?.bestStreak || 0, nextStreak) },
          }));
        }, 900);
      } else {
        setFeedback({ type: 'wrong', text: 'Wrong! Game Over.' });
        playWrongSound();
        setGameOver(true);
        setStore((prev) => ({
          stats: {
            played: (prev.stats?.played || 0) + 1,
            bestStreak: Math.max(prev.stats?.bestStreak || 0, streak),
          },
        }));
      }
    },
    [question, revealed, gameOver, streak, recentIds, players, category]
  );

  const restart = useCallback(() => {
    setRunNonce((n) => n + 1);
  }, []);

  const shareText = useMemo(() => {
    const catLabel = HOL_CATEGORY_BY_ID.get(category)?.label || 'Mixed Mode';
    const best = Math.max(store.stats?.bestStreak || 0, streak);
    return `CrickAuction Higher or Lower\n\nCategory: ${catLabel}\nStreak: ${streak}\nPersonal Best: ${best}\n\nhttps://crickauction.in/mini-games/higher-or-lower`;
  }, [category, streak, store.stats]);

  return {
    category,
    setCategory: (cat) => {
      setCategory(cat);
      setRunNonce((n) => n + 1);
    },
    question,
    streak,
    timeLeft,
    revealed,
    feedback,
    gameOver,
    stats: store.stats,
    submitGuess,
    restart,
    shareText,
  };
}
