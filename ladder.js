/* [변경 전] ladder.js 567~568행 */
  window.prepareLadderScreen = prepareLadderV2;
  window.startLadderGame = startLadderV2;

/* [변경 후] 타 게임(dice/claw/race)과 정지 API 대칭 통일 (기존 훅 100% 유지) */
  window.prepareLadderScreen = prepareLadderV2;
  window.startLadderGame = startLadderV2;
  window.stopLadderGame = stopLadderAll;