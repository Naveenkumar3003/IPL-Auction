import { useCallback, useEffect, useMemo, useState } from 'react';
import { GRID_CATEGORY_BY_ID } from '../engine/gridCategories.js';
import { generateValidGrid, getCellValidPlayers, validateGridGuess } from '../engine/gridGenerator.js';
import { readStorageJson, writeStorageJson } from '../../shared/utils/storage.js';
import { playCorrectSound, playWrongSound, triggerWinConfetti } from '../../shared/utils/soundEffects.js';

const STORAGE_KEY = 'ca_mg_cricket_grid_v1';
const createEmptyBoard = () => Array.from({ length: 9 }, () => null);

export function useCricketGrid(players, datasetVersion = 'ipl-cricsheet-v1') {
  const [nonce, setNonce] = useState(() => `${Date.now()}_${Math.random()}`);
  const [store, setStore] = useState(() =>
    readStorageJson(STORAGE_KEY, { stats: { played: 0, bestScore: 0 } })
  );

  const grid = useMemo(() => {
    if (!players.length) return null;
    return generateValidGrid(players, `grid:${nonce}:${datasetVersion}`);
  }, [players, nonce, datasetVersion]);

  const [board, setBoard] = useState(createEmptyBoard);
  const [guessesLeft, setGuessesLeft] = useState(9);
  const [selectedCell, setSelectedCell] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [revealAnswers, setRevealAnswers] = useState(false);

  const solvedCount = board.filter(Boolean).length;
  const isFinished = guessesLeft <= 0 || solvedCount === 9;
  const usedPlayerIds = useMemo(() => board.filter(Boolean).map((p) => p.id), [board]);

  useEffect(() => {
    writeStorageJson(STORAGE_KEY, store);
  }, [store]);

  const submitGuess = useCallback(
    (player) => {
      if (selectedCell === null || !grid || isFinished || board[selectedCell]) return;
      const r = Math.floor(selectedCell / 3);
      const c = selectedCell % 3;
      const rowCat = GRID_CATEGORY_BY_ID.get(grid.rows[r].id);
      const colCat = GRID_CATEGORY_BY_ID.get(grid.cols[c].id);
      const check = validateGridGuess(player, rowCat, colCat, usedPlayerIds);

      const nextBoard = [...board];
      if (check.valid) {
        nextBoard[selectedCell] = { id: player.id, name: player.name, country: player.country, image: player.image };
        setFeedback({ type: 'correct', text: `${player.name} — Correct!` });
        playCorrectSound();
      } else {
        setFeedback({ type: 'wrong', text: check.reason });
        playWrongSound();
      }

      const nextGuesses = guessesLeft - 1;
      const nextSolved = nextBoard.filter(Boolean).length;
      if (nextSolved === 9) triggerWinConfetti();

      setBoard(nextBoard);
      setGuessesLeft(nextGuesses);
      if (nextGuesses <= 0 || nextSolved === 9) {
        setStore((prev) => ({
          stats: {
            played: (prev.stats?.played || 0) + 1,
            bestScore: Math.max(prev.stats?.bestScore || 0, nextSolved),
          },
        }));
      }
      setSelectedCell(null);
    },
    [selectedCell, grid, isFinished, board, usedPlayerIds, guessesLeft]
  );

  const startNewGame = useCallback(() => {
    setNonce(`${Date.now()}_${Math.random()}`);
    setBoard(createEmptyBoard());
    setGuessesLeft(9);
    setSelectedCell(null);
    setFeedback(null);
    setRevealAnswers(false);
  }, []);

  const getValidAnswersForCell = useCallback(
    (cellIdx) => {
      if (!grid || cellIdx == null) return [];
      const rowCat = GRID_CATEGORY_BY_ID.get(grid.rows[Math.floor(cellIdx / 3)].id);
      const colCat = GRID_CATEGORY_BY_ID.get(grid.cols[cellIdx % 3].id);
      return getCellValidPlayers(players, rowCat, colCat).slice(0, 12);
    },
    [grid, players]
  );

  const shareText = useMemo(() => {
    const emojis = [0, 1, 2]
      .map((r) => [0, 1, 2].map((c) => (board[r * 3 + c] ? '🟩' : '🟥')).join(''))
      .join('\n');
    return `CrickAuction Cricket Grid\n\n${emojis}\n\nScore: ${solvedCount}/9\nhttps://crickauction.in/mini-games/cricket-grid`;
  }, [board, solvedCount]);

  return {
    grid,
    board,
    guessesLeft,
    solvedCount,
    isFinished,
    usedPlayerIds,
    selectedCell,
    setSelectedCell,
    feedback,
    revealAnswers,
    setRevealAnswers,
    stats: store.stats,
    submitGuess,
    startNewGame,
    getValidAnswersForCell,
    shareText,
  };
}
