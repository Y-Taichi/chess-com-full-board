// ==UserScript==
// @name         Chess.com Full-Board
// @namespace    https://www.chess.com/
// @version      1.0.3
// @description  For the sake of your eyes, let us move whatever is above and below it out of the way for a bit...
// @author       Y-Taichi
// @license      MIT
// @homepageURL  https://github.com/Y-Taichi/chess-com-full-board
// @updateURL    https://raw.githubusercontent.com/Y-Taichi/chess-com-full-board/main/chess-com-full-board.user.js
// @downloadURL  https://raw.githubusercontent.com/Y-Taichi/chess-com-full-board/main/chess-com-full-board.user.js
// @match        https://www.chess.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const STYLE_ID = 'cmf-fullboard-style';
  const ACTIVE_CLASS = 'cmf-active';
  const READY_CLASS = 'cmf-ready';
  const PENDING_CLASS = 'cmf-pending';
  const CLOAK_SIDEBAR_CLASS = 'cmf-cloak-sidebar';
  const REVEAL_CLASS = 'cmf-reveal';
  const REVEAL_SIDEBAR_CLASS = 'cmf-reveal-sidebar';
  const DESKTOP_MQ = window.matchMedia('(min-width: 60em)');
  const COMPACT_HEIGHT_MQ = window.matchMedia('(max-height: 820px)');
  const AVATAR_GAP_PERCENT = 2.5;
  const PLAYER_SLOT_PAD_X = 12;
  const PENDING_MAX_MS = 5000;
  const PENDING_AFTER_DCL_MS = 3000;
  const PENDING_LOBBY_AFTER_DCL_MS = 1200;
  const PENDING_ANCHOR_WAIT_MS = 350;
  const REVEAL_CLEANUP_MS = 260;

  const ATTR_TOP_SPACER = 'data-cmf-top-spacer';
  const ATTR_TOP_PAD = 'data-cmf-top-pad';
  const ATTR_BOTTOM_SPACER = 'data-cmf-bottom-spacer';
  const ATTR_BOTTOM_PAD = 'data-cmf-bottom-pad';
  const ATTR_FLUSH_TOP = 'data-cmf-flush-top';
  const ATTR_FLUSH_BOT = 'data-cmf-flush-bot';
  const ATTR_COLLAPSE_ECO_BORDER = 'data-cmf-no-top-border';
  const ATTR_PAIR_ROW = 'data-cmf-pair-row';
  const ATTR_AVATAR_BRANCH = 'data-cmf-avatar-branch';
  const ATTR_INFO_BRANCH = 'data-cmf-info-branch';
  const ATTR_CLOCK_BRANCH = 'data-cmf-clock-branch';

  const INFO_SELECTORS = [
    '.player-tagline',
    '[class*="player-tagline"]',
    '.cc-user-block-component',
    '[class*="cc-user-block-component"]',
    '.user-tagline-component',
    '[class*="user-tagline-component"]',
    '[data-test-element="user-tagline-username"]',
    '[data-user-block-part="username"]',
    '[class*="user-username"]',
  ];

  const AVATAR_SELECTORS = [
    '.player-row-avatar',
    '.player-avatar',
    '.player-avatar-component',
    '[class*="player-avatar"]',
    '.cc-avatar-component',
    '[class*="avatar-component"]',
    '[class*="user-avatar"]',
    'img[class*="avatar"]',
  ];

  const CLOCK_SELECTORS = [
    '.clock-component',
    '[class*="clock-component"]',
    '.player-row-move-time',
    '.move-time-time',
    '[class*="move-time-time"]',
  ];

  const NON_AVATAR_ANCESTOR_SELECTOR =
    '[class*="country-flag"], [class*="flair"], [class*="captured-pieces"], [class*="badge"], [class*="tooltip"], [class*="clock-component"], [class*="move-time"]';

  const DENIED_PATH_PATTERNS = [
    /^\/puzzles(?:\/|$)/,
    /^\/daily-chess-puzzle(?:\/|$)/,
    /^\/analysis(?:\/|$)/,
    /^\/lessons(?:\/|$)/,
    /^\/practice(?:\/|$)/,
    /^\/openings(?:\/|$)/,
    /^\/endgames(?:\/|$)/,
    /^\/drills(?:\/|$)/,
    /^\/vision(?:\/|$)/,
    /^\/explorer(?:\/|$)/,
    /^\/classroom(?:\/|$)/,
    /^\/events(?:\/|$)/,
    /^\/watch(?:\/|$)/,
    /^\/tv(?:\/|$)/,
    /^\/variants(?:\/|$)/,
    /^\/play\/online\/(?:watch|tournaments|leagues|events)(?:\/|$)/,
    /^\/game\/review(?:\/|$)/,
    /\/review(?:\/|$)/,
    /\/analysis(?:\/|$)/,
  ];

  const ALLOWED_PATH_PATTERNS = [
    /^\/play\/online(?:\/|$)/,
    /^\/play\/computer(?:\/|$)/,
    /^\/play\/coach(?:\/|$)/,
    /^\/play\/arena(?:\/|$)/,
    /^\/game\/live(?:\/|$)/,
    /^\/game\/daily(?:\/|$)/,
    /^\/game\/computer(?:\/|$)/,
    /^\/game\/coach(?:\/|$)/,
    /^\/game\/bot(?:\/|$)/,
    /^\/game\/\d+(?:\/|$)/,
  ];

  const HEADER_SELECTORS = [
    '.cc-sidebar-header-component',
    '[class*="cc-sidebar-header-component"]',
    '.sidebar-header-component',
    '.tabs-component',
    '[class*="tabs-component"]',
    '[role="tablist"]',
  ];

  const CONTROLS_SELECTORS = [
    '.game-controls-controller-component',
    '[class*="game-controls-controller-component"]',
    '.live-game-buttons-component',
    '[class*="live-game-buttons-component"]',
    '.game-over-buttons-component',
    '[class*="game-over-buttons-component"]',
    '.daily-game-footer-component',
    '[class*="daily-game-footer-component"]',
  ];

  const CSS = `
@keyframes cmf-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@media all and (min-width: 60em) {
  /* 初回描画時に上下プレイヤーバーが一瞬映ってから移動する現象を防止 */
  html.${PENDING_CLASS} body.board-layout:not(.double-board):not(.theatre-mode):not(.events-layout-v2):not(.no-players) {
    --playerHeight: 0rem !important;
    --playersHeight: 0rem !important;
    --gutterBoardToTopPlayer: 0rem !important;
    --gutterBoardToBottomPlayer: 0rem !important;
  }

  /* opacity のみで隠し、visibility を保つことで初回計測 (isVisible / getBoundingClientRect) を正確に行う */
  html.${PENDING_CLASS} #board-layout-main,
  html.${PENDING_CLASS} #board-layout-player-top,
  html.${PENDING_CLASS} #board-layout-player-bottom,
  html.${PENDING_CLASS}.${CLOAK_SIDEBAR_CLASS} #board-layout-sidebar {
    opacity: 0 !important;
    pointer-events: none !important;
  }

  @media (prefers-reduced-motion: no-preference) {
    html.${REVEAL_CLASS} #board-layout-main,
    html.${REVEAL_CLASS}.${REVEAL_SIDEBAR_CLASS} #board-layout-sidebar {
      animation: cmf-fade-in 0.16s ease-out both;
    }
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) {
    --playerHeight: 0rem !important;
    --playersHeight: 0rem !important;
    --gutterBoardToTopPlayer: 0rem !important;
    --gutterBoardToBottomPlayer: 0rem !important;
  }

  /* サイドバー上端・下端のプレイヤー情報用スペース確保 */
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) [${ATTR_TOP_SPACER}="1"] {
    margin-bottom: var(--cmf-slot-h, 60px) !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) [${ATTR_TOP_PAD}="1"] {
    padding-top: var(--cmf-slot-h, 60px) !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) [${ATTR_BOTTOM_SPACER}="1"] {
    margin-top: var(--cmf-slot-h, 60px) !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) [${ATTR_BOTTOM_PAD}="1"] {
    padding-bottom: var(--cmf-slot-h, 60px) !important;
  }

  /* プレイヤーバーの境界線とオープニングパネル上端線の二重線を防止 */
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) [${ATTR_COLLAPSE_ECO_BORDER}="1"] {
    border-top: 0 !important;
  }

  /* プレイヤーカードを右サイドバー内スロットへシームレス配置（DOMは移動せずVue/Reactと完全互換） */
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-main > #board-layout-player-top,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-main > #board-layout-player-bottom {
    position: absolute !important;
    left: calc(100% + var(--cmf-gap, 0px)) !important;
    right: auto !important;
    bottom: auto !important;
    margin: 0 !important;
    padding: 0 ${PLAYER_SLOT_PAD_X}px !important;
    box-sizing: border-box !important;
    display: flex !important;
    align-items: center !important;
    gap: 0 !important;
    background: var(--color-bg-subtlest, rgba(255, 255, 255, 0.02)) !important;
    z-index: 12 !important;
    overflow: visible !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-main > #board-layout-player-top {
    top: var(--cmf-top-top, 0px) !important;
    width: var(--cmf-top-width, 0px) !important;
    height: var(--cmf-top-height, 60px) !important;
    border-bottom: 1px solid var(--color-border-default, rgba(255, 255, 255, 0.1)) !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-main > #board-layout-player-top[${ATTR_FLUSH_TOP}="1"] {
    border-top-left-radius: var(--radius-5, 0.5rem) !important;
    border-top-right-radius: var(--radius-5, 0.5rem) !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-main > #board-layout-player-bottom {
    top: calc(var(--cmf-shell-top-offset, 0px) + var(--boardRowHeight) - var(--cmf-bot-from-bottom, 188px)) !important;
    width: var(--cmf-bot-width, 0px) !important;
    height: var(--cmf-bot-height, 60px) !important;
    border-top: 1px solid var(--color-border-default, rgba(255, 255, 255, 0.1)) !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-main > #board-layout-player-bottom[${ATTR_FLUSH_BOT}="1"] {
    border-bottom-left-radius: var(--radius-5, 0.5rem) !important;
    border-bottom-right-radius: var(--radius-5, 0.5rem) !important;
  }

  /* プレイヤー行内部の横レイアウト・縦中央揃え（ボット/コーチ対戦・オンライン対戦両対応） */
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top > :not([${ATTR_AVATAR_BRANCH}]):not([${ATTR_INFO_BRANCH}]):not([${ATTR_CLOCK_BRANCH}]),
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom > :not([${ATTR_AVATAR_BRANCH}]):not([${ATTR_INFO_BRANCH}]):not([${ATTR_CLOCK_BRANCH}]) {
    width: 100% !important;
    height: 100% !important;
    display: flex !important;
    align-items: center !important;
    min-width: 0 !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .player-row-component,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .player-row-component,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .player-component,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .player-component {
    display: flex !important;
    align-items: center !important;
    justify-content: space-between !important;
    gap: 0 !important;
    width: 100% !important;
    height: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
    min-width: 0 !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .player-row-container,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .player-row-container {
    flex: 1 1 auto !important;
    min-width: 0 !important;
    height: 100% !important;
    display: flex !important;
    align-items: center !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .player-row-wrapper,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .player-row-wrapper {
    display: flex !important;
    align-items: center !important;
    width: 100% !important;
    height: 100% !important;
    min-width: 0 !important;
    color: var(--color-text-bolder, var(--color-neutrals-white)) !important;
    text-shadow: none !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .player-row-wrapper > :not(.player-row-avatar),
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .player-row-wrapper > :not(.player-row-avatar) {
    flex: 1 1 auto !important;
    min-width: 0 !important;
    display: flex !important;
    flex-direction: column !important;
    justify-content: center !important;
    gap: 2px !important;
  }

  /* 構造の違い（コーチ/ボット/オンライン）に依存しない統一ロールベースの配置と間隔制御 */
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top [${ATTR_PAIR_ROW}="1"],
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom [${ATTR_PAIR_ROW}="1"] {
    display: flex !important;
    flex-direction: row !important;
    align-items: center !important;
    flex: 1 1 auto !important;
    gap: 0 !important;
    min-width: 0 !important;
    color: var(--color-text-bolder, var(--color-neutrals-white)) !important;
    text-shadow: none !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top [${ATTR_AVATAR_BRANCH}],
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom [${ATTR_AVATAR_BRANCH}] {
    flex: 0 0 auto !important;
    position: relative !important;
    top: auto !important;
    right: auto !important;
    bottom: auto !important;
    left: auto !important;
    float: none !important;
    margin-inline-start: 0 !important;
    margin-inline-end: 0 !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top [${ATTR_AVATAR_BRANCH}="start"],
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom [${ATTR_AVATAR_BRANCH}="start"] {
    margin-inline-end: var(--cmf-avatar-gap, 12px) !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top [${ATTR_AVATAR_BRANCH}="end"],
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom [${ATTR_AVATAR_BRANCH}="end"] {
    margin-inline-start: var(--cmf-avatar-gap, 12px) !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top [${ATTR_AVATAR_BRANCH}]:not(img),
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom [${ATTR_AVATAR_BRANCH}]:not(img) {
    display: flex !important;
    align-items: center !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top img[${ATTR_AVATAR_BRANCH}],
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom img[${ATTR_AVATAR_BRANCH}] {
    display: block !important;
  }

  /* 二重間隔防止: 内側のアバター要素の横マージンを打ち消し */
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top [${ATTR_AVATAR_BRANCH}] :is(.player-avatar, .player-avatar-component, .player-row-avatar, .cc-avatar-component, [class*="player-avatar"], [class*="avatar-component"]),
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom [${ATTR_AVATAR_BRANCH}] :is(.player-avatar, .player-avatar-component, .player-row-avatar, .cc-avatar-component, [class*="player-avatar"], [class*="avatar-component"]) {
    margin-inline-start: 0 !important;
    margin-inline-end: 0 !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top [${ATTR_INFO_BRANCH}="1"],
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom [${ATTR_INFO_BRANCH}="1"] {
    flex: 1 1 auto !important;
    min-width: 0 !important;
    position: relative !important;
    top: auto !important;
    right: auto !important;
    bottom: auto !important;
    left: auto !important;
    float: none !important;
    margin-inline-start: 0 !important;
    padding-inline-start: 0 !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top [${ATTR_CLOCK_BRANCH}="1"],
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom [${ATTR_CLOCK_BRANCH}="1"] {
    flex: 0 0 auto !important;
    position: relative !important;
    top: auto !important;
    right: auto !important;
    bottom: auto !important;
    left: auto !important;
    float: none !important;
    margin-inline-start: 8px !important;
    margin-inline-end: 0 !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .player-row-avatar,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .player-row-avatar {
    border-radius: var(--radius-2, 0.3rem) !important;
    flex-shrink: 0 !important;
  }

  /* オンライン対戦側のプレイヤー情報ラップ保護 */
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .player-avatar,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .player-avatar,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .player-avatar-component,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .player-avatar-component {
    flex-shrink: 0 !important;
    border-radius: var(--radius-2, 0.3rem) !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .player-tagline,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .player-tagline {
    flex: 1 1 auto !important;
    min-width: 0 !important;
    margin: 0 !important;
    overflow: hidden !important;
    color: var(--color-text-bolder, var(--color-neutrals-white)) !important;
    text-shadow: none !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .user-tagline-component,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .user-tagline-component {
    display: inline-flex !important;
    align-items: center !important;
    max-width: 100% !important;
    overflow: hidden !important;
    white-space: nowrap !important;
  }

  /* ダークモード・ライトモード両方になじむテキスト色（標準デザインシステム準拠） */
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .cc-user-block-component,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .cc-user-block-component {
    display: inline-flex !important;
    align-items: center !important;
    max-width: 100% !important;
    overflow: hidden !important;
    white-space: nowrap !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .cc-user-username-white,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .cc-user-username-white,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .user-username-component,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .user-username-component {
    color: var(--color-text-bolder, var(--color-neutrals-white)) !important;
    text-shadow: none !important;
    overflow: hidden !important;
    text-overflow: ellipsis !important;
    white-space: nowrap !important;
    min-width: 0 !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .cc-user-rating-white,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .cc-user-rating-white,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .user-tagline-rating,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .user-tagline-rating,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .captured-pieces-score,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .captured-pieces-score {
    color: var(--color-text-subtle, rgba(255, 255, 255, 0.5)) !important;
    text-shadow: none !important;
    flex-shrink: 0 !important;
  }

  /* 持ち駒がサイドバー外へはみ出す constrained 配置を解除 */
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .player-row-constrained .player-row-pieces,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .player-row-constrained .player-row-pieces {
    position: static !important;
    left: auto !important;
    right: auto !important;
    top: auto !important;
    bottom: auto !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .player-row-pieces,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .player-row-pieces {
    display: flex !important;
    align-items: center !important;
    min-height: 0 !important;
    line-height: 1 !important;
    overflow: hidden !important;
    white-space: nowrap !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .player-row-pieces:has(> .captured-pieces-icons:empty):not(:has(> .captured-pieces-score)):not(:has(> .captured-pieces-crowns:not(:empty))),
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .player-row-pieces:has(> .captured-pieces-icons:empty):not(:has(> .captured-pieces-score)):not(:has(> .captured-pieces-crowns:not(:empty))) {
    display: none !important;
  }

  /* 時計・経過時間ピル（狭いサイドバーでも名前と両立） */
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .player-row-move-time,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .player-row-move-time {
    margin-inline-start: 8px !important;
    margin-inline-end: 0 !important;
    flex-shrink: 0 !important;
    height: 3.6rem !important;
    min-width: clamp(8.6rem, 30%, 11.6rem) !important;
    font-size: 1.8rem !important;
  }

  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .clock-component,
  body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .clock-component {
    margin-inline-start: 8px !important;
    margin-inline-end: 0 !important;
    flex-shrink: 0 !important;
  }

  /* ライトモード時は白時計ピルが白背景に溶け込まないよう極薄の枠線を追加 */
  html.light-mode body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .move-time-time:not(.move-time-dark),
  html.light-mode body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .move-time-time:not(.move-time-dark),
  html.light-mode body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .clock-white,
  html.light-mode body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .clock-white,
  html.cc-ds-light-mode body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .move-time-time:not(.move-time-dark),
  html.cc-ds-light-mode body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .move-time-time:not(.move-time-dark),
  html.cc-ds-light-mode body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-top .clock-white,
  html.cc-ds-light-mode body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) #board-layout-player-bottom .clock-white {
    box-shadow: inset 0 0 0 1px var(--color-border-default, rgba(0, 0, 0, 0.12)) !important;
  }

  /* ノートPC等高さが低い画面でも棋譜欄が潰れないようコーチ吹き出し最小高さを調整 */
  @media all and (max-height: 820px) {
    body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) .play-controller-component:has(> .play-controller-messages) {
      grid-template-rows: minmax(min(23.2rem, 22vh), max-content) 1fr auto !important;
    }

    body.${ACTIVE_CLASS}.${READY_CLASS}:not(.double-board):not(.theatre-mode):not(.events-layout-v2) .play-controller-messages {
      min-height: min(23.2rem, 22vh) !important;
    }
  }
}
`;

  let resizeObserver = null;
  let observedElements = new Set();
  let bodyObserver = null;
  let bodyObserverSubtree = false;
  let sidebarObserver = null;
  let observedSidebar = null;
  let playerObserver = null;
  let observedPlayerTop = null;
  let observedPlayerBottom = null;
  let rafId = 0;
  let pendingTimer = 0;
  let pendingDclTimer = 0;
  let anchorWaitTimer = 0;
  let allowNoAnchorReveal = false;
  let revealTimer = 0;
  let revealTarget = null;
  let revealEndHandler = null;
  let dclPassed = document.readyState !== 'loading';
  let markedNodes = {
    topSpacer: null,
    topPad: null,
    bottomSpacer: null,
    bottomPad: null,
    flushTop: null,
    flushBot: null,
    ecoPanel: null,
    shell: null,
    main: null,
  };
  const slotRoles = {
    top: { row: null, avatar: null, avatarProp: null, avatarPrev: null, info: null, infoPrev: null, clock: null },
    bottom: { row: null, avatar: null, avatarProp: null, avatarPrev: null, info: null, infoPrev: null, clock: null },
  };
  let lastUrl = location.href;
  let lastBodyClassSig = '';
  let isApplying = false;

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const parent = document.head || document.documentElement;
    if (!parent) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    parent.appendChild(style);
  }

  function normalizePath(pathname) {
    let p = (pathname || '/').toLowerCase();
    // 先頭のロケール接頭辞（例: /ja/play/coach, /en-us/game/live/123）を除去
    p = p.replace(/^\/[a-z]{2}(?:-[a-z]{2})?(?=\/(?:play|game|puzzles|analysis|lessons|practice|openings|endgames|drills|vision|explorer|classroom|events|watch|tv|variants|daily-chess-puzzle)(?:\/|$))/, '');
    if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
    return p;
  }

  function isGamePageUrl(pathname) {
    const p = normalizePath(pathname);
    for (const re of DENIED_PATH_PATTERNS) {
      if (re.test(p)) return false;
    }
    for (const re of ALLOWED_PATH_PATTERNS) {
      if (re.test(p)) return true;
    }
    return false;
  }

  function isLobbyCapableUrl(pathname) {
    const p = normalizePath(pathname);
    return /^\/play\/(?:online|arena)(?:\/|$)/.test(p);
  }

  function shouldCloakSidebar(pathname) {
    return !isLobbyCapableUrl(pathname);
  }

  function isPending() {
    return document.documentElement.classList.contains(PENDING_CLASS);
  }

  function clearPendingTimers() {
    if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = 0; }
    if (pendingDclTimer) { clearTimeout(pendingDclTimer); pendingDclTimer = 0; }
    if (anchorWaitTimer) { clearTimeout(anchorWaitTimer); anchorWaitTimer = 0; }
    allowNoAnchorReveal = false;
  }

  function clearReveal() {
    if (revealTimer) { clearTimeout(revealTimer); revealTimer = 0; }
    if (revealTarget && revealEndHandler) {
      revealTarget.removeEventListener('animationend', revealEndHandler);
    }
    revealTarget = null;
    revealEndHandler = null;
    document.documentElement.classList.remove(REVEAL_CLASS, REVEAL_SIDEBAR_CLASS);
  }

  function configureBodyObserver(needSubtree) {
    if (!bodyObserver || !document.body) return;
    if (bodyObserverSubtree === needSubtree) return;
    bodyObserver.disconnect();
    bodyObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['class'],
      childList: true,
      subtree: needSubtree,
    });
    bodyObserverSubtree = needSubtree;
  }

  function stopPendingCloak(animate, mainForReveal) {
    const root = document.documentElement;
    if (!root.classList.contains(PENDING_CLASS)) return;
    const hadSidebarCloak = root.classList.contains(CLOAK_SIDEBAR_CLASS);
    clearPendingTimers();
    root.classList.remove(PENDING_CLASS, CLOAK_SIDEBAR_CLASS);
    configureBodyObserver(false);

    if (animate) {
      clearReveal();
      root.classList.add(REVEAL_CLASS);
      if (hadSidebarCloak) root.classList.add(REVEAL_SIDEBAR_CLASS);
      if (mainForReveal) {
        revealTarget = mainForReveal;
        revealEndHandler = (ev) => {
          if (ev.target === mainForReveal) clearReveal();
        };
        mainForReveal.addEventListener('animationend', revealEndHandler);
      }
      revealTimer = setTimeout(clearReveal, REVEAL_CLEANUP_MS);
    }
  }

  function scheduleDclPendingTimeout() {
    if (!isPending() || pendingDclTimer) return;
    const delay = isLobbyCapableUrl(location.pathname) ? PENDING_LOBBY_AFTER_DCL_MS : PENDING_AFTER_DCL_MS;
    pendingDclTimer = setTimeout(() => {
      pendingDclTimer = 0;
      stopPendingCloak(false);
    }, delay);
  }

  function startPendingCloak() {
    if (!DESKTOP_MQ.matches || !isGamePageUrl(location.pathname)) {
      stopPendingCloak(false);
      return;
    }
    const root = document.documentElement;
    clearReveal();
    clearPendingTimers();
    root.classList.add(PENDING_CLASS);
    if (shouldCloakSidebar(location.pathname)) {
      root.classList.add(CLOAK_SIDEBAR_CLASS);
    } else {
      root.classList.remove(CLOAK_SIDEBAR_CLASS);
    }
    configureBodyObserver(true);
    pendingTimer = setTimeout(() => {
      pendingTimer = 0;
      stopPendingCloak(false);
    }, PENDING_MAX_MS);
    if (dclPassed) scheduleDclPendingTimeout();
  }

  function shouldReleasePendingWithoutNodes() {
    if (!DESKTOP_MQ.matches || !isGamePageUrl(location.pathname)) return true;
    const body = document.body;
    if (!body) return false;
    const cl = body.classList;
    if (cl.contains('double-board') || cl.contains('theatre-mode') || cl.contains('events-layout-v2') || cl.contains('no-players')) {
      return true;
    }
    if (dclPassed && isLobbyCapableUrl(location.pathname) && cl.contains('board-layout') && !cl.contains('with-players')) {
      return true;
    }
    return false;
  }

  function triggerReactiveSync() {
    if (isPending()) {
      syncLayout();
    } else {
      scheduleSync();
    }
  }

  function isVisible(el) {
    if (!el || !(el instanceof Element)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function getGameNodes() {
    const body = document.body;
    if (!body) return null;
    if (!DESKTOP_MQ.matches) return null;
    if (!isGamePageUrl(location.pathname)) return null;

    const cl = body.classList;
    if (!cl.contains('board-layout') || !cl.contains('with-players')) return null;
    if (cl.contains('double-board') || cl.contains('theatre-mode') || cl.contains('events-layout-v2') || cl.contains('no-players')) {
      return null;
    }

    const main = document.getElementById('board-layout-main');
    const playerTop = document.getElementById('board-layout-player-top');
    const playerBottom = document.getElementById('board-layout-player-bottom');
    const sidebar = document.getElementById('board-layout-sidebar');

    if (!main || !playerTop || !playerBottom || !sidebar) return null;
    if (!playerTop.children.length || !playerBottom.children.length) return null;

    const sidebarRect = sidebar.getBoundingClientRect();
    if (sidebarRect.width < 200 || sidebarRect.height < 200) return null;

    return { body, main, playerTop, playerBottom, sidebar };
  }

  function findSidebarShell(sidebar) {
    const shell =
      sidebar.querySelector('.sidebar-controller-container') ||
      sidebar.querySelector('.sidebar-component') ||
      sidebar.firstElementChild;
    return shell && isVisible(shell) ? shell : sidebar;
  }

  function findTopAnchor(shell, shellRect) {
    for (const sel of HEADER_SELECTORS) {
      const candidates = shell.querySelectorAll(sel);
      for (const el of candidates) {
        if (!isVisible(el)) continue;
        // サブコンテンツ内のタブやヘッダーを誤検出しないよう、サイドバー上端付近のみ対象
        const r = el.getBoundingClientRect();
        if (Math.abs(r.top - shellRect.top) > 12) continue;
        if (r.height > 96 || r.width < shellRect.width * 0.6) continue;
        return el;
      }
    }
    return null;
  }

  function findBottomAnchor(shell, shellRect) {
    let best = null;
    let bestBottom = -Infinity;

    for (const sel of CONTROLS_SELECTORS) {
      const candidates = shell.querySelectorAll(sel);
      for (const el of candidates) {
        if (!isVisible(el)) continue;
        const r = el.getBoundingClientRect();
        if (shellRect.bottom - r.bottom > 28) continue;
        if (r.height > shellRect.height * 0.45) continue;
        if (r.bottom > bestBottom) {
          best = el;
          bestBottom = r.bottom;
        }
      }
    }

    if (!best) return null;

    // 親が単なるコントロールラッパー（例: play-controller-component 直下の div）ならそこを持ち上げて
    // クイック解析バー等もボトムプレイヤーの上に収まるようにする
    let target = best;
    while (target.parentElement && target.parentElement !== shell) {
      const parent = target.parentElement;
      const pStyle = getComputedStyle(parent);
      const isLayoutHost = pStyle.display.includes('grid') || pStyle.display.includes('flex');
      if (isLayoutHost && parent.children.length > 1) break;
      if (parent.querySelector('.play-controller-moves-container, wc-simple-move-list, .move-list')) break;
      const pr = parent.getBoundingClientRect();
      if (pr.height > shellRect.height * 0.45) break;
      target = parent;
    }

    return target;
  }

  function setAttr(key, el, attr) {
    const prev = markedNodes[key];
    if (prev === el) return;
    if (prev) {
      prev.removeAttribute(attr);
      if (attr === ATTR_TOP_SPACER || attr === ATTR_TOP_PAD || attr === ATTR_BOTTOM_SPACER || attr === ATTR_BOTTOM_PAD) {
        prev.style.removeProperty('--cmf-slot-h');
      }
    }
    if (el) el.setAttribute(attr, '1');
    markedNodes[key] = el || null;
  }

  function setCssVar(el, name, value) {
    if (el.style.getPropertyValue(name) !== value) {
      el.style.setProperty(name, value);
    }
  }

  function findFirstMatch(root, selectors, accept) {
    let fallback = null;
    for (const sel of selectors) {
      let candidates;
      try {
        candidates = root.querySelectorAll(sel);
      } catch {
        continue;
      }
      for (const el of candidates) {
        if (accept && !accept(el)) continue;
        if (isVisible(el)) return el;
        if (!fallback) fallback = el;
      }
    }
    return fallback;
  }

  function directChildOf(ancestor, node) {
    let cur = node;
    while (cur && cur.parentElement && cur.parentElement !== ancestor) {
      cur = cur.parentElement;
    }
    return cur && cur.parentElement === ancestor ? cur : null;
  }

  function findFallbackAvatar(slot, info, clock) {
    const infoRect = info.getBoundingClientRect();
    let best = null;
    let bestLeft = Infinity;
    for (const el of slot.querySelectorAll('img, a')) {
      if (info.contains(el) || el.contains(info)) continue;
      if (clock && (clock.contains(el) || el.contains(clock))) continue;
      if (el.closest(NON_AVATAR_ANCESTOR_SELECTOR)) continue;
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 16 || r.width > 64 || r.height < 16 || r.height > 64) continue;
      if (Math.abs(r.width - r.height) > 16) continue;
      if (infoRect.width > 0 && r.right > infoRect.left + 8) continue;
      if (r.left < bestLeft) {
        best = el;
        bestLeft = r.left;
      }
    }
    return best;
  }

  function detectPlayerLayout(slot) {
    const info = findFirstMatch(slot, INFO_SELECTORS);
    if (!info) return null;

    const clock = findFirstMatch(
      slot,
      CLOCK_SELECTORS,
      (el) => !el.contains(info) && !info.contains(el)
    );

    let avatar = findFirstMatch(
      slot,
      AVATAR_SELECTORS,
      (el) =>
        !info.contains(el) &&
        !el.contains(info) &&
        (!clock || (!clock.contains(el) && !el.contains(clock))) &&
        !el.closest(NON_AVATAR_ANCESTOR_SELECTOR)
    );
    if (!avatar) {
      avatar = findFallbackAvatar(slot, info, clock);
    }
    if (!avatar) return null;

    let row = avatar.parentElement;
    while (row && row !== slot && !row.contains(info)) {
      row = row.parentElement;
    }
    if (!row || !row.contains(info)) return null;

    const avatarBranch = directChildOf(row, avatar);
    const infoBranch = directChildOf(row, info);
    if (!avatarBranch || !infoBranch || avatarBranch === infoBranch) return null;

    const clockBranch = clock && row.contains(clock) ? directChildOf(row, clock) : null;
    const validClockBranch =
      clockBranch && clockBranch !== avatarBranch && clockBranch !== infoBranch ? clockBranch : null;

    const avatarBeforeInfo = !!(
      avatarBranch.compareDocumentPosition(infoBranch) & Node.DOCUMENT_POSITION_FOLLOWING
    );

    return {
      row: row !== slot ? row : null,
      avatarBranch,
      avatarSide: avatarBeforeInfo ? 'start' : 'end',
      infoBranch,
      clockBranch: validClockBranch,
    };
  }

  function setInlineImportant(el, prop, value) {
    if (el.style.getPropertyValue(prop) !== value || el.style.getPropertyPriority(prop) !== 'important') {
      el.style.setProperty(prop, value, 'important');
    }
  }

  function snapshotInline(el, props) {
    const snap = {};
    for (const p of props) {
      snap[p] = {
        value: el.style.getPropertyValue(p),
        priority: el.style.getPropertyPriority(p),
      };
    }
    return snap;
  }

  function restoreInline(el, snap) {
    if (!el || !snap) return;
    for (const [p, prev] of Object.entries(snap)) {
      if (prev.value) {
        el.style.setProperty(p, prev.value, prev.priority);
      } else {
        el.style.removeProperty(p);
      }
    }
  }

  function setRoleAttr(state, key, el, attr, value) {
    const prev = state[key];
    if (prev !== el) {
      if (prev) prev.removeAttribute(attr);
      state[key] = el || null;
    }
    if (el) {
      if (el.getAttribute(attr) !== value) el.setAttribute(attr, value);
    }
  }

  function clearSlotRoles(slotKey) {
    const state = slotRoles[slotKey];
    if (state.avatar) restoreInline(state.avatar, state.avatarPrev);
    if (state.info) restoreInline(state.info, state.infoPrev);
    state.avatarProp = null;
    state.avatarPrev = null;
    state.infoPrev = null;
    setRoleAttr(state, 'row', null, ATTR_PAIR_ROW, '1');
    setRoleAttr(state, 'avatar', null, ATTR_AVATAR_BRANCH, 'start');
    setRoleAttr(state, 'info', null, ATTR_INFO_BRANCH, '1');
    setRoleAttr(state, 'clock', null, ATTR_CLOCK_BRANCH, '1');
  }

  function applyPlayerSlotRoles(slotKey, slot, gapValuePx) {
    const layout = detectPlayerLayout(slot);
    if (!layout) {
      clearSlotRoles(slotKey);
      return;
    }
    const state = slotRoles[slotKey];
    const desiredAvatarProp = layout.avatarSide === 'start' ? 'margin-inline-end' : 'margin-inline-start';
    const oppositeAvatarProp = layout.avatarSide === 'start' ? 'margin-inline-start' : 'margin-inline-end';

    if (state.avatar !== layout.avatarBranch || state.avatarProp !== desiredAvatarProp) {
      if (state.avatar) restoreInline(state.avatar, state.avatarPrev);
      state.avatarPrev = snapshotInline(layout.avatarBranch, ['margin-inline-start', 'margin-inline-end']);
      state.avatarProp = desiredAvatarProp;
    }
    if (state.info !== layout.infoBranch) {
      if (state.info) restoreInline(state.info, state.infoPrev);
      state.infoPrev = snapshotInline(layout.infoBranch, ['margin-inline-start', 'padding-inline-start']);
    }

    setRoleAttr(state, 'row', layout.row, ATTR_PAIR_ROW, '1');
    setRoleAttr(state, 'avatar', layout.avatarBranch, ATTR_AVATAR_BRANCH, layout.avatarSide);
    setRoleAttr(state, 'info', layout.infoBranch, ATTR_INFO_BRANCH, '1');
    setRoleAttr(state, 'clock', layout.clockBranch, ATTR_CLOCK_BRANCH, '1');

    // インライン !important を含む他スタイルに左右されず、全画面で同一の間隔を保証
    setInlineImportant(layout.avatarBranch, desiredAvatarProp, gapValuePx);
    setInlineImportant(layout.avatarBranch, oppositeAvatarProp, '0px');
    setInlineImportant(layout.infoBranch, 'margin-inline-start', '0px');
    setInlineImportant(layout.infoBranch, 'padding-inline-start', '0px');
  }

  function clearCssVars(el) {
    if (!el) return;
    const names = [
      '--cmf-slot-h',
      '--cmf-avatar-gap',
      '--cmf-gap',
      '--cmf-shell-top-offset',
      '--cmf-top-top',
      '--cmf-top-width',
      '--cmf-top-height',
      '--cmf-bot-from-bottom',
      '--cmf-bot-width',
      '--cmf-bot-height',
    ];
    for (const n of names) el.style.removeProperty(n);
  }

  function bodyClassSignature() {
    if (!document.body) return '';
    return Array.from(document.body.classList)
      .filter((c) => c !== ACTIVE_CLASS && c !== READY_CLASS)
      .sort()
      .join(' ');
  }

  function updateResizeTargets(targets) {
    if (!resizeObserver) {
      resizeObserver = new ResizeObserver(() => scheduleSync());
    }
    const next = new Set(targets.filter(Boolean));
    for (const el of observedElements) {
      if (!next.has(el)) resizeObserver.unobserve(el);
    }
    for (const el of next) {
      if (!observedElements.has(el)) resizeObserver.observe(el);
    }
    observedElements = next;
  }

  function cleanup() {
    isApplying = true;
    try {
      if (document.body) {
        document.body.classList.remove(ACTIVE_CLASS, READY_CLASS);
      }
      if (markedNodes.shell) {
        markedNodes.shell.style.removeProperty('--cmf-slot-h');
        markedNodes.shell = null;
      }
      setAttr('topSpacer', null, ATTR_TOP_SPACER);
      setAttr('topPad', null, ATTR_TOP_PAD);
      setAttr('bottomSpacer', null, ATTR_BOTTOM_SPACER);
      setAttr('bottomPad', null, ATTR_BOTTOM_PAD);
      setAttr('flushTop', null, ATTR_FLUSH_TOP);
      setAttr('flushBot', null, ATTR_FLUSH_BOT);
      setAttr('ecoPanel', null, ATTR_COLLAPSE_ECO_BORDER);
      clearSlotRoles('top');
      clearSlotRoles('bottom');
      clearCssVars(markedNodes.main);
      markedNodes.main = null;

      if (resizeObserver) {
        resizeObserver.disconnect();
        observedElements.clear();
      }
      if (sidebarObserver) {
        sidebarObserver.disconnect();
        sidebarObserver = null;
        observedSidebar = null;
      }
      if (playerObserver) {
        playerObserver.disconnect();
        playerObserver = null;
        observedPlayerTop = null;
        observedPlayerBottom = null;
      }
      lastBodyClassSig = bodyClassSignature();
    } finally {
      isApplying = false;
    }
  }

  function syncLayout() {
    ensureStyle();
    const nodes = getGameNodes();
    if (!nodes) {
      cleanup();
      if (isPending() && shouldReleasePendingWithoutNodes()) {
        stopPendingCloak(false);
      }
      return;
    }

    isApplying = true;
    try {
      const { body, main, playerTop, playerBottom, sidebar } = nodes;
      if (markedNodes.main && markedNodes.main !== main) {
        clearCssVars(markedNodes.main);
      }
      markedNodes.main = main;

      // サイドバー内の変化（ゲーム終了・コントロール差し替え等）を監視
      if (observedSidebar !== sidebar) {
        if (sidebarObserver) sidebarObserver.disconnect();
        sidebarObserver = new MutationObserver(() => {
          if (!isApplying) triggerReactiveSync();
        });
        sidebarObserver.observe(sidebar, { childList: true, subtree: true });
        observedSidebar = sidebar;
      }

      // プレイヤーバー内の変化（オンライン対戦の非同期マウント・再描画・リマッチ等）を監視
      if (observedPlayerTop !== playerTop || observedPlayerBottom !== playerBottom) {
        if (playerObserver) playerObserver.disconnect();
        playerObserver = new MutationObserver(() => {
          if (!isApplying) triggerReactiveSync();
        });
        playerObserver.observe(playerTop, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class'],
        });
        playerObserver.observe(playerBottom, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class'],
        });
        observedPlayerTop = playerTop;
        observedPlayerBottom = playerBottom;
      }

      const slotH = COMPACT_HEIGHT_MQ.matches ? 54 : 60;
      const shell = findSidebarShell(sidebar);
      if (markedNodes.shell && markedNodes.shell !== shell) {
        markedNodes.shell.style.removeProperty('--cmf-slot-h');
      }
      markedNodes.shell = shell;

      const shellRect = shell.getBoundingClientRect();
      const topAnchor = findTopAnchor(shell, shellRect);
      const bottomAnchor = findBottomAnchor(shell, shellRect);

      // 1. スロット分の余白をサイドバー内に確保
      setCssVar(main, '--cmf-slot-h', `${slotH}px`);
      setCssVar(shell, '--cmf-slot-h', `${slotH}px`);
      if (topAnchor) {
        setCssVar(topAnchor, '--cmf-slot-h', `${slotH}px`);
        setAttr('topSpacer', topAnchor, ATTR_TOP_SPACER);
        setAttr('topPad', null, ATTR_TOP_PAD);
        setAttr('flushTop', null, ATTR_FLUSH_TOP);
      } else {
        setAttr('topSpacer', null, ATTR_TOP_SPACER);
        setAttr('topPad', shell, ATTR_TOP_PAD);
        setAttr('flushTop', playerTop, ATTR_FLUSH_TOP);
      }

      if (bottomAnchor) {
        setCssVar(bottomAnchor, '--cmf-slot-h', `${slotH}px`);
        setAttr('bottomSpacer', bottomAnchor, ATTR_BOTTOM_SPACER);
        setAttr('bottomPad', null, ATTR_BOTTOM_PAD);
        setAttr('flushBot', null, ATTR_FLUSH_BOT);
      } else {
        setAttr('bottomSpacer', null, ATTR_BOTTOM_SPACER);
        setAttr('bottomPad', shell, ATTR_BOTTOM_PAD);
        setAttr('flushBot', playerBottom, ATTR_FLUSH_BOT);
      }

      // ボット対戦等、トッププレイヤー直下にオープニング欄が来る場合は二重線を消す
      const ecoPanel = shell.querySelector('.play-controller-component--without-bot-chat-section .eco-opening-panel');
      setAttr('ecoPanel', ecoPanel, ATTR_COLLAPSE_ECO_BORDER);

      // 余白反映を即座に有効化して盤面拡大＋再計測
      body.classList.add(ACTIVE_CLASS, READY_CLASS);

      // 同期レイアウト読取りで同フレーム内にぴったり吸着
      const freshMainRect = main.getBoundingClientRect();
      const freshShellRect = shell.getBoundingClientRect();
      const freshTopAnchorRect = topAnchor ? topAnchor.getBoundingClientRect() : null;
      const freshBottomAnchorRect = bottomAnchor ? bottomAnchor.getBoundingClientRect() : null;

      // left は CSS の 100% 基準、bottom 側 top は --boardRowHeight 基準（高さ変化時も即座に追従）
      const gap = Math.max(0, freshShellRect.left - freshMainRect.right);
      const shellTopOffset = freshShellRect.top - freshMainRect.top - main.clientTop;
      const slotWidth = freshShellRect.width;
      const topSlotY = (freshTopAnchorRect ? freshTopAnchorRect.bottom : freshShellRect.top) - freshMainRect.top - main.clientTop;
      const botFromBottom = freshBottomAnchorRect ? (freshShellRect.bottom - freshBottomAnchorRect.top + slotH) : slotH;

      // cqi のネストコンテナ影響を避け、スロット内幅から px で厳密に算出
      const slotInnerWidth = Math.max(0, slotWidth - PLAYER_SLOT_PAD_X * 2);
      const avatarGapPx = (slotInnerWidth * AVATAR_GAP_PERCENT) / 100;

      const fmt = (n) => `${n.toFixed(2)}px`;
      const avatarGapCss = fmt(avatarGapPx);
      setCssVar(main, '--cmf-gap', fmt(gap));
      setCssVar(main, '--cmf-avatar-gap', avatarGapCss);
      setCssVar(main, '--cmf-shell-top-offset', fmt(shellTopOffset));
      setCssVar(main, '--cmf-top-top', fmt(topSlotY));
      setCssVar(main, '--cmf-top-width', fmt(slotWidth));
      setCssVar(main, '--cmf-top-height', `${slotH}px`);
      setCssVar(main, '--cmf-bot-from-bottom', fmt(botFromBottom));
      setCssVar(main, '--cmf-bot-width', fmt(slotWidth));
      setCssVar(main, '--cmf-bot-height', `${slotH}px`);

      // プレイヤーバー内部の役割属性と間隔を画面種別に依存せず統一適用
      applyPlayerSlotRoles('top', playerTop, avatarGapCss);
      applyPlayerSlotRoles('bottom', playerBottom, avatarGapCss);

      updateResizeTargets([body, main, sidebar, shell, topAnchor, bottomAnchor]);
      lastBodyClassSig = bodyClassSignature();

      // 初回表示の解除判定: 左右座標とプレイヤー情報が確定した瞬間のみフェードイン表示
      if (isPending()) {
        const ptRect = playerTop.getBoundingClientRect();
        const pbRect = playerBottom.getBoundingClientRect();
        const positionedOk =
          slotWidth >= 200 &&
          freshMainRect.width > 0 &&
          Math.abs(ptRect.left - freshShellRect.left) <= 2 &&
          Math.abs(pbRect.left - freshShellRect.left) <= 2 &&
          Math.abs(ptRect.width - slotWidth) <= 2 &&
          Math.abs(pbRect.width - slotWidth) <= 2;
        const rolesOk = !!(
          slotRoles.top.avatar &&
          slotRoles.top.info &&
          slotRoles.bottom.avatar &&
          slotRoles.bottom.info
        );
        const anchorsOk = !!(topAnchor || bottomAnchor) || allowNoAnchorReveal;

        if (positionedOk && rolesOk && anchorsOk) {
          stopPendingCloak(true, main);
        } else if (positionedOk && rolesOk && !anchorWaitTimer) {
          anchorWaitTimer = setTimeout(() => {
            anchorWaitTimer = 0;
            allowNoAnchorReveal = true;
            syncLayout();
          }, PENDING_ANCHOR_WAIT_MS);
        }
      }
    } finally {
      isApplying = false;
    }
  }

  function scheduleSync() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      syncLayout();
    });
  }

  function checkUrlChange() {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      if (!isGamePageUrl(location.pathname)) {
        stopPendingCloak(false);
        clearReveal();
        cleanup();
        return;
      }
      if (DESKTOP_MQ.matches && !(document.body && document.body.classList.contains(READY_CLASS))) {
        startPendingCloak();
      }
      syncLayout();
    }
  }

  function hookHistory() {
    for (const method of ['pushState', 'replaceState']) {
      const orig = history[method];
      if (typeof orig !== 'function') continue;
      history[method] = function (...args) {
        const res = orig.apply(this, args);
        checkUrlChange();
        return res;
      };
    }
    window.addEventListener('popstate', checkUrlChange);
    window.addEventListener('hashchange', checkUrlChange);
  }

  function startObservers() {
    if (bodyObserver) return;
    const attachBodyObserver = () => {
      if (!document.body) return;
      bodyObserver = new MutationObserver((mutations) => {
        if (isApplying) return;
        let relevant = false;
        for (const m of mutations) {
          if (m.type === 'childList') {
            relevant = true;
            break;
          }
          if (m.type === 'attributes' && m.attributeName === 'class') {
            const sig = bodyClassSignature();
            if (sig !== lastBodyClassSig) {
              lastBodyClassSig = sig;
              relevant = true;
              break;
            }
          }
        }
        if (relevant) {
          checkUrlChange();
          triggerReactiveSync();
        }
      });
      configureBodyObserver(isPending());
      triggerReactiveSync();
    };

    if (document.body) {
      attachBodyObserver();
    } else {
      const rootObs = new MutationObserver(() => {
        if (document.body) {
          rootObs.disconnect();
          attachBodyObserver();
        }
      });
      rootObs.observe(document.documentElement, { childList: true });
    }
  }

  // 一瞬のガタつき・上下ネームタグのフラッシュを抑えるため、初回描画前にクロークを設定
  ensureStyle();
  startPendingCloak();
  hookHistory();
  window.addEventListener('resize', syncLayout, { passive: true });
  DESKTOP_MQ.addEventListener('change', () => {
    if (!DESKTOP_MQ.matches) stopPendingCloak(false);
    syncLayout();
  });
  COMPACT_HEIGHT_MQ.addEventListener('change', syncLayout);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      dclPassed = true;
      startObservers();
      syncLayout();
      scheduleDclPendingTimeout();
    }, { once: true });
  } else {
    dclPassed = true;
    startObservers();
    syncLayout();
    scheduleDclPendingTimeout();
  }
  window.addEventListener('load', () => {
    syncLayout();
    scheduleSync();
    setTimeout(syncLayout, 50);
  }, { passive: true });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(scheduleSync);
  }
})();
